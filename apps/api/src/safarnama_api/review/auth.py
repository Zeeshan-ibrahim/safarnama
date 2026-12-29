"""Accounts: sign-up requests, invite links, passwords and sessions.

People join by invite, or ask for an account and wait for an admin. The database holds only
hashes of passwords, invite links and session tokens.
"""

import hashlib
import hmac
import re
import secrets
from base64 import b64decode, b64encode
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import Role
from safarnama_api.persistence.models import Reviewer, ReviewerSession

INVITE_LIFETIME = timedelta(days=7)
SESSION_LIFETIME = timedelta(days=14)
MAX_ATTEMPTS = 10
LOCK_TIME = timedelta(minutes=15)
# Anyone can ask for an account, so limit how fast the list of requests can grow.
MAX_REQUESTS_PER_HOUR = 30

# scrypt settings from the OWASP password storage guide. About 32 MB per check.
_N, _R, _P = 2**15, 8, 3
_MAX_MEMORY = 64 * 1024 * 1024
_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


class InvalidReviewerError(ValueError):
    """The email or name can't be used."""


class EmailTakenError(Exception):
    """There is already an account or a request with this email."""


class TooManyRequestsError(Exception):
    """Too many people asked for an account in the last hour."""


class WaitingForApprovalError(Exception):
    """The password is right, but no admin has approved the account yet."""


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, maxmem=_MAX_MEMORY)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = _scrypt(password, salt, _N, _R, _P)
    # The settings are stored too, so they can be raised later.
    return f"scrypt${_N}${_R}${_P}${b64encode(salt).decode()}${b64encode(digest).decode()}"


def verify_password(password: str, stored: str) -> bool:
    _, n, r, p, salt, digest = stored.split("$")
    actual = _scrypt(password, b64decode(salt), int(n), int(r), int(p))
    return hmac.compare_digest(actual, b64decode(digest))


# Checked when there is no such account, so both cases take equally long.
_NOBODY = hash_password(secrets.token_urlsafe())


def _digest(token: str) -> str:
    # Tokens are long and random, so a fast hash is enough.
    return hashlib.sha256(token.encode()).hexdigest()


def end_sessions(session: Session, reviewer: Reviewer) -> None:
    session.execute(delete(ReviewerSession).where(ReviewerSession.reviewer_id == reviewer.id))


def _find(session: Session, email: str) -> Reviewer | None:
    return session.scalar(
        select(Reviewer).where(Reviewer.email == email.strip().lower()).with_for_update()
    )


def _clean(email: str, name: str) -> tuple[str, str]:
    email, name = email.strip().lower(), name.strip()
    if not _EMAIL.fullmatch(email) or len(email) > 254:
        raise InvalidReviewerError(f"not a valid email address: {email!r}")
    if not 1 <= len(name) <= 80:
        raise InvalidReviewerError("the name must be 1 to 80 characters")
    return email, name


def request_account(
    session: Session, *, email: str, name: str, password: str, now: datetime
) -> None:
    """Stores a request. The person can sign in once an admin approves it."""
    email, name = _clean(email, name)
    recent = session.scalar(
        select(func.count())
        .select_from(Reviewer)
        .where(Reviewer.pending, Reviewer.created_at > now - timedelta(hours=1))
    )
    if (recent or 0) >= MAX_REQUESTS_PER_HOUR:
        raise TooManyRequestsError
    if _find(session, email) is not None:
        raise EmailTakenError
    session.add(
        Reviewer(
            email=email,
            name=name,
            role=Role.USER,
            pending=True,
            active=True,
            password_hash=hash_password(password),
            failed_attempts=0,
            created_at=now,
        )
    )
    try:
        session.flush()
    except IntegrityError as exc:  # someone else used the email a moment ago
        raise EmailTakenError from exc


def invite(
    session: Session, *, email: str, name: str, now: datetime, role: Role | None = None
) -> str:
    """Creates an account, or resets one. Returns the secret for the invite link.

    Without a role, new people become reviewers and others keep the role they have.
    """
    email, name = _clean(email, name)
    reviewer = _find(session, email)
    if role is Role.SUPERADMIN or (role and reviewer and reviewer.role == Role.SUPERADMIN):
        raise InvalidReviewerError("only the superadmin command can change who the superadmin is")
    if reviewer is None:
        reviewer = Reviewer(
            email=email, name=name, role=role or Role.REVIEWER, active=True, failed_attempts=0
        )
        session.add(reviewer)
        session.flush()
    reviewer.name = name
    if role is not None:
        reviewer.role = role
    return new_link(session, reviewer, now)


def make_superadmin(
    session: Session, *, email: str, name: str, now: datetime, replace: bool = False
) -> str:
    """Makes this the one superadmin, or resets their password. Returns the link's secret.

    With `replace`, someone else who is the superadmin becomes an admin.
    """
    current = session.scalar(
        select(Reviewer).where(Reviewer.role == Role.SUPERADMIN).with_for_update()
    )
    if current is not None and current.email != email.strip().lower():
        if not replace:
            raise InvalidReviewerError(f"{current.email} is already the superadmin")
        current.role = Role.ADMIN
        session.flush()  # first, because the database allows only one
    token = invite(session, email=email, name=name, now=now)
    reviewer = _find(session, email)
    if reviewer is None:  # just added
        raise InvalidReviewerError("the account was not found")
    reviewer.role = Role.SUPERADMIN
    session.flush()
    return token


def new_link(session: Session, reviewer: Reviewer, now: datetime) -> str:
    """Ends the old password and sessions. Returns the secret for a new invite link."""
    token = secrets.token_urlsafe(32)
    reviewer.active = True
    reviewer.pending = False
    reviewer.password_hash = None
    reviewer.invite_hash = _digest(token)
    reviewer.invite_expires_at = now + INVITE_LIFETIME
    end_sessions(session, reviewer)
    session.flush()
    return token


def disable(session: Session, email: str) -> bool:
    """Signs the reviewer out everywhere and blocks sign-in. Their answers are kept."""
    reviewer = _find(session, email)
    if reviewer is None:
        return False
    block(session, reviewer)
    return True


def block(session: Session, reviewer: Reviewer) -> None:
    """The password is kept, so that unblocking brings back the same account."""
    reviewer.active = False
    reviewer.invite_hash = reviewer.invite_expires_at = None
    end_sessions(session, reviewer)
    session.flush()


def _start_session(session: Session, reviewer: Reviewer, now: datetime) -> str:
    session.execute(delete(ReviewerSession).where(ReviewerSession.expires_at <= now))
    reviewer.last_sign_in_at = now
    token = secrets.token_urlsafe(32)
    session.add(
        ReviewerSession(
            token_hash=_digest(token), reviewer_id=reviewer.id, expires_at=now + SESSION_LIFETIME
        )
    )
    session.flush()
    return token


def accept_invite(session: Session, *, token: str, password: str, now: datetime) -> str | None:
    """Sets the password and signs in. Each link works once. None if it isn't valid."""
    reviewer = session.scalar(
        select(Reviewer)
        .where(
            Reviewer.invite_hash == _digest(token),
            Reviewer.invite_expires_at > now,
            Reviewer.active,
            ~Reviewer.pending,
        )
        .with_for_update()
    )
    if reviewer is None:
        return None
    reviewer.password_hash = hash_password(password)
    reviewer.invite_hash = reviewer.invite_expires_at = reviewer.locked_until = None
    reviewer.failed_attempts = 0
    end_sessions(session, reviewer)
    return _start_session(session, reviewer, now)


def sign_in(session: Session, *, email: str, password: str, now: datetime) -> str | None:
    """Returns a session token, or None. Commit either way: failed tries are counted.

    Raises WaitingForApprovalError only after the right password, so nobody else learns of it.
    """
    reviewer = _find(session, email)
    usable = (
        reviewer is not None
        and reviewer.active
        and reviewer.password_hash is not None
        and (reviewer.locked_until is None or reviewer.locked_until <= now)
    )
    stored = reviewer.password_hash if reviewer is not None and usable else None
    correct = verify_password(password, stored or _NOBODY)
    if reviewer is None or not usable:
        return None
    if not correct:
        reviewer.failed_attempts += 1
        if reviewer.failed_attempts >= MAX_ATTEMPTS:
            reviewer.failed_attempts = 0
            reviewer.locked_until = now + LOCK_TIME
        session.flush()
        return None
    reviewer.failed_attempts = 0
    reviewer.locked_until = None
    if reviewer.pending:
        raise WaitingForApprovalError
    return _start_session(session, reviewer, now)


def current_reviewer(session: Session, token: str, now: datetime) -> Reviewer | None:
    return session.scalar(
        select(Reviewer)
        .join(ReviewerSession, ReviewerSession.reviewer_id == Reviewer.id)
        .where(
            ReviewerSession.token_hash == _digest(token),
            ReviewerSession.expires_at > now,
            Reviewer.active,
            ~Reviewer.pending,
        )
    )


def sign_out(session: Session, token: str) -> None:
    session.execute(delete(ReviewerSession).where(ReviewerSession.token_hash == _digest(token)))
