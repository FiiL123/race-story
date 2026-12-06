# Race Story

Explore NLS 8 from the perspective of any of the eight SP9 Pro-Am cars. Search by team, car number, or driver. Select a fight or a key moment to focus the gap chart, then copy the link to that view.

## Run locally

Install Python 3.11 or newer, uv, and Node.js 22.12 or newer. Run these commands from the project directory. [uv installation](https://docs.astral.sh/uv/getting-started/installation/)

```sh
uv sync --locked
uv run --locked race-story build --event nls-2026-08 --out build/data
npm --prefix frontend ci
npm --prefix frontend run build
uv run --locked uvicorn race_story.api:create_app --factory --host 127.0.0.1 --port 8765
```

Open [the featured recap](http://localhost:8765/) or [the #23 versus #123 pit cycle](http://localhost:8765/races/nls-2026-08/cars/23?rival=123&from=19&to=23). FastAPI serves the site and API on the same port. The API documentation is at [localhost:8765/docs](http://localhost:8765/docs).

For live frontend edits, keep FastAPI running and run `npm --prefix frontend run dev` in a second terminal. Open the Vite URL it prints.

## Check the data and app

```sh
uv run --locked race-story validate --event nls-2026-08
uv run --locked pytest
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

The browser tests use the built frontend and event bundle. To use an existing Chromium installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable path when you run the browser tests.

## Timing method

The checked-in tables under `data/nls-2026-08` come from the official NLS classification, corrected lap timing, pit stop report, penalty report, and start grid. The manifest links to each report. The build reads these tables offline.

A positive chart gap means the selected car reached that lap count earlier. Race Story calculates gaps from the sum of published lap times. It ranks fights using close laps within 30 seconds, timing-line order changes outside pit windows, comparable finishes within 90 seconds, and verified penalty reversals.

Pit windows include pit entry and the following lap. The pit report gives stationary time separately. An unmatched pit marker has no stationary duration. A driver change appears on the first reported lap with the new driver code. Timing-line order changes describe the published samples.

The #23 BMW finished 64.312 seconds ahead of #123 on elapsed time. The 91-second penalty moved #23 to P6, 26.688 seconds behind #123 in P5. The official classification and lap totals remain separate fields for the retired #37.

[Official NLS8 timing bulletin](https://teilnehmer.vln.de/onb.php?d=357)
