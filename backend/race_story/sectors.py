from collections import defaultdict
from itertools import accumulate, combinations, pairwise

from race_story.analysis import lap_totals
from race_story.models import Event


def build_sector_analysis(event: Event) -> dict:
    splits = {}
    theoretical_laps = {}
    checkpoint_groups = defaultdict(dict)
    for entry in event.entries:
        laps = event.laps.get(entry.number, [])
        reported = {lap.number for lap in laps}
        samples = [sample for sample in event.sectors.get(entry.number, []) if sample.lap in reported]
        if not samples:
            continue
        splits[entry.number] = {sample.lap: sample.splits_ms for sample in samples}
        pit_window = {number for lap in laps if lap.pit for number in (lap.number, lap.number + 1)}
        eligible = [sample for sample in samples if sample.lap > 1 and sample.lap not in pit_window]
        if eligible:
            best_sectors = []
            for index in range(len(eligible[0].splits_ms)):
                fastest = min(eligible, key=lambda sample: sample.splits_ms[index])
                best_sectors.append({"lap": fastest.lap, "time_ms": fastest.splits_ms[index]})
            theoretical_laps[entry.number] = {
                "time_ms": sum(sector["time_ms"] for sector in best_sectors),
                "sectors": best_sectors,
            }

        if entry.clock_group is None:
            continue
        totals = lap_totals(laps, entry.clock_offset_ms)
        for sample in eligible:
            if sample.lap - 1 not in totals:
                continue
            start = totals[sample.lap - 1]
            checkpoint_groups[sample.lap, entry.clock_group][entry.number] = list(
                accumulate(sample.splits_ms, initial=start)
            )

    changes = []
    for (lap, _), checkpoints in sorted(checkpoint_groups.items()):
        for first, second in combinations(checkpoints, 2):
            gaps = (a - b for a, b in zip(checkpoints[first], checkpoints[second]))
            for sector, (before, after) in enumerate(pairwise(gaps), start=1):
                if before * after < 0:
                    ahead, behind = (first, second) if after < 0 else (second, first)
                    changes.append({
                        "lap": lap,
                        "sector": sector,
                        "ahead": ahead,
                        "behind": behind,
                        "before_ms": abs(before),
                        "after_ms": abs(after),
                    })
    return {"splits": splits, "changes": changes, "theoretical_laps": theoretical_laps}
