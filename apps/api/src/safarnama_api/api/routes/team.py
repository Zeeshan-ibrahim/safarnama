"""Endpoints for admins: approve sign-up requests, change roles and block people."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from safarnama_api.api.routes.review import Db, enabled, get_admin
from safarnama_api.persistence.models import Reviewer
from safarnama_api.review.auth import InvalidReviewerError
from safarnama_api.review.schemas import InviteIn, LinkOut, PersonOut, RoleIn
from safarnama_api.review.team import NotPossibleError, TeamService, UnknownPersonError

router = APIRouter(prefix="/review/team", tags=["team"], dependencies=[Depends(enabled)])


def get_team(session: Db, admin: Annotated[Reviewer, Depends(get_admin)]) -> TeamService:
    return TeamService(session, admin, datetime.now(UTC))


Team = Annotated[TeamService, Depends(get_team)]


@contextmanager
def _saving(team: TeamService) -> Iterator[None]:
    try:
        yield
    except UnknownPersonError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="person_not_found") from exc
    except NotPossibleError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except InvalidReviewerError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="not_valid") from exc
    team.session.commit()


@router.get("")
def list_people(team: Team) -> list[PersonOut]:
    return team.people()


@router.post("")
def invite(team: Team, body: InviteIn) -> LinkOut:
    with _saving(team):
        token = team.invite(email=body.email, name=body.name, role=body.role)
    return LinkOut(token=token)


@router.post("/{person_id}/approve", status_code=status.HTTP_204_NO_CONTENT)
def approve(team: Team, person_id: UUID, body: RoleIn) -> None:
    with _saving(team):
        team.approve(person_id, body.role)


@router.post("/{person_id}/decline", status_code=status.HTTP_204_NO_CONTENT)
def decline(team: Team, person_id: UUID) -> None:
    with _saving(team):
        team.decline(person_id)


@router.post("/{person_id}/role", status_code=status.HTTP_204_NO_CONTENT)
def set_role(team: Team, person_id: UUID, body: RoleIn) -> None:
    with _saving(team):
        team.set_role(person_id, body.role)


@router.post("/{person_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def block(team: Team, person_id: UUID) -> None:
    with _saving(team):
        team.block(person_id)


@router.post("/{person_id}/unblock", status_code=status.HTTP_204_NO_CONTENT)
def unblock(team: Team, person_id: UUID) -> None:
    with _saving(team):
        team.unblock(person_id)


@router.post("/{person_id}/link")
def new_link(team: Team, person_id: UUID) -> LinkOut:
    """Ends their password and sessions, and makes a link to choose a new password."""
    with _saving(team):
        token = team.new_link(person_id)
    return LinkOut(token=token)
