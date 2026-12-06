import pytest

from race_story.importer import duration_ms, load_event, validate_event


def test_import_matches_classification():
    event = load_event("nls-2026-08")
    assert [entry.number for entry in event.entries] == ["48", "35", "22", "32", "123", "23", "14", "37"]
    car_37 = event.entries[-1]
    assert car_37.status == "dnf"
    assert car_37.drivers[:2] == ["Guido Dumarey", "Maxime Dumarey"]
    assert len(event.laps["37"]) == 4
    assert len(event.laps["14"]) == 25
    notes = validate_event(event)
    assert any("#123 lap 20 has no matched stop" in note for note in notes)
    assert any("#37 pit stop 1 has no matched lap" in note for note in notes)
    assert [note.split()[0] for note in notes if "official time differs" in note] == ["#37"]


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
