from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from race_story.catalog import CATALOG_NAME, driver_profile, read_catalog, search_drivers
from race_story.field import build_field_analysis
from race_story.models import Event
from race_story.recap import build_recap
from race_story.sectors import build_sector_analysis


def create_app(
    data_dir: Path = Path("build/data"),
    frontend_dir: Path = Path("frontend/dist"),
) -> FastAPI:
    catalog = data_dir / CATALOG_NAME
    events, seasons = read_catalog(catalog)
    summaries = {}
    season_entries = {}
    race_details = {}
    for race_id, event in events.items():
        race = event.race.model_dump(mode="json")
        entries = [entry.model_dump(mode="json") for entry in event.entries]
        race_details[race_id] = {"race": race, "entries": entries}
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

    app = FastAPI(title="Ring Replay")

    def get_event(race_id: str) -> Event:
        if race_id not in events:
            raise HTTPException(404, "Race not found")
        return events[race_id]

    @app.get("/api/v1/races")
    def list_races() -> list[dict]:
        return sorted(summaries.values(), key=lambda race: race["date"])

    @app.get("/api/v1/drivers")
    def list_drivers(
        q: str = Query(default="", max_length=120),
        limit: int = Query(default=30, ge=1, le=100),
        offset: int = Query(default=0, ge=0),
    ) -> list[dict]:
        return search_drivers(catalog, q, limit, offset)

    @app.get("/api/v1/drivers/{driver_id}")
    def get_driver(driver_id: str) -> dict:
        profile = driver_profile(catalog, driver_id)
        if profile is None:
            raise HTTPException(404, "Driver not found")
        return profile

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
        get_event(race_id)
        return race_details[race_id]

    @app.get("/api/v1/races/{race_id}/analysis")
    @lru_cache(maxsize=4)
    def get_analysis(race_id: str) -> dict:
        return build_field_analysis(get_event(race_id))

    @app.get("/api/v1/races/{race_id}/sectors")
    @lru_cache(maxsize=4)
    def get_sectors(race_id: str) -> dict:
        event = get_event(race_id)
        if not event.sectors:
            raise HTTPException(404, "Sector timing unavailable.")
        return build_sector_analysis(event)

    @app.get("/api/v1/races/{race_id}/cars/{car_number}/recap")
    @lru_cache(maxsize=16)
    def get_recap(race_id: str, car_number: str) -> dict:
        event = get_event(race_id)
        car = next((entry for entry in event.entries if entry.number == car_number), None)
        if car is None:
            raise HTTPException(404, "Car not found for this race")
        return build_recap(event, car)

    app.mount("/assets", StaticFiles(directory=frontend_dir / "assets", check_dir=False), name="assets")

    def serve_frontend() -> FileResponse:
        index = frontend_dir / "index.html"
        if not index.is_file():
            raise HTTPException(503, "Build the frontend or open the Vite development server")
        return FileResponse(index)

    @app.get("/", include_in_schema=False)
    @app.get("/drivers", include_in_schema=False)
    def home() -> FileResponse:
        return serve_frontend()

    @app.get("/drivers/{driver_id}", include_in_schema=False)
    def driver_page(driver_id: str) -> FileResponse:
        return serve_frontend()

    @app.get("/races/{race_id}", include_in_schema=False)
    @app.get("/races/{race_id}/analysis", include_in_schema=False)
    @app.get("/races/{race_id}/cars/{car_number}", include_in_schema=False)
    def race_page(race_id: str, car_number: str | None = None) -> FileResponse:
        return serve_frontend()

    return app
