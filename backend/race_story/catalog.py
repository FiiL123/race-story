import json
import re
import sqlite3
import unicodedata
from collections import defaultdict
from collections.abc import Iterable
from contextlib import closing
from itertools import groupby
from pathlib import Path
from tempfile import NamedTemporaryFile

from race_story.importer import validate_event
from race_story.models import Entry, Event, Lap, PitStop, Race, SectorLap

CATALOG_NAME = "catalog.sqlite3"
SCHEMA_VERSION = 3


def name_tokens(name: str) -> list[str]:
    folded = unicodedata.normalize("NFKD", name.casefold())
    plain = "".join(character for character in folded if not unicodedata.combining(character))
    return re.findall(r"[^\W_]+", plain)


def load_driver_aliases() -> dict[str, tuple[str, str, str]]:
    groups = json.loads(Path(__file__).with_name("driver_aliases.json").read_text(encoding="utf-8"))
    aliases = {}
    for canonical, variants in groups.items():
        names = [name_tokens(name) for name in (canonical, *variants)]
        driver_id = "-".join(names[0])
        search_name = " ".join(token for tokens in names for token in tokens)
        for tokens in names:
            aliases["-".join(tokens)] = (driver_id, canonical, search_name)
    return aliases


def add_race(connection: sqlite3.Connection, event: Event, aliases: dict[str, tuple[str, str, str]]) -> None:
    race = event.race
    race_id = race.id
    connection.execute(
        """INSERT INTO races (id, label, name, date, venue, class_name, revision,
                              featured_car, featured_rival, track_layout)
           VALUES (:id, :label, :name, :date, :venue, :class_name, :revision,
                   :featured_car, :featured_rival, :track_layout)""",
        race.model_dump(mode="json", exclude={"sources"}),
    )
    connection.executemany(
        "INSERT INTO race_sources VALUES (?, ?, ?, ?, ?, ?)",
        ((race_id, source.id, source.label, str(source.url), source.pages, order)
         for order, source in enumerate(race.sources)),
    )
    for order, entry in enumerate(event.entries):
        number = entry.number
        category = entry.category or race.class_name
        connection.execute("INSERT OR IGNORE INTO race_classes VALUES (?, ?)", (race_id, category))
        connection.execute(
            """INSERT INTO entries (race_id, number, team, model, category, status,
                                   position, sp9_position, completed_laps, official_time_ms,
                                   penalty_ms, penalty_reason, clock_group, clock_offset_ms, entry_order)
               VALUES (:race_id, :number, :team, :model, :category, :status,
                       :position, :sp9_position, :completed_laps, :official_time_ms,
                       :penalty_ms, :penalty_reason, :clock_group, :clock_offset_ms, :entry_order)""",
            {**entry.model_dump(exclude={"drivers"}), "race_id": race_id, "category": category, "entry_order": order},
        )
        for driver_order, name in enumerate(entry.drivers, start=1):
            tokens = name_tokens(name)
            name_id = "-".join(tokens) or "name-" + name.encode().hex()
            driver_id, display, search_name = aliases.get(name_id, (name_id, name, " ".join(tokens)))
            driver = connection.execute("INSERT OR IGNORE INTO drivers VALUES (?, ?)", (driver_id, display))
            if driver.rowcount:
                connection.execute("INSERT INTO driver_search VALUES (?, ?)", (driver_id, search_name))
            connection.execute(
                "INSERT INTO entry_drivers VALUES (?, ?, ?, ?, ?)",
                (race_id, number, driver_id, driver_order, name),
            )
    connection.executemany(
        "INSERT INTO laps VALUES (?, ?, ?, ?, ?, ?, ?)",
        ((race_id, number, lap.number, lap.duration_ms, lap.driver_code, lap.pit, lap.page)
         for number, laps in event.laps.items() for lap in laps),
    )
    connection.executemany(
        "INSERT INTO pit_stops VALUES (?, ?, ?, ?, ?, ?, ?)",
        ((race_id, number, stop.stop, stop.clock.isoformat(), stop.duration_ms, stop.lap, stop.page)
         for number, stops in event.pit_stops.items() for stop in stops),
    )
    connection.executemany(
        "INSERT INTO sector_laps VALUES (?, ?, ?, ?)",
        ((race_id, number, sample.lap, sample.page) for number, samples in event.sectors.items() for sample in samples),
    )
    connection.executemany(
        "INSERT INTO sector_splits VALUES (?, ?, ?, ?, ?)",
        ((race_id, number, sample.lap, sector, duration)
         for number, samples in event.sectors.items() for sample in samples
         for sector, duration in enumerate(sample.splits_ms, start=1)),
    )


def add_season(connection: sqlite3.Connection, season: dict) -> None:
    year = season["year"]
    connection.execute("INSERT INTO seasons VALUES (?, ?, ?)", (year, season["name"], season["source_url"]))
    connection.executemany(
        """INSERT INTO calendar_events (year, id, kind, event_order, label, name, date, end_date, hours, status, source_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        ((year, item["id"], kind, order, item["label"], item.get("name"), item["date"],
          item.get("end_date"), item.get("hours"), item["status"], item.get("source_url"))
         for kind in ("rounds", "events") for order, item in enumerate(season.get(kind, []))),
    )


def build_catalog(data_dir: Path, events: Iterable[Event], season_dir: Path = Path("data/seasons")) -> Path:
    aliases = load_driver_aliases()
    target = data_dir / CATALOG_NAME
    data_dir.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=data_dir, suffix=".sqlite3", delete=False) as file:
        temporary = Path(file.name)
    try:
        with closing(sqlite3.connect(temporary)) as connection, connection:
            connection.execute("PRAGMA foreign_keys = ON")
            connection.executescript(Path(__file__).with_name("catalog.sql").read_text(encoding="utf-8"))
            for event in events:
                validate_event(event)
                add_race(connection, event, aliases)
            for path in sorted(season_dir.glob("[0-9][0-9][0-9][0-9].json")):
                add_season(connection, json.loads(path.read_text(encoding="utf-8")))
        temporary.chmod(0o644)
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return target


def open_catalog(path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    return connection


def read_event(connection: sqlite3.Connection, race_row: sqlite3.Row) -> Event:
    race_id = race_row["id"]
    sources = connection.execute(
        "SELECT id, label, url, pages FROM race_sources WHERE race_id = ? ORDER BY source_order", (race_id,),
    )
    race = Race(**dict(race_row), sources=[dict(row) for row in sources])

    rosters = defaultdict(list)
    for row in connection.execute(
        "SELECT number, reported_name FROM entry_drivers WHERE race_id = ? ORDER BY number, driver_order", (race_id,),
    ):
        rosters[row["number"]].append(row["reported_name"])
    entries = [
        Entry(**dict(row), drivers=rosters[row["number"]])
        for row in connection.execute("SELECT * FROM entries WHERE race_id = ? ORDER BY entry_order", (race_id,))
    ]

    laps = defaultdict(list)
    for row in connection.execute(
        "SELECT number AS car, lap AS number, duration_ms, driver_code, pit, page FROM laps WHERE race_id = ? ORDER BY car, lap",
        (race_id,),
    ):
        laps[row["car"]].append(Lap(**dict(row)))

    stops = defaultdict(list)
    for row in connection.execute("SELECT * FROM pit_stops WHERE race_id = ? ORDER BY number, stop", (race_id,)):
        stops[row["number"]].append(PitStop(**dict(row)))

    sectors = defaultdict(list)
    splits = connection.execute(
        """SELECT sector_splits.number, sector_splits.lap, sector_splits.duration_ms, sector_laps.page
           FROM sector_splits JOIN sector_laps USING (race_id, number, lap)
           WHERE race_id = ? ORDER BY sector_splits.number, sector_splits.lap, sector_splits.sector""", (race_id,),
    )
    for (number, lap, page), samples in groupby(splits, lambda row: (row["number"], row["lap"], row["page"])):
        sectors[number].append(SectorLap(lap=lap, page=page, splits_ms=[row["duration_ms"] for row in samples]))
    return Event(race=race, entries=entries, laps=laps, pit_stops=stops, sectors=sectors)


def read_catalog(path: Path) -> tuple[dict[str, Event], dict[int, dict]]:
    if not path.is_file():
        raise ValueError(f"No timing database at {path}. Run race-story build first.")
    with closing(open_catalog(path)) as connection:
        if connection.execute("PRAGMA user_version").fetchone()[0] not in {2, SCHEMA_VERSION}:
            raise ValueError(f"Unsupported timing database at {path}. Run race-story build without --event to rebuild it.")
        events = {row["id"]: read_event(connection, row) for row in connection.execute("SELECT * FROM races ORDER BY id")}
        seasons = {
            row["year"]: {**dict(row), "rounds": [], "events": []}
            for row in connection.execute("SELECT * FROM seasons ORDER BY year")
        }
        for row in connection.execute("SELECT * FROM calendar_events ORDER BY year, kind, event_order"):
            seasons[row["year"]][row["kind"]].append({
                key: row[key] for key in ("id", "label", "name", "date", "end_date", "hours", "status", "source_url")
                if row[key] is not None
            })
        return events, seasons


def search_drivers(path: Path, query: str, limit: int, offset: int) -> list[dict]:
    tokens = name_tokens(query)
    if query.strip() and not tokens:
        return []
    if tokens:
        # Tokens contain only letters and digits, so user punctuation cannot change the FTS query.
        match = " AND ".join(f'"{token}"*' for token in tokens)
        source = "driver_search JOIN drivers ON drivers.id = driver_search.driver_id"
        condition = "WHERE driver_search MATCH ?"
        parameters = (match, limit, offset)
    else:
        source = "drivers"
        condition = ""
        parameters = (limit, offset)
    with closing(open_catalog(path)) as connection:
        rows = connection.execute(
            f"""SELECT drivers.id, drivers.name,
                       COUNT(DISTINCT entry_drivers.race_id) AS race_count
                FROM {source}
                JOIN entry_drivers ON entry_drivers.driver_id = drivers.id
                {condition}
                GROUP BY drivers.id
                ORDER BY drivers.id
                LIMIT ? OFFSET ?""",
            parameters,
        )
        return [dict(row) for row in rows]


def driver_profile(path: Path, driver_id: str) -> dict | None:
    with closing(open_catalog(path)) as connection:
        driver = connection.execute("SELECT id, name FROM drivers WHERE id = ?", (driver_id,)).fetchone()
        if driver is None:
            return None
        rows = connection.execute(
            """SELECT DISTINCT races.id AS race_id, races.label AS race_label,
                      races.name AS race_name, races.date, entries.number, entries.team,
                      entries.model, entries.category, entries.status, entries.position,
                      entries.completed_laps
               FROM entry_drivers
               JOIN entries USING (race_id, number)
               JOIN races ON races.id = entries.race_id
               WHERE entry_drivers.driver_id = ?
               ORDER BY races.date DESC, races.id, CAST(entries.number AS INTEGER), entries.number""",
            (driver_id,),
        )
        return {**dict(driver), "entries": [dict(row) for row in rows]}
