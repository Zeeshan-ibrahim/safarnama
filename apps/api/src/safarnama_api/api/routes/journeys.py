"""Plans a journey. Nothing is stored: times are worked out again on every request."""

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from safarnama_api.api.routes.discovery import ErrorResponse
from safarnama_api.config import Settings, get_settings
from safarnama_api.db import Database
from safarnama_api.journey.schemas import AddIn, AddOut, JourneyIn, JourneyOut, TripIn, TripOut
from safarnama_api.journey.service import JourneyService, UnknownStopError
from safarnama_api.routing.valhalla import ValhallaProvider

router = APIRouter(
    prefix="/journeys",
    tags=["journeys"],
    responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"model": ErrorResponse}},
)


def get_service(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> Iterator[JourneyService]:
    database: Database = request.app.state.database
    engine = ValhallaProvider(
        str(settings.routing_url) if settings.routing_url else None,
        timeout_seconds=settings.routing_timeout_seconds,
        map_data_date=settings.routing_map_date,
    )
    try:
        with database.session() as session:
            yield JourneyService(
                session=session,
                engine=engine,
                now=datetime.now(UTC),
                max_road_gap_meters=settings.routing_max_road_gap_meters,
                include_synthetic=settings.include_synthetic_data,
            )
    finally:
        engine.close()


@router.post("/plan")
def plan_journey(
    service: Annotated[JourneyService, Depends(get_service)], journey: JourneyIn
) -> JourneyOut:
    """Routes, suggested breaks and warnings for a start, a destination and stops between.

    A leg without a route has a `reason` and no numbers, and then there are no totals.
    """
    try:
        return service.plan(journey)
    except UnknownStopError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="unknown_stop") from exc


@router.post("/add")
def add_stop(service: Annotated[JourneyService, Depends(get_service)], request: AddIn) -> AddOut:
    """The journey with one more stop, to show its effect before the traveller decides."""
    try:
        return service.add(request)
    except UnknownStopError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="unknown_stop") from exc


@router.post("/suggest")
def suggest_stops(
    service: Annotated[JourneyService, Depends(get_service)], trip: TripIn
) -> TripOut:
    """Overnight stops for a new trip, ready to send to `/journeys/plan`."""
    try:
        return service.suggest(trip)
    except UnknownStopError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="unknown_stop") from exc
