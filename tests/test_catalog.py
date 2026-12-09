from contextlib import closing

from race_story.catalog import build_catalog, driver_profile, open_catalog, read_catalog, search_drivers
from race_story.importer import load_event


def test_catalog_groups_verified_aliases_across_races_and_keeps_source_names(tmp_path):
    events = [load_event(event_id) for event_id in ("nls-2026-03", "nls-2026-05", "n24-2026")]
    catalog = build_catalog(tmp_path, events)
    restored, seasons = read_catalog(catalog)
    assert restored == {event.race.id: event for event in events}
    assert [round_info["id"] for round_info in seasons[2027]["rounds"]] == [f"nls-2027-{n:02}" for n in range(1, 9)]
    assert seasons[2027]["events"][0]["end_date"] == "2027-05-30"
    assert search_drivers(catalog, "vervisch frederik", 30, 0) == [
        {"id": "frederic-vervisch", "name": "Frédéric Vervisch", "race_count": 3},
    ]
    profile = driver_profile(catalog, "frederic-vervisch")
    assert [(entry["race_id"], entry["number"]) for entry in profile["entries"]] == [
        ("n24-2026", "67"), ("nls-2026-05", "67"), ("nls-2026-03", "65"),
    ]
    with closing(open_catalog(catalog)) as connection:
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
        names = connection.execute(
            "SELECT reported_name FROM entry_drivers WHERE driver_id = ?",
            ("frederic-vervisch",),
        )
        assert {row[0] for row in names} == {"Frédéric Vervisch", "Frédérik Vervisch", "Frederic Vervisch"}
