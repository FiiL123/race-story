from fastapi.testclient import TestClient

from race_story.api import create_app
from race_story.catalog import build_catalog
from race_story.importer import load_event


def test_api_serves_bundle_and_production_deep_links(tmp_path):
    build_catalog(tmp_path / "data", [load_event("nls-2026-08")])
    frontend = tmp_path / "frontend"
    client = TestClient(create_app(tmp_path / "data", frontend))
    assets = frontend / "assets"
    assets.mkdir(parents=True)
    (frontend / "index.html").write_text("<html>Race Story</html>", encoding="utf-8")
    (assets / "app.js").write_text("const ready = true", encoding="utf-8")

    assert client.get("/api/v1/races").json()[0]["featured_car"] == "23"
    race = client.get("/api/v1/races/nls-2026-08").json()
    assert len(race["entries"]) == 76
    assert race["race"]["track_layout"] == "nls"
    for entry in race["entries"]:
        recap = client.get("/api/v1/races/nls-2026-08/cars/" + entry["number"] + "/recap")
        assert recap.status_code == 200
        assert len(recap.json()["comparisons"]) == 75
    assert client.get("/api/v1/races/unknown").status_code == 404
    assert client.get("/api/v1/races/nls-2026-08/cars/99/recap").json() == {"detail": "Car not found for this race"}
    assert client.get("/api/unknown").json() == {"detail": "Not Found"}
    assert client.get("/races/nls-2026-08").text == "<html>Race Story</html>"
    assert client.get("/races/nls-2026-08/analysis").text == "<html>Race Story</html>"
    assert client.get("/races/nls-2026-08/cars/23?rival=123&from=19&to=23").text == "<html>Race Story</html>"
    assert client.get("/assets/app.js").status_code == 200

    field = client.get("/api/v1/races/nls-2026-08/analysis").json()
    assert field["gaps"]["SP9 Pro-Am"][0]["leader"] == "23"
    finish = field["gaps"]["SP9 Pro-Am"][-1]
    assert finish["lap"] == 27 and finish["leader"] == "48"
    assert finish["gaps_ms"]["123"] - finish["gaps_ms"]["23"] == 64_312
    assert {"14", "37"}.isdisjoint(finish["gaps_ms"])
    assert "37" not in field["gaps"]["SP9 Pro-Am"][0]["gaps_ms"]
    assert "900" in field["gaps"]["CUP2"][0]["gaps_ms"]
    assert "900" not in field["gaps"][""][0]["gaps_ms"]
    stint = field["cars"]["23"]["stints"][2]
    assert (stint["start_lap"], stint["end_lap"], stint["driver"], stint["stationary_ms"]) == (16, 19, "Antal Zsigo", 194_197)
    best = field["cars"]["23"]["best_lap"]
    assert best["lap"] > 1 and not (best["pit_in"] or best["pit_out"])

    response = client.get("/api/v1/races/nls-2026-08/sectors")
    assert response.status_code == 200
    sectors = response.json()
    assert sectors["splits"]["23"]["2"] == [66_424, 63_165, 116_240, 186_221, 49_325]
    assert sectors["theoretical_laps"]["23"]["time_ms"] == 476_876
    assert {
        "lap": 3, "sector": 5, "ahead": "23", "behind": "77", "before_ms": 290, "after_ms": 343,
    } in sectors["changes"]
    assert "37" not in sectors["theoretical_laps"]

    season = client.get("/api/v1/seasons/2026").json()
    assert len(season["rounds"]) == 10
    assert season["rounds"][0]["status"] == "cancelled"
    assert season["rounds"][3]["status"] == "abandoned"
    assert season["rounds"][7]["race"]["winner"]["number"] == "77"
    assert season["rounds"][7]["race"]["entry_count"] == 76
    assert len(season["rounds"][7]["entries"]) == 76
    assert next(entry for entry in season["rounds"][7]["entries"] if entry["number"] == "23")["drivers"][0] == "Antal Zsigo"
    assert season["rounds"][9]["race"] is None
    assert season["rounds"][9]["entries"] == []

    driver = client.get("/api/v1/drivers", params={"q": "MULL hArtl"}).json()
    assert driver == []
    driver = client.get("/api/v1/drivers", params={"q": "hartl jay"}).json()
    assert driver == [{"id": "jay-mo-hartling", "name": "Jay Mo Härtling", "race_count": 1}]
    profile = client.get("/api/v1/drivers/jay-mo-hartling").json()
    assert [(entry["race_id"], entry["number"]) for entry in profile["entries"]] == [("nls-2026-08", "80")]
    assert client.get("/api/v1/drivers/unknown").status_code == 404
    assert client.get("/drivers").text == "<html>Race Story</html>"
    assert client.get("/drivers/jay-mo-hartling").text == "<html>Race Story</html>"


def test_24h_sector_analysis_excludes_opening_and_pit_laps(tmp_path):
    event = load_event("n24-2026")
    build_catalog(tmp_path / "data", [event])
    client = TestClient(create_app(tmp_path / "data", tmp_path / "frontend"))
    response = client.get("/api/v1/races/n24-2026/sectors")
    assert response.status_code == 200
    data = response.json()
    assert data["splits"]["80"]["2"][1] == 43_709
    assert data["splits"]["54"]["2"][1] == 44_820
    assert {
        "lap": 2, "sector": 2, "ahead": "80", "behind": "54",
        "before_ms": 114, "after_ms": 997,
    } in data["changes"]
    exclusions = {
        number: {1} | {lap for row in laps if row.pit for lap in (row.number, row.number + 1)}
        for number, laps in event.laps.items()
    }
    theoretical = data["theoretical_laps"]
    assert set(theoretical) == {entry.number for entry in event.entries}
    assert theoretical["80"]["time_ms"] == 487_315
    assert theoretical["35"]["time_ms"] == 509_335
    assert data["splits"]["84"]["2"][0] == 39_962
    for number, lap in theoretical.items():
        eligible = {int(n): splits for n, splits in data["splits"][number].items() if int(n) not in exclusions[number]}
        assert len(lap["sectors"]) == 9
        assert lap["time_ms"] == sum(sector["time_ms"] for sector in lap["sectors"])
        for index, sector in enumerate(lap["sectors"]):
            assert eligible[sector["lap"]][index] == sector["time_ms"]
            assert sector["time_ms"] == min(splits[index] for splits in eligible.values())
    for change in data["changes"]:
        for number in (change["ahead"], change["behind"]):
            assert change["lap"] not in exclusions[number]
            assert str(change["lap"]) in data["splits"][number]
