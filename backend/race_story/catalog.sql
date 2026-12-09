PRAGMA user_version = 3;

CREATE TABLE races (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    venue TEXT NOT NULL,
    class_name TEXT NOT NULL,
    revision TEXT NOT NULL,
    featured_car TEXT NOT NULL,
    featured_rival TEXT NOT NULL,
    track_layout TEXT
);

CREATE TABLE race_sources (
    race_id TEXT NOT NULL REFERENCES races (id),
    id TEXT NOT NULL,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    pages TEXT NOT NULL,
    source_order INTEGER NOT NULL,
    PRIMARY KEY (race_id, id)
);

CREATE TABLE race_classes (
    race_id TEXT NOT NULL REFERENCES races (id),
    name TEXT NOT NULL,
    PRIMARY KEY (race_id, name)
);

CREATE TABLE entries (
    race_id TEXT NOT NULL REFERENCES races (id),
    number TEXT NOT NULL,
    team TEXT NOT NULL,
    model TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL,
    position INTEGER,
    sp9_position INTEGER,
    completed_laps INTEGER NOT NULL,
    official_time_ms INTEGER,
    penalty_ms INTEGER NOT NULL,
    penalty_reason TEXT,
    clock_group TEXT,
    clock_offset_ms INTEGER NOT NULL,
    entry_order INTEGER NOT NULL,
    PRIMARY KEY (race_id, number),
    FOREIGN KEY (race_id, category) REFERENCES race_classes (race_id, name)
);

CREATE TABLE drivers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE entry_drivers (
    race_id TEXT NOT NULL,
    number TEXT NOT NULL,
    driver_id TEXT NOT NULL REFERENCES drivers (id),
    driver_order INTEGER NOT NULL,
    reported_name TEXT NOT NULL,
    PRIMARY KEY (race_id, number, driver_order),
    FOREIGN KEY (race_id, number) REFERENCES entries (race_id, number)
);

CREATE INDEX entry_drivers_by_driver ON entry_drivers (driver_id, race_id, number);
CREATE INDEX entries_by_class ON entries (race_id, category, position);

CREATE VIRTUAL TABLE driver_search USING fts5(driver_id UNINDEXED, search_name);

CREATE TABLE laps (
    race_id TEXT NOT NULL,
    number TEXT NOT NULL,
    lap INTEGER NOT NULL CHECK (lap > 0),
    duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
    driver_code INTEGER,
    pit INTEGER NOT NULL CHECK (pit IN (0, 1)),
    page INTEGER NOT NULL,
    PRIMARY KEY (race_id, number, lap),
    FOREIGN KEY (race_id, number) REFERENCES entries (race_id, number),
    FOREIGN KEY (race_id, number, driver_code) REFERENCES entry_drivers (race_id, number, driver_order)
) WITHOUT ROWID;

CREATE TABLE pit_stops (
    race_id TEXT NOT NULL,
    number TEXT NOT NULL,
    stop INTEGER NOT NULL CHECK (stop > 0),
    clock TEXT NOT NULL,
    duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
    lap INTEGER,
    page INTEGER NOT NULL,
    PRIMARY KEY (race_id, number, stop),
    FOREIGN KEY (race_id, number) REFERENCES entries (race_id, number),
    FOREIGN KEY (race_id, number, lap) REFERENCES laps (race_id, number, lap)
) WITHOUT ROWID;

CREATE TABLE sector_laps (
    race_id TEXT NOT NULL,
    number TEXT NOT NULL,
    lap INTEGER NOT NULL CHECK (lap > 0),
    page INTEGER,
    PRIMARY KEY (race_id, number, lap),
    FOREIGN KEY (race_id, number) REFERENCES entries (race_id, number)
) WITHOUT ROWID;

CREATE TABLE sector_splits (
    race_id TEXT NOT NULL,
    number TEXT NOT NULL,
    lap INTEGER NOT NULL,
    sector INTEGER NOT NULL CHECK (sector > 0),
    duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
    PRIMARY KEY (race_id, number, lap, sector),
    FOREIGN KEY (race_id, number, lap) REFERENCES sector_laps (race_id, number, lap)
) WITHOUT ROWID;

CREATE TABLE seasons (
    year INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    source_url TEXT NOT NULL
);

CREATE TABLE calendar_events (
    year INTEGER NOT NULL REFERENCES seasons (year),
    id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('rounds', 'events')),
    event_order INTEGER NOT NULL,
    label TEXT NOT NULL,
    name TEXT,
    date TEXT NOT NULL,
    end_date TEXT,
    hours INTEGER,
    status TEXT NOT NULL,
    source_url TEXT,
    PRIMARY KEY (year, id)
) WITHOUT ROWID;
