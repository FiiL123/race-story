from dataclasses import dataclass
from itertools import groupby, pairwise

from race_story.models import Entry, Lap, PitStop

CLOSE_LAP_MS = 30_000
CLOSE_FINISH_MS = 90_000


@dataclass
class GapPoint:
    lap: int
    gap_ms: int | None
    selected_elapsed_ms: int | None
    rival_elapsed_ms: int | None
    selected_driver: str | None
    rival_driver: str | None
    selected_change: bool
    rival_change: bool
    selected_pit: bool
    rival_pit: bool
    in_pit_window: bool


@dataclass
class Finish:
    selected_lap_sum_ms: int | None
    rival_lap_sum_ms: int | None
    raw_gap_ms: int | None
    official_gap_ms: int | None
    penalty_reversal: bool
    selected_reconciles: bool
    rival_reconciles: bool


@dataclass
class Moment:
    kind: str
    start_lap: int
    end_lap: int
    start_gap_ms: int
    end_gap_ms: int
    delta_ms: int
    peak_lap: int | None = None
    peak_gap_ms: int | None = None


@dataclass
class Fight:
    number: str
    score: int
    close_laps: int
    order_changes: int
    raw_finish_gap_ms: int | None
    penalty_reversal: bool
    start_lap: int
    end_lap: int
    start_gap_ms: int
    end_gap_ms: int


def lap_totals(laps: list[Lap], clock_offset_ms: int = 0) -> dict[int, int]:
    totals = {}
    elapsed = clock_offset_ms
    for expected, lap in enumerate(laps, start=1):
        if lap.number != expected:
            break
        elapsed += lap.duration_ms
        totals[lap.number] = elapsed
    return totals


def time_reconciles(entry: Entry, lap_sum: int | None) -> bool:
    return lap_sum is not None and lap_sum + entry.clock_offset_ms + entry.penalty_ms == entry.official_time_ms


def build_gap_series(
    selected: Entry,
    rival: Entry,
    selected_laps: list[Lap],
    rival_laps: list[Lap],
) -> list[GapPoint]:
    selected_by_lap = {lap.number: lap for lap in selected_laps}
    rival_by_lap = {lap.number: lap for lap in rival_laps}
    selected_totals = lap_totals(selected_laps, selected.clock_offset_ms)
    rival_totals = lap_totals(rival_laps, rival.clock_offset_ms)
    shared_clock = selected.clock_group is not None and selected.clock_group == rival.clock_group
    pit_windows = {
        number for lap in (*selected_laps, *rival_laps) if lap.pit
        for number in (lap.number, lap.number + 1)
    }
    points = []
    for number in range(1, min(selected.completed_laps, rival.completed_laps) + 1):
        a = selected_by_lap.get(number)
        b = rival_by_lap.get(number)
        previous_a = selected_by_lap.get(number - 1)
        previous_b = rival_by_lap.get(number - 1)
        a_time = selected_totals.get(number)
        b_time = rival_totals.get(number)
        gap = b_time - a_time if shared_clock and a_time is not None and b_time is not None else None
        points.append(
            GapPoint(
                lap=number,
                gap_ms=gap,
                selected_elapsed_ms=a_time,
                rival_elapsed_ms=b_time,
                selected_driver=selected.drivers[a.driver_code - 1] if a and a.driver_code else None,
                rival_driver=rival.drivers[b.driver_code - 1] if b and b.driver_code else None,
                selected_change=bool(a and a.driver_code and previous_a and previous_a.driver_code and a.driver_code != previous_a.driver_code),
                rival_change=bool(b and b.driver_code and previous_b and previous_b.driver_code and b.driver_code != previous_b.driver_code),
                selected_pit=bool(a and a.pit),
                rival_pit=bool(b and b.pit),
                in_pit_window=number in pit_windows,
            )
        )
    return points


def summarize_finish(
    selected: Entry,
    rival: Entry,
    selected_laps: list[Lap],
    rival_laps: list[Lap],
) -> Finish:
    a = lap_totals(selected_laps).get(selected.completed_laps)
    b = lap_totals(rival_laps).get(rival.completed_laps)
    selected_reconciles = time_reconciles(selected, a)
    rival_reconciles = time_reconciles(rival, b)
    same_classified_distance = (
        selected.status == rival.status == "classified"
        and selected.completed_laps == rival.completed_laps
    )
    shared_clock = selected.clock_group is not None and selected.clock_group == rival.clock_group
    official_gap = (
        rival.official_time_ms - selected.official_time_ms
        if same_classified_distance and selected.official_time_ms is not None and rival.official_time_ms is not None
        else None
    )
    raw_gap = (
        b + rival.clock_offset_ms - a - selected.clock_offset_ms
        if same_classified_distance and shared_clock and selected_reconciles and rival_reconciles
        and a is not None and b is not None
        else None
    )
    return Finish(
        selected_lap_sum_ms=a,
        rival_lap_sum_ms=b,
        raw_gap_ms=raw_gap,
        official_gap_ms=official_gap,
        penalty_reversal=raw_gap is not None and official_gap is not None and raw_gap * official_gap < 0,
        selected_reconciles=selected_reconciles,
        rival_reconciles=rival_reconciles,
    )


def clean_pairs(points: list[GapPoint], stops: list[PitStop]) -> list[tuple[GapPoint, GapPoint]]:
    if any(stop.lap is None for stop in stops):
        return []
    return [
        (a, b) for a, b in pairwise(points)
        if a.gap_ms is not None and b.gap_ms is not None and not a.in_pit_window and not b.in_pit_window
    ]


def find_moments(points: list[GapPoint], stops: list[PitStop]) -> list[Moment]:
    def between(kind: str, a: GapPoint, b: GapPoint) -> Moment:
        assert a.gap_ms is not None and b.gap_ms is not None
        return Moment(kind, a.lap, b.lap, a.gap_ms, b.gap_ms, b.gap_ms - a.gap_ms)

    moments = []
    valid = [point for point in points if point.gap_ms is not None]
    if valid:
        lead = max(valid, key=lambda point: point.gap_ms)
        if lead.gap_ms > 0:
            moments.append(between("largest_lead", lead, lead))

    for in_pit_window, group in groupby(points, key=lambda point: point.in_pit_window):
        window = list(group)
        if not in_pit_window or len(window) < 2 or any(point.gap_ms is None for point in window):
            continue
        first, last = window[0], window[-1]
        peak = max(window, key=lambda point: abs(point.gap_ms - first.gap_ms))
        moment = between("pit_cycle", first, last)
        moment.peak_lap = peak.lap
        moment.peak_gap_ms = peak.gap_ms
        moments.append(moment)

    # A run ends on a missing lap, a pit window, a flat gap, or a change in direction.
    runs = []
    run = []
    last_direction = 0
    for a, b in clean_pairs(points, stops):
        delta = b.gap_ms - a.gap_ms
        direction = (delta > 0) - (delta < 0)
        if run and (run[-1].lap != a.lap or direction != last_direction):
            runs.append(run)
            run = []
        if direction:
            if not run:
                run.append(a)
            run.append(b)
        last_direction = direction
    if run:
        runs.append(run)

    gains = [between("gain", run[0], run[-1]) for run in runs if len(run) >= 3]
    for kind, direction in (("gain", 1), ("loss", -1)):
        candidates = [moment for moment in gains if direction * moment.delta_ms > 0]
        if candidates:
            largest = max(candidates, key=lambda moment: direction * moment.delta_ms)
            largest.kind = kind
            moments.append(largest)

    for a, b in clean_pairs(points, stops):
        if a.gap_ms * b.gap_ms < 0:
            moments.append(between("order_change", a, b))
    return sorted(moments, key=lambda moment: (moment.start_lap, moment.end_lap, moment.kind))


def score_fight(
    rival: Entry,
    points: list[GapPoint],
    finish: Finish,
    stops: list[PitStop],
) -> Fight | None:
    def is_close(point: GapPoint) -> bool:
        return point.gap_ms is not None and abs(point.gap_ms) <= CLOSE_LAP_MS and not point.in_pit_window

    valid = [point for point in points if point.gap_ms is not None]
    if not valid:
        return None
    unplaced_stop = any(stop.lap is None for stop in stops)
    close_runs = [] if unplaced_stop else [
        list(run) for close, run in groupby(points, key=is_close) if close
    ]
    close_laps = sum(map(len, close_runs))
    changes = [(a, b) for a, b in clean_pairs(points, stops) if a.gap_ms * b.gap_ms < 0]
    close_finish = finish.raw_gap_ms is not None and abs(finish.raw_gap_ms) <= CLOSE_FINISH_MS
    if not close_finish and not any(len(run) >= 3 for run in close_runs):
        return None

    endpoints = [point for run in close_runs for point in run]
    endpoints.extend(point for change in changes for point in change)
    if close_finish:
        endpoints.append(valid[-1])
    first = min(endpoints, key=lambda point: point.lap)
    last = max(endpoints, key=lambda point: point.lap)
    return Fight(
        number=rival.number,
        score=2 * close_laps + 3 * len(changes) + 5 * close_finish + 8 * finish.penalty_reversal,
        close_laps=close_laps,
        order_changes=len(changes),
        raw_finish_gap_ms=finish.raw_gap_ms,
        penalty_reversal=finish.penalty_reversal,
        start_lap=first.lap,
        end_lap=last.lap,
        start_gap_ms=first.gap_ms,
        end_gap_ms=last.gap_ms,
    )


def rank_rivals(fights: list[Fight]) -> list[Fight]:
    return sorted(
        fights,
        key=lambda fight: (
            -fight.score,
            abs(fight.raw_finish_gap_ms) if fight.raw_finish_gap_ms is not None else float("inf"),
            int(fight.number),
        ),
    )[:3]
