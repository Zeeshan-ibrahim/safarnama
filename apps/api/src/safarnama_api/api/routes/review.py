"""Internal endpoints for accounts, and for checking our travel data.

Off unless SAFARNAMA_REVIEW_ENABLED is set.

Everything except signing in needs a session token in the Authorization header.
"""

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from safarnama_api.config import Settings, get_settings
from safarnama_api.db import Database
from safarnama_api.domain.vocabulary import Role
from safarnama_api.persistence.models import Reviewer
from safarnama_api.review import auth
from safarnama_api.review.schemas import (
    AccountOut,
    Item,
    ItemDetail,
    ReviewIn,
    SessionOut,
    SetPasswordIn,
    SignInIn,
    SignUpIn,
)
from safarnama_api.review.service import (
    InvalidReviewError,
    NoRouteError,
    ReviewService,
    UnknownItemError,
)
from safarnama_api.stops.types import StopKind


def enabled(settings: Annotated[Settings, Depends(get_settings)]) -> None:
    if not settings.review_enabled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="review_disabled")


router = APIRouter(prefix="/review", tags=["review"], dependencies=[Depends(enabled)])

Ref = Annotated[str, Query(max_length=320)]


def get_session(request: Request) -> Iterator[Session]:
    database: Database = request.app.state.database
    with database.session() as session:
        yield session


Db = Annotated[Session, Depends(get_session)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


def get_account(session: Db, bearer: Bearer) -> Reviewer:
    """Anyone who is signed in, whatever their role."""
    reviewer = (
        auth.current_reviewer(session, bearer.credentials, datetime.now(UTC)) if bearer else None
    )
    if reviewer is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail="not_signed_in",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return reviewer


CurrentAccount = Annotated[Reviewer, Depends(get_account)]


def _not_allowed() -> HTTPException:
    return HTTPException(status.HTTP_403_FORBIDDEN, detail="not_allowed")


def get_reviewer(account: CurrentAccount) -> Reviewer:
    if account.role not in (Role.REVIEWER, Role.ADMIN):
        raise _not_allowed()
    return account


def get_admin(account: CurrentAccount) -> Reviewer:
    if account.role != Role.ADMIN:
        raise _not_allowed()
    return account


CurrentReviewer = Annotated[Reviewer, Depends(get_reviewer)]
# For endpoints that need a reviewer but don't use who it is.
signed_in = [Depends(get_reviewer)]


def get_service(session: Db, settings: Annotated[Settings, Depends(get_settings)]) -> ReviewService:
    return ReviewService(
        session=session, now=datetime.now(UTC), include_synthetic=settings.include_synthetic_data
    )


Service = Annotated[ReviewService, Depends(get_service)]


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail="item_not_found")


def _session_out(token: str) -> SessionOut:
    return SessionOut(token=token, expires_in_seconds=int(auth.SESSION_LIFETIME.total_seconds()))


@router.post("/sign-in")
def sign_in(session: Db, body: SignInIn) -> SessionOut:
    try:
        token = auth.sign_in(
            session, email=body.email, password=body.password, now=datetime.now(UTC)
        )
    except auth.WaitingForApprovalError as exc:
        session.commit()
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="waiting_for_approval") from exc
    session.commit()  # also when it failed, to count the attempt
    if token is None:
        # The same answer for a wrong password, an unknown email and a locked account.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="sign_in_failed")
    return _session_out(token)


@router.post("/sign-up", status_code=status.HTTP_204_NO_CONTENT)
def sign_up(session: Db, body: SignUpIn) -> None:
    """Asks for an account. An admin has to approve it before the first sign-in."""
    try:
        auth.request_account(
            session,
            email=body.email,
            name=body.name,
            password=body.password,
            now=datetime.now(UTC),
        )
    except auth.InvalidReviewerError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="not_valid") from exc
    except auth.EmailTakenError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="email_taken") from exc
    except auth.TooManyRequestsError as exc:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail="too_many") from exc
    session.commit()


@router.post("/set-password")
def set_password(session: Db, body: SetPasswordIn) -> SessionOut:
    """Uses an invite link to choose a password, and signs in."""
    token = auth.accept_invite(
        session, token=body.token, password=body.password, now=datetime.now(UTC)
    )
    if token is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="invite_not_valid")
    session.commit()
    return _session_out(token)


@router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT)
def sign_out(session: Db, bearer: Bearer) -> None:
    if bearer:
        auth.sign_out(session, bearer.credentials)
        session.commit()


@router.get("/me")
def me(account: CurrentAccount) -> AccountOut:
    return AccountOut.model_validate(account, from_attributes=True)


@router.get("/items", dependencies=signed_in)
def list_items(service: Service) -> list[Item]:
    """Every destination, attraction and drive, with its review status."""
    return service.items()


@router.get("/stops", dependencies=signed_in)
def list_stops(service: Service, drive: Ref, kind: StopKind) -> list[Item]:
    """Stops of one kind near a drive, in travel order."""
    try:
        return service.stops(drive, kind)
    except UnknownItemError as exc:
        raise _not_found() from exc
    except NoRouteError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=exc.reason) from exc


@router.get("/item", dependencies=signed_in)
def get_item(service: Service, ref: Ref) -> ItemDetail:
    try:
        return service.detail(ref)
    except UnknownItemError as exc:
        raise _not_found() from exc


@router.post("/item", status_code=status.HTTP_204_NO_CONTENT)
def save_review(service: Service, reviewer: CurrentReviewer, review: ReviewIn) -> None:
    """Record an answer. Confirmed values are used straight away."""
    try:
        service.save(review, reviewer)
    except UnknownItemError as exc:
        raise _not_found() from exc
    except InvalidReviewError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    service.session.commit()
