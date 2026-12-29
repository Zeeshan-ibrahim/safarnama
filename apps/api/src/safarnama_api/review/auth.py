"""Reviewer accounts: invite links, passwords and sessions.

Invite-only. The database holds only hashes of passwords, invite links and session tokens.
"""

import hashlib
import hmac
import re
import secrets
from base64 import b64decode, b64encode
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from safarnama_api.persistence.models import Reviewer, ReviewerSession

INVITE_LIFETIME = timedelta(days=7)
SESSION_LIFETIME = timedelta(days=14)
MAX_ATTEMPTS = 10
LOCK_TIME = timedelta(minutes=15)

# scrypt settings from the OWASP password storage guide. About 32 MB per check.
_N, _R, _P = 2**15, 8, 3
_MAX_MEMORY = 64 * 1024 * 1024
_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


class InvalidReviewerError(ValueError):
    """The email or name can't be used."""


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


def _end_sessions(session: Session, reviewer: Reviewer) -> None:
    session.execute(delete(ReviewerSession).where(ReviewerSession.reviewer_id == reviewer.id))


def _find(session: Session, email: str) -> Reviewer | None:
    return session.scalar(
        select(Reviewer).where(Reviewer.email == email.strip().lower()).with_for_update()
    )


def invite(session: Session, *, email: str, name: str, now: datetime) -> str:
    """Creates an account, or resets one. Returns the secret for the invite link."""
    email, name = email.strip().lower(), name.strip()
    if not _EMAIL.fullmatch(email) or len(email) > 254:
        raise InvalidReviewerError(f"not a valid email address: {email!r}")
    if not 1 <= len(name) <= 80:
        raise InvalidReviewerError("the name must be 1 to 80 characters")
    reviewer = _find(session, email)
    if reviewer is None:
        reviewer = Reviewer(email=email, name=name, active=True, failed_attempts=0)
        session.add(reviewer)
        session.flush()
    token = secrets.token_urlsafe(32)
    reviewer.name = name
    reviewer.active = True
    reviewer.password_hash = None
    reviewer.invite_hash = _digest(token)
    reviewer.invite_expires_at = now + INVITE_LIFETIME
    _end_sessions(session, reviewer)
    session.flush()
    return token


def disable(session: Session, email: str) -> bool:
    """Signs the reviewer out everywhere and blocks sign-in. Their answers are kept."""
    reviewer = _find(session, email)
    if reviewer is None:
        return False
    reviewer.active = False
    reviewer.password_hash = reviewer.invite_hash = reviewer.invite_expires_at = None
    _end_sessions(session, reviewer)
    session.flush()
    return True


def _start_session(session: Session, reviewer: Reviewer, now: datetime) -> str:
    session.execute(delete(ReviewerSession).where(ReviewerSession.expires_at <= now))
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
        )
        .with_for_update()
    )
    if reviewer is None:
        return None
    reviewer.password_hash = hash_password(password)
    reviewer.invite_hash = reviewer.invite_expires_at = reviewer.locked_until = None
    reviewer.failed_attempts = 0
    _end_sessions(session, reviewer)
    return _start_session(session, reviewer, now)


def sign_in(session: Session, *, email: str, password: str, now: datetime) -> str | None:
    """Returns a session token, or None. Commit either way: failed tries are counted."""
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
    return _start_session(session, reviewer, now)


def current_reviewer(session: Session, token: str, now: datetime) -> Reviewer | None:
    return session.scalar(
        select(Reviewer)
        .join(ReviewerSession, ReviewerSession.reviewer_id == Reviewer.id)
        .where(
            ReviewerSession.token_hash == _digest(token),
            ReviewerSession.expires_at > now,
            Reviewer.active,
        )
    )


def sign_out(session: Session, token: str) -> None:
    session.execute(delete(ReviewerSession).where(ReviewerSession.token_hash == _digest(token)))
