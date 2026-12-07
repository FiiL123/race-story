import json
from dataclasses import asdict
from pathlib import Path
from tempfile import NamedTemporaryFile

from race_story.analysis import build_gap_series, find_moments, lap_totals, rank_rivals, score_fight, summarize_finish, time_reconciles
from race_story.field import build_field_analysis
from race_story.importer import validate_event
from race_story.models import Entry, Event
from race_story.sectors import build_sector_analysis

SCHEMA_VERSION = 1


def build_recap(event: Event, selected: Entry) -> dict:
    laps = event.laps.get(selected.number, [])
    stops = event.pit_stops.get(selected.number, [])
    lap_sum = lap_totals(laps).get(selected.completed_laps)
    comparisons = {}
    fights = []
    for rival in event.entries:
        if selected.number == rival.number:
            continue
        rival_laps = event.laps.get(rival.number, [])
        rival_stops = event.pit_stops.get(rival.number, [])
        points = build_gap_series(selected, rival, laps, rival_laps)
        finish = summarize_finish(selected, rival, laps, rival_laps)
        moments = find_moments(points, stops + rival_stops)
        fight = score_fight(rival, points, finish, stops + rival_stops)
        if fight and selected.category == rival.category:
            fights.append(fight)
        comparisons[rival.number] = {
            "points": [asdict(point) for point in points],
            "moments": [asdict(moment) for moment in moments],
            "finish": asdict(finish),
            "pit_stops": [stop.model_dump(mode="json") for stop in rival_stops],
            "pit_markers": [lap.number for lap in rival_laps if lap.pit],
        }

    return {
        "car": selected.model_dump(mode="json"),
        "lap_sum_ms": lap_sum,
        "time_reconciles": time_reconciles(selected, lap_sum),
        "pit_stops": [stop.model_dump(mode="json") for stop in stops],
        "pit_markers": [lap.number for lap in laps if lap.pit],
        "fights": [asdict(fight) for fight in rank_rivals(fights)],
        "comparisons": comparisons,
        "sources": [source.model_dump(mode="json") for source in event.race.sources],
    }


def write_event_bundle(event: Event, out: Path) -> Path:
    validate_event(event)
    bundle = {
        "schema_version": SCHEMA_VERSION,
        "race": event.race.model_dump(mode="json"),
        "entries": [entry.model_dump(mode="json") for entry in event.entries],
        "analysis": build_field_analysis(event),
        "recaps": {entry.number: build_recap(event, entry) for entry in event.entries},
    }
    if event.sectors:
        bundle["sectors"] = build_sector_analysis(event)
    out.mkdir(parents=True, exist_ok=True)
    target = out / f"{event.race.id}.json"
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=out, delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(bundle, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            stream.write("\n")
        temporary.replace(target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return target
