from collections import Counter

from race_story.analysis import lap_totals
from race_story.models import Entry, Event, Lap, PitStop


def build_car_timing(entry: Entry, laps: list[Lap], stops: list[PitStop]) -> dict:
    stops_by_lap = {stop.lap: stop.duration_ms for stop in stops}
    samples = []
    stints = []
    previous = None
    for lap in laps:
        driver = entry.drivers[lap.driver_code - 1] if lap.driver_code is not None else "Unknown driver"
        adjacent = previous is not None and previous.number + 1 == lap.number
        out_lap = adjacent and previous.pit
        samples.append({
            "lap": lap.number,
            "time_ms": lap.duration_ms,
            "driver": driver,
            "pit_in": lap.pit,
            "pit_out": out_lap,
        })
        if not adjacent or out_lap or previous.driver_code != lap.driver_code:
            stints.append({
                "start_lap": lap.number, "end_lap": lap.number, "driver": driver,
                "driver_code": lap.driver_code, "pit_in": lap.pit,
                "stationary_ms": stops_by_lap.get(lap.number),
            })
        else:
            stints[-1].update(
                end_lap=lap.number, pit_in=lap.pit, stationary_ms=stops_by_lap.get(lap.number),
            )
        previous = lap

    pace_laps = (sample for sample in samples if sample["lap"] > 1 and not (sample["pit_in"] or sample["pit_out"]))
    best = min(pace_laps, key=lambda sample: sample["time_ms"], default=None)
    return {"laps": samples, "stints": stints, "best_lap": best}


def leader_gaps(entries: list[Entry], totals: dict[str, dict[int, int]]) -> list[dict]:
    clocks = Counter(entry.clock_group for entry in entries if entry.clock_group and totals[entry.number])
    if not clocks:
        return []
    clock, _ = clocks.most_common(1)[0]
    comparable = [entry for entry in entries if entry.clock_group == clock]
    last_lap = max((max(totals[entry.number], default=0) for entry in comparable), default=0)
    result = []
    for lap in range(1, last_lap + 1):
        crossings = {
            entry.number: totals[entry.number][lap]
            for entry in comparable if lap in totals[entry.number]
        }
        if not crossings:
            continue
        leader = min(crossings, key=crossings.__getitem__)
        result.append({
            "lap": lap, "leader": leader,
            "gaps_ms": {number: elapsed - crossings[leader] for number, elapsed in crossings.items()},
        })
    return result


def build_field_analysis(event: Event) -> dict:
    totals = {
        entry.number: lap_totals(event.laps.get(entry.number, []), entry.clock_offset_ms)
        for entry in event.entries
    }
    categories = sorted({entry.category for entry in event.entries if entry.category})
    groups = {"": [entry for entry in event.entries if (entry.category or "").startswith("SP9")]}
    groups.update((category, [entry for entry in event.entries if entry.category == category]) for category in categories)
    return {
        "cars": {
            entry.number: build_car_timing(
                entry, event.laps.get(entry.number, []), event.pit_stops.get(entry.number, []),
            )
            for entry in event.entries
        },
        "gaps": {category: leader_gaps(entries, totals) for category, entries in groups.items()},
    }
