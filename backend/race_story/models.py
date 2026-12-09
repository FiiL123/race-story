from datetime import date, time
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, PositiveInt


class SourceRef(BaseModel):
    id: str
    label: str
    url: HttpUrl
    pages: str


class Race(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    label: str
    name: str
    venue: str
    date: date
    class_name: str
    revision: str
    featured_car: str
    featured_rival: str
    sources: list[SourceRef]
    track_layout: Literal["nls", "24h"] | None = None

    @property
    def sector_count(self) -> int:
        return 5 if self.track_layout == "nls" else 9


class Entry(BaseModel):
    number: str = Field(pattern=r"^[0-9]+$")
    team: str
    model: str
    drivers: list[str] = Field(min_length=1)
    status: Literal["classified", "dnf", "dnc", "dns", "dsq"]
    category: str | None = None
    position: PositiveInt | None
    sp9_position: PositiveInt | None = None
    completed_laps: int = Field(ge=0)
    official_time_ms: PositiveInt | None
    penalty_ms: int = Field(ge=0)
    penalty_reason: str | None
    clock_group: str | None
    clock_offset_ms: int = Field(default=0, ge=0)


class Lap(BaseModel):
    number: PositiveInt
    duration_ms: PositiveInt
    driver_code: PositiveInt | None
    pit: bool
    page: PositiveInt


class PitStop(BaseModel):
    stop: PositiveInt
    clock: time
    duration_ms: PositiveInt
    lap: PositiveInt | None
    page: PositiveInt


class SectorLap(BaseModel):
    lap: PositiveInt
    splits_ms: list[PositiveInt]
    page: PositiveInt | None = None


class Event(BaseModel):
    race: Race
    entries: list[Entry]
    laps: dict[str, list[Lap]]
    pit_stops: dict[str, list[PitStop]]
    sectors: dict[str, list[SectorLap]] = Field(default_factory=dict)
