import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from race_story.recap import SCHEMA_VERSION


def create_app(
    data_dir: Path = Path("build/data"),
    frontend_dir: Path = Path("frontend/dist"),
    season_dir: Path = Path("data/seasons"),
) -> FastAPI:
    bundles = {}
    for path in sorted(data_dir.glob("*.json")):
        bundle = json.loads(path.read_text(encoding="utf-8"))
        if bundle["schema_version"] != SCHEMA_VERSION:
            raise ValueError(f"{path}: unsupported recap schema")
        bundles[bundle["race"]["id"]] = bundle
    if not bundles:
        raise RuntimeError(f"No race bundles in {data_dir}. Run race-story build first.")

    seasons = {
        int(path.stem): json.loads(path.read_text(encoding="utf-8"))
        for path in sorted(season_dir.glob("[0-9][0-9][0-9][0-9].json"))
    }
    summaries = {}
    season_entries = {}
    for race_id, bundle in bundles.items():
        race = bundle["race"]
        entries = bundle["entries"]
        winner = next((entry for entry in entries if entry.get("sp9_position") == 1), None)
        summaries[race_id] = {
            **{key: value for key, value in race.items() if key != "sources"},
            "entry_count": len(entries),
            "winner": winner,
        }
        season_entries[race_id] = [
            {key: entry[key] for key in ("number", "team", "drivers", "model", "category") if key in entry}
            for entry in entries
        ]

    app = FastAPI(title="Race Story")

    def get_bundle(race_id: str) -> dict:
        if race_id not in bundles:
            raise HTTPException(404, "Race not found")
        return bundles[race_id]

    @app.get("/api/v1/races")
    def list_races() -> list[dict]:
        return sorted(summaries.values(), key=lambda race: race["date"])

    @app.get("/api/v1/seasons/{year}")
    def get_season(year: int) -> dict:
        if year not in seasons:
            raise HTTPException(404, "Season not found")
        season = seasons[year]
        def with_timing(items: list[dict]) -> list[dict]:
            return [
                {
                    **round_info,
                    "race": summaries.get(round_info["id"]),
                    "entries": season_entries.get(round_info["id"], []),
                }
                for round_info in items
            ]

        return {
            **season,
            "rounds": with_timing(season["rounds"]),
            "events": with_timing(season.get("events", [])),
        }

    @app.get("/api/v1/races/{race_id}")
    def get_race(race_id: str) -> dict:
        bundle = get_bundle(race_id)
        return {"race": bundle["race"], "entries": bundle["entries"]}

    @app.get("/api/v1/races/{race_id}/analysis")
    def get_analysis(race_id: str) -> dict:
        analysis = get_bundle(race_id).get("analysis")
        if analysis is None:
            raise HTTPException(404, "Race analysis unavailable. Rebuild the race bundles.")
        return analysis

    @app.get("/api/v1/races/{race_id}/sectors")
    def get_sectors(race_id: str) -> dict:
        sectors = get_bundle(race_id).get("sectors")
        if sectors is None:
            raise HTTPException(404, "Sector timing unavailable.")
        return sectors

    @app.get("/api/v1/races/{race_id}/cars/{car_number}/recap")
    def get_recap(race_id: str, car_number: str) -> dict:
        recaps = get_bundle(race_id)["recaps"]
        if car_number not in recaps:
            raise HTTPException(404, "Car not found for this race")
        return recaps[car_number]

    app.mount("/assets", StaticFiles(directory=frontend_dir / "assets", check_dir=False), name="assets")

    def serve_frontend() -> FileResponse:
        index = frontend_dir / "index.html"
        if not index.is_file():
            raise HTTPException(503, "Build the frontend or open the Vite development server")
        return FileResponse(index)

    @app.get("/", include_in_schema=False)
    def home() -> FileResponse:
        return serve_frontend()

    @app.get("/races/{race_id}", include_in_schema=False)
    @app.get("/races/{race_id}/analysis", include_in_schema=False)
    @app.get("/races/{race_id}/cars/{car_number}", include_in_schema=False)
    def race_page(race_id: str, car_number: str | None = None) -> FileResponse:
        return serve_frontend()

    return app
