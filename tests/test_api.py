from fastapi.testclient import TestClient

from race_story.api import create_app
from race_story.importer import load_event
from race_story.recap import write_event_bundle


def test_api_serves_bundle_and_production_deep_links(tmp_path):
    write_event_bundle(load_event("nls-2026-08"), tmp_path / "data")
    frontend = tmp_path / "frontend"
    client = TestClient(create_app(tmp_path / "data", frontend))
    assets = frontend / "assets"
    assets.mkdir(parents=True)
    (frontend / "index.html").write_text("<html>Race Story</html>", encoding="utf-8")
    (assets / "app.js").write_text("const ready = true", encoding="utf-8")

    assert client.get("/api/v1/races").json()[0]["featured_car"] == "23"
    race = client.get("/api/v1/races/nls-2026-08").json()
    assert len(race["entries"]) == 22
    for entry in race["entries"]:
        recap = client.get("/api/v1/races/nls-2026-08/cars/" + entry["number"] + "/recap")
        assert recap.status_code == 200
        assert len(recap.json()["comparisons"]) == 21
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
    stint = field["cars"]["23"]["stints"][2]
    assert (stint["start_lap"], stint["end_lap"], stint["driver"], stint["stationary_ms"]) == (16, 19, "Antal Zsigo", 194_197)
    best = field["cars"]["23"]["best_lap"]
    assert best["lap"] > 1 and not (best["pit_in"] or best["pit_out"])

    season = client.get("/api/v1/seasons/2026").json()
    assert len(season["rounds"]) == 10
    assert season["rounds"][0]["status"] == "cancelled"
    assert season["rounds"][3]["status"] == "abandoned"
    assert season["rounds"][7]["race"]["winner"]["number"] == "77"
    assert season["rounds"][7]["race"]["entry_count"] == 22
    assert len(season["rounds"][7]["entries"]) == 22
    assert next(entry for entry in season["rounds"][7]["entries"] if entry["number"] == "23")["drivers"][0] == "Antal Zsigo"
    assert season["rounds"][9]["race"] is None
    assert season["rounds"][9]["entries"] == []
