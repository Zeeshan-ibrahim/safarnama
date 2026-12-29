"""What admins do with accounts: approve requests, change roles and block people.

Admins look after users and reviewers. Only the superadmin can add, change or block admins.
Nobody can change their own account here, and nobody can make a superadmin: that takes the
`safarnama-reviewers superadmin` command.
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import Role
from safarnama_api.persistence.models import Review, Reviewer
from safarnama_api.review import auth
from safarnama_api.review.schemas import PersonOut, PersonStatus


class UnknownPersonError(Exception):
    pass


class NotPossibleError(Exception):
    """The change doesn't fit the account as it is now. The message is a code."""


def status_of(person: Reviewer) -> PersonStatus:
    if not person.active:
        return PersonStatus.BLOCKED
    if person.pending:
        return PersonStatus.WAITING
    return PersonStatus.ACTIVE if person.password_hash else PersonStatus.INVITED


@dataclass(frozen=True)
class TeamService:
    """The caller commits."""

    session: Session
    admin: Reviewer
    now: datetime

    def people(self) -> list[PersonOut]:
        """Requests first, oldest at the top. Then everyone else by name."""
        answers = (
            select(Review.reviewer_id, func.count().label("total"))
            .group_by(Review.reviewer_id)
            .subquery()
        )
        rows = self.session.execute(
            select(Reviewer, func.coalesce(answers.c.total, 0))
            .outerjoin(answers, answers.c.reviewer_id == Reviewer.id)
            .order_by(func.lower(Reviewer.name), Reviewer.email)
        ).all()
        people = [
            PersonOut(
                id=p.id,
                name=p.name,
                email=p.email,
                role=Role(p.role),
                status=status_of(p),
                answers=total,
                last_sign_in_at=p.last_sign_in_at,
                created_at=p.created_at,
                is_you=p.id == self.admin.id,
                can_change=p.id != self.admin.id and self._may_give(Role(p.role)),
            )
            for p, total in rows
        ]
        waiting = [p for p in people if p.status is PersonStatus.WAITING]
        return sorted(waiting, key=lambda p: p.created_at) + [p for p in people if p not in waiting]

    def invite(self, *, email: str, name: str, role: Role) -> str:
        """Adds someone new. Returns the secret for their link."""
        self._check_role(role)
        cleaned = email.strip().lower()
        if self.session.scalar(select(Reviewer.id).where(Reviewer.email == cleaned)):
            raise NotPossibleError("email_taken")
        return auth.invite(self.session, email=email, name=name, now=self.now, role=role)

    def approve(self, person_id: UUID) -> None:
        person = self._person(person_id)
        if status_of(person) is not PersonStatus.WAITING:
            raise NotPossibleError("not_waiting")
        person.pending = False

    def decline(self, person_id: UUID) -> None:
        """Deletes the request, so we don't keep details of people we turned away."""
        person = self._person(person_id)
        if status_of(person) is not PersonStatus.WAITING:
            raise NotPossibleError("not_waiting")
        self.session.delete(person)

    def set_role(self, person_id: UUID, role: Role) -> None:
        self._check_role(role)
        person = self._person(person_id)
        if person.pending:
            raise NotPossibleError("waiting")
        person.role = role

    def block(self, person_id: UUID) -> None:
        person = self._person(person_id)
        if person.pending:
            raise NotPossibleError("waiting")
        auth.block(self.session, person)

    def unblock(self, person_id: UUID) -> None:
        self._person(person_id).active = True

    def new_link(self, person_id: UUID) -> str:
        person = self._person(person_id)
        if status_of(person) not in (PersonStatus.ACTIVE, PersonStatus.INVITED):
            raise NotPossibleError("not_active")
        return auth.new_link(self.session, person, self.now)

    def _may_give(self, role: Role) -> bool:
        """The same rule for giving a role and for changing someone who has it."""
        if role is Role.ADMIN:
            return self.admin.role == Role.SUPERADMIN
        return role is not Role.SUPERADMIN

    def _check_role(self, role: Role) -> None:
        if not self._may_give(role):
            raise NotPossibleError("superadmin_only")

    def _person(self, person_id: UUID) -> Reviewer:
        if person_id == self.admin.id:
            raise NotPossibleError("own_account")
        person = self.session.get(Reviewer, person_id, with_for_update=True)
        if person is None:
            raise UnknownPersonError
        self._check_role(Role(person.role))
        return person
