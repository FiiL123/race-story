# Ring Replay

Browse the 2026 NLS season and the Nürburgring 24 Hours. Filter the race field by SP9, CUP2, CUP3, BMW M240i or SP10 and search by team or car number, or use the driver directory to see a driver's entries across races. Open a car recap to replay a duel, inspect pit stops and driver changes, or copy a link to a lap range.

## Run locally

Install Python 3.11 or newer, uv, and Node.js 22.12 or newer. Run these commands from the project directory. [uv installation](https://docs.astral.sh/uv/getting-started/installation/)

```sh
uv sync --locked
uv run --locked race-story build
npm --prefix frontend ci
npm --prefix frontend run build
uv run --locked uvicorn race_story.api:create_app --factory --host 127.0.0.1 --port 8765
```

Open the [homepage](http://localhost:8765/), the [2026 season](http://localhost:8765/?year=2026), the [2027 calendar](http://localhost:8765/?year=2027), or the [#23 versus #123 pit cycle](http://localhost:8765/races/nls-2026-08/cars/23?rival=123&from=19&to=23). FastAPI serves the site and API on the same port. The API documentation is at [localhost:8765/docs](http://localhost:8765/docs).

For live frontend edits, keep FastAPI running and run `npm --prefix frontend run dev` in a second terminal. Open the Vite URL it prints.

## Check the data and app

```sh
uv run --locked race-story validate
uv run --locked pytest
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

The browser tests use the built frontend and SQLite archive. To use an existing Chromium installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable path when you run the browser tests.

Pass `--event nls-2026-08` to build or validate a single round.

## Race database

The build produces `build/data/catalog.sqlite3`. It stores season calendars, race and timing sources, classifications, driver rosters, lap times, pit stops, and individual sector splits. The API computes gap charts, duels, and race analysis from the archive and caches recent results in memory.

SQLite FTS5 indexes driver names for case-insensitive, accent-insensitive word-prefix search. A driver profile groups source names that match after case, accent, and punctuation normalization. Verified spelling variants are in `backend/race_story/driver_aliases.json`. The database preserves the reported name on each roster.

For deployment, build with a Python installation that includes SQLite FTS5. Ship `build/data/catalog.sqlite3` and `frontend/dist` with the application code and give the app process read access. Rebuild the archive and restart the app when race data changes. Run a full build to load the expanded 2026 archive. The driver directory is at [localhost:8765/drivers](http://localhost:8765/drivers).

## Timing method

The checked-in tables under `data/nls-2026-*` contain the eight rounds with official results. The season calendar records NLS 1 as cancelled and NLS 4 as abandoned without a result. Each race manifest links to its official results and timing sources. The build reads these tables offline.

Each class filter shows the official class positions. The combined race field also shows the SP9 order. NLS typically lists SP9 Pro, Pro-Am, and Am separately. The NLS 5 qualifier publishes a single SP9 classification. Main fights rank rivals from the selected car’s official class. The comparison menu includes all archived entries in that race.

A positive chart gap means the selected car reached that lap count earlier. Ring Replay calculates gaps from the sum of published lap times and any verified clock offset. Elapsed gap charts compare cars on a shared timing clock. It ranks fights using close laps within 30 seconds, timing-line order changes outside pit windows, comparable finishes within 90 seconds, and verified penalty reversals.

Pit windows include pit entry and the following lap. The pit report gives stationary time separately where available. NLS 5 and the 24h have pit-entry markers from the lap report. A driver change appears on the first reported lap with the new driver code. When the report does not name a driver for a code, the archive retains the lap time with an unknown driver. Timing-line order changes describe the published samples.

The #23 BMW finished 64.312 seconds ahead of #123 on elapsed time. The 91-second penalty moved #23 to P6, 26.688 seconds behind #123 in P5. The official classification and lap totals remain separate fields for the retired #37.

[Official NLS8 timing bulletin](https://teilnehmer.vln.de/onb.php?d=357)

The Nürburgring 24 Hours bundle is under `data/n24-2026`. The amended final classification supplies positions for all five archived classes. Pro, Pro-Am, and Am ranks follow that order within each division. The lap report gives pit-in laps and drivers. Elapsed comparisons include the verified timing offset for cars whose first timed lap starts after the race clock.

The 24h sector table includes complete nine-sector records that match the lap duration in the lap report. The sector report numbers each lap of #35 and #84 one higher than the lap report. The table uses the lap report numbers for both cars. Theoretical best laps sum each car's fastest verified sectors outside lap 1 and pit windows.

The eight completed NLS rounds use the same split checks. NLS 5 uses the nine-sector 24h layout. The other rounds have five official splits on the 24.358 km layout. Their map boundaries are approximate. They use the NLS circuit outline and the checkpoints inferred by comparing split durations and speed readings with the nine-sector reports.

## License

Ring Replay's original software is available under the PolyForm Noncommercial License 1.0.0. For commercial use beyond its permissions, contact the project maintainer for a separate license. [License text](LICENSE)

Third-party code and fonts carry their own license terms. The race manifests identify the sources of official timing and results. The homepage photograph by Danosaur jr is available under CC BY-SA 4.0. [Homepage photograph](https://commons.wikimedia.org/wiki/File:Falken-Porsche-33-44_N24H_D%C3%B6ttingerH%C3%B6he.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
