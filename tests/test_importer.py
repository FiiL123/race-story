import pytest

from race_story.importer import duration_ms, load_event, validate_event


def test_import_matches_classification():
    event = load_event("nls-2026-08")
    pro_am = [entry for entry in event.entries if entry.category == "SP9 Pro-Am"]
    assert [entry.number for entry in pro_am] == ["48", "35", "22", "32", "123", "23", "14", "37"]
    car_37 = pro_am[-1]
    assert car_37.status == "dnf"
    assert car_37.drivers[:2] == ["Guido Dumarey", "Maxime Dumarey"]
    assert len(event.laps["37"]) == 4
    assert len(event.laps["14"]) == 25
    notes = validate_event(event)
    assert any("#123 lap 20 has no matched stop" in note for note in notes)
    assert any("#37 pit stop 1 has no matched lap" in note for note in notes)
    assert [note.split()[0] for note in notes if "official time differs" in note] == ["#37"]


@pytest.mark.parametrize(("race_id", "sp9_entries", "winner", "class_starters"), [
    ("nls-2026-02", 26, "99", (17, 12, 10, 9)),
    ("nls-2026-03", 15, "77", (22, 14, 10, 10)),
    ("nls-2026-05", 32, "16", (9, 7, 9, 11)),
    ("nls-2026-06", 17, "17", (17, 12, 10, 6)),
    ("nls-2026-07", 20, "80", (21, 12, 13, 9)),
    ("nls-2026-08", 22, "77", (22, 12, 10, 9)),
    ("nls-2026-09", 18, "44", (21, 10, 8, 10)),
    ("nls-2026-10", 19, "17", (18, 11, 10, 10)),
    ("n24-2026", 41, "80", (17, 11, 11, 13)),
])
def test_season_import_reconciles_every_classified_entry(race_id, sp9_entries, winner, class_starters):
    event = load_event(race_id)
    validate_event(event)
    expected_sectors = 9 if race_id in {"nls-2026-05", "n24-2026"} else 5
    assert event.race.sector_count == expected_sectors
    assert len(event.sectors[winner][0].splits_ms) == expected_sectors
    assert sum(entry.category.startswith("SP9") for entry in event.entries) == sp9_entries
    for category, count in zip(("CUP3", "CUP2", "BMW M240i", "SP10"), class_starters, strict=True):
        starters = [entry for entry in event.entries if entry.category == category and entry.status != "dns"]
        assert len(starters) == count
        class_winner = next(entry for entry in starters if entry.position == 1)
        assert len(event.sectors[class_winner.number][0].splits_ms) == expected_sectors
    assert next(entry.number for entry in event.entries if entry.sp9_position == 1) == winner
    for entry in event.entries:
        if entry.status != "classified":
            continue
        laps = event.laps[entry.number]
        assert len(laps) == entry.completed_laps
        assert sum(lap.duration_ms for lap in laps) + entry.clock_offset_ms + entry.penalty_ms == entry.official_time_ms


def test_invalid_stop_link_rejected():
    event = load_event("nls-2026-08")
    event.pit_stops["123"][0].lap = 6
    with pytest.raises(ValueError, match="invalid lap link"):
        validate_event(event)


def test_duration_uses_integer_milliseconds():
    assert duration_ms("4:09:13.592") == 14_953_592
    assert duration_ms("1:31.000") == 91_000
    with pytest.raises(ValueError, match="Invalid report duration"):
        duration_ms("8:60.000")
