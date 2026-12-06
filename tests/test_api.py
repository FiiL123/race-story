from fastapi.testclient import TestClient

from race_story.api import create_app
from race_story.importer import load_event
from race_story.recap import write_event_bundle


def test_api_serves_bundle_and_production_deep_links(tmp_path):
    write_event_bundle(load_event("nls-2026-08"), tmp_path / "data")
    frontend = tmp_path / "frontend"
    assets = frontend / "assets"
    assets.mkdir(parents=True)
    (frontend / "index.html").write_text("<html>Race Story</html>", encoding="utf-8")
    (assets / "app.js").write_text("const ready = true", encoding="utf-8")

    client = TestClient(create_app(tmp_path / "data", frontend))
    assert client.get("/api/v1/races").json()[0]["featured_car"] == "23"
    race = client.get("/api/v1/races/nls-2026-08").json()
    assert len(race["entries"]) == 8
    for entry in race["entries"]:
        recap = client.get("/api/v1/races/nls-2026-08/cars/" + entry["number"] + "/recap")
        assert recap.status_code == 200
        assert len(recap.json()["comparisons"]) == 7
    assert client.get("/api/v1/races/unknown").status_code == 404
    assert client.get("/api/v1/races/nls-2026-08/cars/99/recap").json() == {"detail": "Car not found for this race"}
    assert client.get("/api/unknown").json() == {"detail": "Not Found"}
    assert client.get("/races/nls-2026-08/cars/23?rival=123&from=19&to=23").text == "<html>Race Story</html>"
    assert client.get("/assets/app.js").status_code == 200
