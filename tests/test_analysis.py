from dataclasses import replace

from race_story.analysis import Fight, GapPoint, build_gap_series, find_moments, rank_rivals, summarize_finish
from race_story.importer import load_event, validate_event
from race_story.catalog import build_catalog
from race_story.recap import build_recap


def test_featured_comparison_reproduces_official_reports():
    event = load_event("nls-2026-08")
    recap = build_recap(event, next(entry for entry in event.entries if entry.number == "23"))
    comparison = recap["comparisons"]["123"]
    gaps = {point["lap"]: point["gap_ms"] for point in comparison["points"]}
    assert {lap: gaps[lap] for lap in [13, 19, 20, 23, 27]} == {
        13: 199_912, 19: 20_655, 20: -189_063, 23: 41_378, 27: 64_312,
    }
    assert recap["car"]["position"] == 6
    assert recap["car"]["penalty_ms"] == 91_000
    assert comparison["finish"]["raw_gap_ms"] == 64_312
    assert comparison["finish"]["official_gap_ms"] == -26_688
    assert comparison["finish"]["penalty_reversal"]
    pit = next(moment for moment in comparison["moments"] if moment["start_lap"] == 19)
    assert (pit["kind"], pit["end_lap"], pit["peak_lap"]) == ("pit_cycle", 23, 20)
    assert not any(moment["kind"] == "order_change" for moment in comparison["moments"])
    assert comparison["points"][19]["selected_change"]
    assert comparison["points"][19]["rival_pit"]
    assert not any(stop["lap"] == 20 for stop in comparison["pit_stops"])
    assert next(fight for fight in recap["fights"] if fight["number"] == "123")["penalty_reversal"]


def test_different_distance_and_unreconciled_comparisons():
    event = load_event("nls-2026-08")
    car_23 = next(entry for entry in event.entries if entry.number == "23")
    comparisons = build_recap(event, car_23)["comparisons"]
    for number, laps in [("14", 25), ("37", 4)]:
        assert len(comparisons[number]["points"]) == laps
        assert comparisons[number]["finish"]["raw_gap_ms"] is None
        assert comparisons[number]["finish"]["official_gap_ms"] is None
    assert comparisons["32"]["finish"]["official_gap_ms"] == -57_609
    assert comparisons["32"]["finish"]["raw_gap_ms"] == 33_391
    assert comparisons["32"]["finish"]["penalty_reversal"]
    assert not build_recap(event, next(entry for entry in event.entries if entry.number == "37"))["fights"]

    car_32 = next(entry for entry in event.entries if entry.number == "32")
    inconsistent = car_32.model_copy(update={"official_time_ms": car_32.official_time_ms + 500})
    finish = summarize_finish(car_23, inconsistent, event.laps["23"], event.laps["32"])
    assert finish.official_gap_ms == -57_109
    assert finish.raw_gap_ms is None
    assert not finish.penalty_reversal


def test_missing_laps_and_unknown_start_groups_leave_gaps_unavailable():
    event = load_event("nls-2026-08")
    car_23 = next(entry for entry in event.entries if entry.number == "23")
    car_123 = next(entry for entry in event.entries if entry.number == "123")
    event.laps["123"].pop(9)
    assert any("missing laps [10]" in note for note in validate_event(event))
    points = build_gap_series(car_23, car_123, event.laps["23"], event.laps["123"])
    assert points[8].gap_ms is not None
    assert all(point.gap_ms is None for point in points[9:])
    points = build_gap_series(
        car_23, car_123.model_copy(update={"clock_group": None}), event.laps["23"], event.laps["123"]
    )
    assert all(point.gap_ms is None for point in points)


def test_24_hour_elapsed_clock_accounts_for_late_first_timed_lap():
    event = load_event("n24-2026")
    cars = {entry.number: entry for entry in event.entries}
    assert sum(map(len, event.laps.values())) == 10379
    assert cars["84"].status == "dsq"
    assert cars["84"].clock_offset_ms == 118_795
    assert cars["67"].penalty_ms == 87_000
    abt = build_recap(event, cars["84"])
    assert abt["time_reconciles"]
    comparison = abt["comparisons"]["80"]
    assert comparison["points"][0]["gap_ms"] == -134_410
    assert comparison["points"][-1]["gap_ms"] == -46_311
    assert comparison["finish"]["official_gap_ms"] is None


def test_ranking_ties_and_reproducible_database(tmp_path):
    base = Fight("23", 10, 4, 1, 1500, False, 1, 3, 2500, 1500)
    rivals = [replace(base, number="35", raw_finish_gap_ms=None), replace(base, number="22"), base,
              replace(base, number="123", raw_finish_gap_ms=-1000)]
    assert [fight.number for fight in rank_rivals(rivals)] == ["123", "22", "23"]

    event = load_event("nls-2026-08")
    first = build_catalog(tmp_path, [event]).read_bytes()
    assert first == build_catalog(tmp_path, [event]).read_bytes()


def test_moments_pick_biggest_continuous_loss_and_gain():
    points = [
        GapPoint(lap, gap, None, None, None, None, False, False, False, False, False)
        for lap, gap in enumerate([20_000, 15_000, 9_000, 13_000, 27_000], start=1)
    ]
    moments = {moment.kind: moment for moment in find_moments(points, [])}
    assert (moments["loss"].start_lap, moments["loss"].end_lap, moments["loss"].delta_ms) == (1, 3, -11_000)
    assert (moments["gain"].start_lap, moments["gain"].end_lap, moments["gain"].delta_ms) == (3, 5, 18_000)
