import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from race_story.recap import SCHEMA_VERSION


def create_app(
    data_dir: Path = Path("build/data"),
    frontend_dir: Path = Path("frontend/dist"),
) -> FastAPI:
    bundles = {}
    for path in sorted(data_dir.glob("*.json")):
        bundle = json.loads(path.read_text(encoding="utf-8"))
        if bundle["schema_version"] != SCHEMA_VERSION:
            raise ValueError(f"{path}: unsupported recap schema")
        bundles[bundle["race"]["id"]] = bundle
    if not bundles:
        raise RuntimeError(f"No race bundles in {data_dir}. Run race-story build first.")

    app = FastAPI(title="Race Story")

    def get_bundle(race_id: str) -> dict:
        if race_id not in bundles:
            raise HTTPException(404, "Race not found")
        return bundles[race_id]

    @app.get("/api/v1/races")
    def list_races() -> list[dict]:
        return [
            {key: value for key, value in bundle["race"].items() if key != "sources"}
            for bundle in bundles.values()
        ]

    @app.get("/api/v1/races/{race_id}")
    def get_race(race_id: str) -> dict:
        bundle = get_bundle(race_id)
        return {"race": bundle["race"], "entries": bundle["entries"]}

    @app.get("/api/v1/races/{race_id}/cars/{car_number}/recap")
    def get_recap(race_id: str, car_number: str) -> dict:
        recaps = get_bundle(race_id)["recaps"]
        if car_number not in recaps:
            raise HTTPException(404, "Car not found for this race")
        return recaps[car_number]

    assets = frontend_dir / "assets"
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    def serve_frontend() -> FileResponse:
        index = frontend_dir / "index.html"
        if not index.is_file():
            raise HTTPException(503, "Build the frontend or open the Vite development server")
        return FileResponse(index)

    @app.get("/", include_in_schema=False)
    def home() -> FileResponse:
        return serve_frontend()

    @app.get("/races/{race_id}/cars/{car_number}", include_in_schema=False)
    def recap_page(race_id: str, car_number: str) -> FileResponse:
        return serve_frontend()

    return app
