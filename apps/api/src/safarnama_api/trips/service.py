from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from safarnama_api.persistence.models import Reviewer, Trip
from safarnama_api.trips.schemas import TripChange, TripIn, TripOut

MAX_RECENT = 20
MAX_SAVED = 100


class UnknownTripError(Exception):
    """No such trip in this account. Someone else's trip counts as unknown too."""


class TooManyTripsError(Exception):
    """The account has as many saved trips as it can hold."""


def _out(trip: Trip) -> TripOut:
    return TripOut.model_validate(trip, from_attributes=True)


def _title(trip: TripIn) -> str:
    return f"{trip.preview.stops[0].name} to {trip.preview.stops[-1].name}"


@dataclass(frozen=True)
class TripService:
    session: Session
    account: Reviewer
    now: datetime

    def list(self) -> Sequence[TripOut]:
        """Saved trips and recent journeys, the last changed first."""
        return [
            _out(trip)
            for trip in self.session.scalars(
                select(Trip)
                .where(Trip.account_id == self.account.id)
                .order_by(Trip.updated_at.desc(), Trip.id)
            )
        ]

    def get(self, trip_id: UUID) -> TripOut:
        return _out(self._find(trip_id))

    def keep(self, new: TripIn) -> TripOut:
        """Keeps a journey as a recent one. Planning the same journey again doesn't repeat it."""
        self._lock()
        journey = new.journey.model_dump(mode="json")
        trip = self.session.scalar(
            select(Trip)
            .where(Trip.account_id == self.account.id, Trip.journey == journey)
            .order_by(Trip.saved.desc(), Trip.updated_at.desc())
            .limit(1)
        )
        if trip is None:
            trip = Trip(
                account_id=self.account.id, saved=False, created_at=self.now, updated_at=self.now
            )
            self._fill(trip, new)
            self.session.add(trip)
        elif not trip.saved:
            trip.updated_at = self.now
        self.session.flush()
        self._forget_old()
        return _out(trip)

    def replace(self, trip_id: UUID, new: TripIn) -> TripOut:
        """The journey was edited."""
        trip = self._find(trip_id)
        self._fill(trip, new)
        trip.updated_at = self.now
        self.session.flush()
        return _out(trip)

    def change(self, trip_id: UUID, change: TripChange) -> TripOut:
        self._lock()
        trip = self._find(trip_id)
        if change.saved and not trip.saved:
            self._check_room()
            trip.saved = True
            trip.updated_at = self.now
        if "name" in change.model_fields_set:
            trip.name = change.name
        self.session.flush()
        return _out(trip)

    def copy(self, trip_id: UUID) -> TripOut:
        """A saved copy, to try something else without losing the first one."""
        self._lock()
        trip = self._find(trip_id)
        self._check_room()
        copy = Trip(
            account_id=self.account.id,
            saved=True,
            name=f"Copy of {trip.name or trip.title}"[:80],
            title=trip.title,
            journey=trip.journey,
            preview=trip.preview,
            created_at=self.now,
            updated_at=self.now,
        )
        self.session.add(copy)
        self.session.flush()
        return _out(copy)

    def remove(self, trip_id: UUID) -> None:
        self.session.delete(self._find(trip_id))
        self.session.flush()

    def _lock(self) -> None:
        # Two tabs of one person take turns, so that limits hold and nothing is kept twice.
        self.session.execute(
            select(Reviewer.id).where(Reviewer.id == self.account.id).with_for_update()
        )

    def _find(self, trip_id: UUID) -> Trip:
        trip = self.session.scalar(
            select(Trip).where(Trip.id == trip_id, Trip.account_id == self.account.id)
        )
        if trip is None:
            raise UnknownTripError
        return trip

    @staticmethod
    def _fill(trip: Trip, new: TripIn) -> None:
        trip.journey = new.journey.model_dump(mode="json")
        trip.preview = new.preview.model_dump(mode="json")
        trip.title = _title(new)

    def _check_room(self) -> None:
        saved = self.session.scalar(
            select(func.count())
            .select_from(Trip)
            .where(Trip.account_id == self.account.id, Trip.saved)
        )
        if (saved or 0) >= MAX_SAVED:
            raise TooManyTripsError

    def _forget_old(self) -> None:
        old = (
            select(Trip.id)
            .where(Trip.account_id == self.account.id, Trip.saved.is_(False))
            .order_by(Trip.updated_at.desc(), Trip.id)
            .offset(MAX_RECENT)
        )
        self.session.execute(delete(Trip).where(Trip.id.in_(old)))
