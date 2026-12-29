"""What reviewers send and see."""

from datetime import datetime
from enum import StrEnum
from typing import Annotated, Self
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, StringConstraints, model_validator

from safarnama_api.domain.vocabulary import ReviewBasis, ReviewOutcome, Role
from safarnama_api.routing.types import UnresolvedReason

Month = Annotated[int, Field(ge=1, le=12)]
VisitMinutes = Annotated[int, Field(ge=1, le=7 * 24 * 60)]
Trimmed = StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)


class ItemType(StrEnum):
    DESTINATION = "destination"
    ATTRACTION = "attraction"
    DRIVE = "drive"
    STOP = "stop"


class ItemStatus(StrEnum):
    OPEN = "open"
    CONFIRMED = "confirmed"
    PROBLEM = "problem"


class Access(StrEnum):
    CAR = "car"
    JEEP = "jeep"
    NO_ROAD = "no_road"


class Facts(BaseModel):
    """Values a reviewer can fill in. Blank means "not checked", never "none"."""

    model_config = ConfigDict(extra="forbid")

    lat: Annotated[float, Field(ge=-90, le=90)] | None = None
    lon: Annotated[float, Field(ge=-180, le=180)] | None = None
    visit_min_minutes: VisitMinutes | None = None
    visit_max_minutes: VisitMinutes | None = None
    season_start: Month | None = None
    season_end: Month | None = None
    season_note: Annotated[str, Trimmed] | None = None
    drive_minutes: Annotated[int, Field(ge=1, le=48 * 60)] | None = None
    access: Access | None = None

    @model_validator(mode="after")
    def _complete(self) -> Self:
        if (self.lat is None) != (self.lon is None):
            raise ValueError("Give both latitude and longitude, or neither.")
        if (self.visit_min_minutes is None) != (self.visit_max_minutes is None):
            raise ValueError("Give both the shortest and longest visit time, or neither.")
        if (
            self.visit_min_minutes is not None
            and self.visit_max_minutes is not None
            and self.visit_min_minutes > self.visit_max_minutes
        ):
            raise ValueError("The shortest visit time is longer than the longest.")
        if (self.season_start is None) != (self.season_end is None):
            raise ValueError("Give both the first and last open month, or neither.")
        if self.season_note is not None and self.season_start is None:
            raise ValueError("Give the open months as well as the note about them.")
        if self.access is Access.NO_ROAD and self.drive_minutes is not None:
            raise ValueError("Leave the drive time empty when there is no road.")
        return self


def is_google_maps(url: str) -> bool:
    parts = urlsplit(url)
    host = parts.hostname or ""
    google = "google" in host.split(".")
    return (
        host == "maps.app.goo.gl"
        or (host == "goo.gl" and parts.path.startswith("/maps"))
        or (google and (host.startswith("maps.") or parts.path.startswith("/maps")))
    )


def check_evidence(basis: ReviewBasis, source_url: HttpUrl | None) -> None:
    if source_url is not None and is_google_maps(str(source_url)):
        raise ValueError("Google Maps can't be the source: its terms don't allow copying data.")
    if basis is ReviewBasis.ONLINE and source_url is None:
        raise ValueError("Add the link you checked.")


class ReviewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ref: Annotated[str, Field(max_length=320)]
    outcome: ReviewOutcome
    basis: ReviewBasis
    source_url: Annotated[HttpUrl, Field(max_length=2000)] | None = None
    note: Annotated[str, Trimmed] | None = None
    facts: Facts = Facts()

    @model_validator(mode="after")
    def _evidence(self) -> Self:
        check_evidence(self.basis, self.source_url)
        if self.outcome is ReviewOutcome.PROBLEM:
            if self.note is None:
                raise ValueError("Say what is wrong in the note.")
            if self.facts != Facts():
                raise ValueError("To correct a detail, choose Confirm and enter the right value.")
        return self


class SignInIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: Annotated[str, Field(max_length=254)]
    password: Annotated[str, Field(max_length=128)]


class SetPasswordIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: Annotated[str, Field(max_length=100)]
    password: Annotated[str, Field(min_length=12, max_length=128)]


class SignUpIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, Field(max_length=80)]
    email: Annotated[str, Field(max_length=254)]
    password: Annotated[str, Field(min_length=12, max_length=128)]


class SessionOut(BaseModel):
    token: str
    expires_in_seconds: int


class AccountOut(BaseModel):
    name: str
    email: str
    role: Role


class PersonStatus(StrEnum):
    WAITING = "waiting"  # asked for an account
    INVITED = "invited"  # has a link, but no password yet
    ACTIVE = "active"
    BLOCKED = "blocked"


class PersonOut(BaseModel):
    id: UUID
    name: str
    email: str
    role: Role
    status: PersonStatus
    answers: int
    last_sign_in_at: datetime | None
    created_at: datetime
    is_you: bool
    can_change: bool  # whether whoever asks may change this account


class InviteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, Field(max_length=80)]
    email: Annotated[str, Field(max_length=254)]
    role: Role


class RoleIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Role


class LinkOut(BaseModel):
    """The secret part of an invite link. It is shown once and can't be read again."""

    token: str


class Item(BaseModel):
    ref: str
    type: ItemType
    title: str
    subtitle: str | None
    status: ItemStatus
    hidden: bool = False
    reviewer: str | None = None
    reviewed_at: datetime | None = None


class MapPoint(BaseModel):
    lat: float
    lon: float


class Estimate(BaseModel):
    """The routing engine's answer. `reason` is set when it found no route."""

    distance_meters: int | None = None
    duration_seconds: int | None = None
    reason: UnresolvedReason | None = None


class PastReview(BaseModel):
    outcome: ReviewOutcome
    basis: ReviewBasis
    reviewer: str
    source_url: str | None
    note: str | None
    facts: Facts
    created_at: datetime


class ItemDetail(BaseModel):
    item: Item
    facts: Facts  # what we hold now
    points: list[MapPoint]  # one for a place or stop, two for a drive
    estimate: Estimate | None = None
    history: list[PastReview]  # newest first
