import csv
import re
from collections import defaultdict
from pathlib import Path

from race_story.models import Entry, Event, Lap, PitStop, Race, SectorLap

EVENT_ID_PATTERN = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
DURATION_PATTERN = re.compile(r"(?:(\d+):)?(\d{1,2}):([0-5]\d)\.(\d{3})")


def duration_ms(value: str) -> int:
    match = DURATION_PATTERN.fullmatch(value)
    if not match:
        raise ValueError(f"Invalid report duration: {value!r}")
    hours, minutes, seconds, milliseconds = match.groups()
    return ((int(hours or 0) * 60 + int(minutes)) * 60 + int(seconds)) * 1000 + int(milliseconds)


def read_rows(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def load_event(event_id: str, root: Path = Path("data")) -> Event:
    if not EVENT_ID_PATTERN.fullmatch(event_id):
        raise ValueError(f"Invalid race ID: {event_id}")
    directory = root / event_id
    race = Race.model_validate_json((directory / "manifest.json").read_text(encoding="utf-8"))
    if race.id != event_id:
        raise ValueError(f"{directory}/manifest.json: race ID does not match the directory")

    entries = [
        Entry(
            number=row["number"],
            team=row["team"],
            model=row["model"],
            drivers=row["drivers"].split("|"),
            status=row["status"],
            category=row.get("category") or race.class_name,
            position=int(row["position"]) if row["position"] else None,
            sp9_position=int(row["sp9_position"]) if row.get("sp9_position") else None,
            completed_laps=int(row["completed_laps"]),
            official_time_ms=duration_ms(row["official_time"]) if row["official_time"] else None,
            penalty_ms=duration_ms(row["penalty"]) if row["penalty"] else 0,
            penalty_reason=row["penalty_reason"] or None,
            clock_group=row["clock_group"] or None,
            clock_offset_ms=int(row.get("clock_offset_ms") or 0),
        )
        for row in read_rows(directory / "entries.csv")
    ]
    laps = defaultdict(list)
    for row in read_rows(directory / "laps.csv"):
        laps[row["number"]].append(
            Lap(
                number=int(row["lap"]),
                duration_ms=duration_ms(row["duration"]),
                driver_code=int(row["driver_code"]) if row["driver_code"] else None,
                pit=row["pit"],
                page=int(row["page"]),
            )
        )
    pit_stops = defaultdict(list)
    for row in read_rows(directory / "pit_stops.csv"):
        pit_stops[row["number"]].append(
            PitStop(
                stop=int(row["stop"]),
                clock=row["clock"],
                duration_ms=duration_ms(row["duration"]),
                lap=int(row["lap"]) if row["lap"] else None,
                page=int(row["page"]),
            )
        )
    sectors = defaultdict(list)
    sector_file = directory / "sectors.csv"
    if sector_file.is_file():
        for row in read_rows(sector_file):
            sectors[row["number"]].append(SectorLap(
                lap=int(row["lap"]),
                splits_ms=[int(row[f"sector_{sector}_ms"]) for sector in range(1, race.sector_count + 1)],
                page=int(row["page"]) if row.get("page") else None,
            ))
    return Event(race=race, entries=entries, laps=laps, pit_stops=pit_stops, sectors=sectors)


def validate_event(event: Event) -> list[str]:
    """Reject structural errors and return discrepancies retained from the reports."""
    notes = []
    numbers = {entry.number for entry in event.entries}
    sources = {source.id: source for source in event.race.sources}
    if len(numbers) != len(event.entries):
        raise ValueError("entries.csv: duplicate car number")
    required_sources = {"classification", "laps"}
    if any(event.pit_stops.values()):
        required_sources.add("pits")
    if event.sectors:
        required_sources.add("sectors")
    if len(sources) != len(event.race.sources) or not required_sources <= sources.keys():
        raise ValueError("manifest.json: required source references must be present and unique")
    if "pits" not in sources and any(lap.pit for laps in event.laps.values() for lap in laps):
        notes.append("Pit-in laps are available. Stationary times are unavailable for this race.")
    featured = {event.race.featured_car, event.race.featured_rival}
    if len(featured) != 2 or not featured <= numbers:
        raise ValueError("manifest.json: featured car and rival must refer to distinct entries")
    if (event.laps.keys() | event.pit_stops.keys()) - numbers:
        raise ValueError("laps.csv or pit_stops.csv: unknown car number")
    if event.sectors.keys() - numbers:
        raise ValueError("sectors.csv: unknown car number")

    positions = defaultdict(list)
    for entry in event.entries:
        if entry.position is not None:
            positions[entry.category].append(entry.position)
    if any(sorted(group) != list(range(1, len(group) + 1)) for group in positions.values()):
        raise ValueError("entries.csv: positions must be unique and consecutive within each category")
    sp9_positions = sorted(entry.sp9_position for entry in event.entries if entry.sp9_position is not None)
    classified_sp9 = sum(len(group) for category, group in positions.items()
                        if category and category.startswith("SP9"))
    if sp9_positions and sp9_positions != list(range(1, classified_sp9 + 1)):
        raise ValueError("entries.csv: SP9 positions must cover all classified SP9 entries")

    for entry in event.entries:
        laps = event.laps.get(entry.number, [])
        stops = event.pit_stops.get(entry.number, [])
        label = f"#{entry.number}"
        if (entry.status == "classified") != (entry.position is not None):
            raise ValueError(f"{label} entries.csv: status and class position disagree")
        if entry.status == "classified" and entry.official_time_ms is None:
            raise ValueError(f"{label} entries.csv: classified entry has no official time")
        if entry.sp9_position is not None and (entry.status != "classified" or not (entry.category or "").startswith("SP9")):
            raise ValueError(f"{label} entries.csv: SP9 position requires a classified SP9 entry")
        if entry.clock_offset_ms and entry.clock_group is None:
            raise ValueError(f"{label} entries.csv: a clock offset requires a verified timing clock")
        lap_numbers = [lap.number for lap in laps]
        if lap_numbers != sorted(set(lap_numbers)) or any(n > entry.completed_laps for n in lap_numbers):
            raise ValueError(f"{label} laps.csv: invalid or duplicate lap number")
        missing_laps = sorted(set(range(1, entry.completed_laps + 1)) - set(lap_numbers))
        if missing_laps:
            notes.append(f"{label} lap report is missing laps {missing_laps}")
        for lap in laps:
            if lap.driver_code is None:
                notes.append(f"{label} lap {lap.number}: driver identity unavailable (lap report p. {lap.page})")
            elif lap.driver_code > len(entry.drivers):
                raise ValueError(f"{label} lap {lap.number}: unknown driver code (lap report p. {lap.page})")
        sectors = event.sectors.get(entry.number, [])
        if sectors:
            lap_times = {lap.number: lap.duration_ms for lap in laps}
            sector_laps = [sample.lap for sample in sectors]
            if sector_laps != sorted(set(sector_laps)):
                raise ValueError(f"{label} sectors.csv: sector laps must be unique and in order")
            for sample in sectors:
                if sample.lap > entry.completed_laps:
                    raise ValueError(f"{label} sectors.csv: lap {sample.lap} exceeds completed laps")
                if len(sample.splits_ms) != event.race.sector_count:
                    raise ValueError(f"{label} lap {sample.lap}: expected {event.race.sector_count} splits")
                if sample.lap not in lap_times:
                    notes.append(f"{label} lap {sample.lap}: sector timing has no matching lap report row")
                elif sum(sample.splits_ms) != lap_times[sample.lap]:
                    source = f"sector report p. {sample.page}" if sample.page else "sectors.csv"
                    raise ValueError(f"{label} lap {sample.lap}: splits do not match lap time ({source})")
        if [stop.stop for stop in stops] != list(range(1, len(stops) + 1)):
            raise ValueError(f"{label} pit_stops.csv: stop sequence must be unique and consecutive")

        markers = {lap.number: lap for lap in laps if lap.pit}
        matched = set()
        for stop in stops:
            if stop.lap is None:
                notes.append(f"{label} pit stop {stop.stop} has no matched lap (pit report p. {stop.page})")
            elif stop.lap not in markers or stop.lap in matched:
                raise ValueError(f"{label} pit stop {stop.stop}: invalid lap link (pit report p. {stop.page})")
            else:
                matched.add(stop.lap)
        if "pits" in sources:
            for lap_number in sorted(markers.keys() - matched):
                notes.append(f"{label} lap {lap_number} has no matched stop (lap report p. {markers[lap_number].page})")

        if entry.official_time_ms is not None and not missing_laps:
            difference = entry.official_time_ms - sum(lap.duration_ms for lap in laps) - entry.clock_offset_ms - entry.penalty_ms
            if difference:
                notes.append(f"{label} official time differs from the lap sum plus penalty by {difference:+,} ms (classification and lap report)")
    return notes
