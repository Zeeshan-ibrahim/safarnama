"""Someone's own journeys. Every endpoint works on the signed-in account only."""

from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from safarnama_api.api.routes.review import CurrentAccount, Db
from safarnama_api.trips.schemas import TripChange, TripIn, TripOut
from safarnama_api.trips.service import TooManyTripsError, TripService, UnknownTripError

router = APIRouter(prefix="/trips", tags=["trips"])


def get_trips(session: Db, account: CurrentAccount) -> TripService:
    return TripService(session, account, datetime.now(UTC))


Trips = Annotated[TripService, Depends(get_trips)]


@contextmanager
def _saving(trips: TripService) -> Iterator[None]:
    try:
        yield
    except UnknownTripError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="trip_not_found") from exc
    except TooManyTripsError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="too_many_trips") from exc
    trips.session.commit()


@router.get("")
def list_trips(trips: Trips) -> Sequence[TripOut]:
    return trips.list()


@router.post("")
def keep_trip(trips: Trips, body: TripIn) -> TripOut:
    with _saving(trips):
        kept = trips.keep(body)
    return kept


@router.get("/{trip_id}")
def get_trip(trips: Trips, trip_id: UUID) -> TripOut:
    with _saving(trips):
        trip = trips.get(trip_id)
    return trip


@router.put("/{trip_id}")
def replace_trip(trips: Trips, trip_id: UUID, body: TripIn) -> TripOut:
    with _saving(trips):
        trip = trips.replace(trip_id, body)
    return trip


@router.patch("/{trip_id}")
def change_trip(trips: Trips, trip_id: UUID, body: TripChange) -> TripOut:
    with _saving(trips):
        trip = trips.change(trip_id, body)
    return trip


@router.post("/{trip_id}/copy")
def copy_trip(trips: Trips, trip_id: UUID) -> TripOut:
    with _saving(trips):
        copy = trips.copy(trip_id)
    return copy


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_trip(trips: Trips, trip_id: UUID) -> None:
    with _saving(trips):
        trips.remove(trip_id)
