# Race recap implementation plan

**Status** Draft for review  
**Basis** The race recap brief in the conversation. The workspace starts empty.  
**First release** NLS8, September 12, 2026. All eight SP9 Pro-Am entries. Open with Gamota Racing #23 and Mühlner Motorsport #123.

## Product and stack

Build a public page that tells the race from a selected car's perspective. Show its main fights, largest gains and losses, and official class result.

Use Python, FastAPI, and Pydantic for the import, analysis, and read-only API. Use `uv` for Python dependencies and `pytest` for tests. Publish versioned JSON from an offline import. FastAPI serves the JSON and the frontend from one origin. This release needs one deployable application and no database or background jobs.

Use React, TypeScript, Vite, and Apache ECharts with responsive CSS. Give the page the look of a race review with a dark background, high-contrast timing data, and compact labels. Keep the result and main fights visible before the chart. Use a single column on phones and room for the chart and moment list side by side on desktop.

[FastAPI static files](https://fastapi.tiangolo.com/tutorial/static-files/) · [Vite React and TypeScript setup](https://vite.dev/guide/) · [Apache ECharts options](https://echarts.apache.org/en/option.html)

## Requirements and acceptance criteria

| ID | Requirement | Acceptance criterion |
| --- | --- | --- |
| FR-1 | Publish all NLS8 SP9 Pro-Am entries from official sources. | AC-1. The race has eight selectable entries, including the retired #37 and the 25-lap #14. |
| FR-2 | Find a car by race, team, car number, or driver. | AC-2. Search `23`, `Gamota`, `Zsigo`, and `Muhlner`. Open a separate recap for each car. |
| FR-3 | Show the main fights and the largest gains and losses. | AC-3. Show up to three ranked rivals, explain their rank, and show signed gap changes with supporting laps. |
| FR-4 | Show pit activity, driver changes, and the effect of penalties. | AC-4. Reproduce the #23 versus #123 lap gaps, display P6 versus P5, and reconcile the 91-second penalty. |
| FR-5 | Let readers explore and share the recap. | AC-5. A copied fight link restores the car, rival, and lap range. The page works with a keyboard and on a phone. |
| FR-6 | Make the release reproducible and publicly reachable. | AC-6. A clean checkout builds the dataset and application. A direct HTTPS link loads the recap and its source links. |

## 1. Capture and validate the event data

### Source checks

| Source | Fields to use |
| --- | --- |
| [Official class classification, pages 21–22](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Klassenergebnis_offiziell.pdf#page=21) | Confirm entry, driver roster, class rank, status, completed laps, official time, and added penalty time. |
| [Corrected lap report](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Lap_by_Lap_NEU.pdf) | Capture lap duration, driver code, and pit marker. Use the corrected report for the lap series. |
| [Pit stop report](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Boxenstopps.pdf) | Capture stop sequence, reported clock time, and stationary duration. |
| [Penalty report](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Strafliste.pdf) | Confirm the reason for listed time penalties. Use the classification for the applied time. |
| [NLS8 bulletin board](https://teilnehmer.vln.de/onb.php?d=357) | Resolve report revisions and try the listed lap and result CSVs. The CSV contents remain unverified. |

Use reviewed tables for this one race. Obtain the values from the reports if the CSVs remain inaccessible. Record each source URL, revision, and page reference.

| New path and symbol | Change | Covers |
| --- | --- | --- |
| `pyproject.toml`, `uv.lock`, `.gitignore` | Package `backend/race_story`. Define Python dependencies, the `race-story` command, and the test environment. Ignore local environments and build output. | FR-1, FR-6 |
| `data/nls-2026-08/manifest.json`, `entries.csv`, `laps.csv`, `pit_stops.csv` | Capture the eight entries, comparable lap data, pit records, and source references. Store only fields that the recap uses. | FR-1, FR-4 |
| `backend/race_story/models.py` — `Event`, `Entry`, `Lap`, `PitStop`, `SourceRef` | Define normalized records. Use integer milliseconds, stable car numbers, per-car driver IDs, and explicit status values. | FR-1, FR-4 |
| `backend/race_story/importer.py` — `load_event()`, `validate_event()` | Parse the tables and check car and lap uniqueness, lap sequence, driver references, and classification consistency. | FR-1, FR-4 |
| `backend/race_story/cli.py` — `main()` | Add `race-story validate --event nls-2026-08`. Print the source reference for each error or unresolved discrepancy. | FR-1, FR-6 |

Resolve driver codes by car. The two Dumarey entries in #37's driver roster need distinct IDs. Decode `pit` tokens by lap sequence. Verify the sequence against adjacent numbered laps. Keep lap markers and documented stops as separate records. Link them only where the evidence supports a match. The #123 lap report has four pit markers, while the pit stop report has three stops. Show unmatched markers with the duration unavailable. List unmatched stops by their reported clock time. Keep both elapsed times if the lap report and the classification disagree for a retired car.

[Corrected lap report](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Lap_by_Lap_NEU.pdf) · [Pit stop report](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Boxenstopps.pdf)

**Checkpoint** Run `uv run race-story validate --event nls-2026-08`. Review the eight entries and the source references before analysis.

## 2. Generate each car's race story

| New path and symbol | Change | Covers |
| --- | --- | --- |
| `backend/race_story/analysis.py` — `build_gap_series()` | Compare cumulative elapsed time at each shared lap. Record gaps, driver changes, pit markers, and unavailable comparisons. | FR-3, FR-4 |
| `backend/race_story/analysis.py` — `rank_rivals()`, `find_moments()` | Rank same-class rivals. Find sustained gains and losses, pit-cycle swings, and timing-line order changes. | FR-3, FR-4 |
| `backend/race_story/analysis.py` — `summarize_finish()` | Keep official rank and elapsed finish times. Verify each elapsed time plus added penalty against the official time before attributing a reversal. | FR-4 |
| `backend/race_story/recap.py` — `build_recap()`, `write_event_bundle()` | Generate one recap per entry with ranked fights, comparison data, result, and source references. Write the event bundle after validation. | FR-1, FR-3, FR-4, FR-5, FR-6 |
| `backend/race_story/cli.py` — `main()` | Add `race-story build --event nls-2026-08 --out build/data`. Produce the same output for the same source revision. | FR-6 |
| `tests/test_importer.py`, `tests/test_analysis.py` | Verify import, timing calculations, ranking, pit attribution, and finish outcomes. | AC-1, AC-3, AC-4, AC-6 |

### Timing and fight rules

- Compute `gap_ms = rival_elapsed_ms - selected_elapsed_ms`. A positive value means the selected car reached that lap count earlier. A positive change means the selected car gained time.
- Sum laps on a verified common clock. Apply a start offset only where a source supports it. Leave the gap unavailable where the clock or lap sequence is uncertain.
- Compare the same completed lap number. End the comparison at the last shared valid lap. Leave missing points blank. Do not compare finish gaps for cars with different lap counts.
- Qualify a rival after three consecutive comparable laps within 30 seconds outside pit windows, or a same-lap finish within 90 seconds.
- Start the ranking with two points per close lap and three per timing-line order change outside pit windows. Add five for a close finish and eight for a verified penalty-driven reversal.
- Break ties by closest comparable finish, then car number. Return up to three ranked fights. Show the close-lap count, order changes, finish gap, and penalty reversal that explain the rank.
- Show a fight's observed lap range, opening and closing gap, and outcome. Use the last shared valid lap for an interim outcome. Label the official finish separately.
- Mark pit-in and the following lap for either car. Join adjacent pit windows into one pit cycle. Show the largest measured swing and the gap after the cycle.
- Mark a driver change on the first reported lap with the new driver code. Use the lap number as the evidence for the change.
- Compare adjacent valid laps outside pit windows. Group two or more consecutive changes in the same direction. Show the largest gain and loss with their lap ranges.
- Label a sign change between timing samples as a timing-line order change. Use the label to avoid inferring a physical pass from the samples.
- Display stationary duration as the report records it. Use cumulative lap time for the gap. If a race incident has no documented cause, show the measured change alone.

### Reference values for #23 versus #123

| Check | Expected value |
| --- | --- |
| Lap 13 gap | #23 ahead by 199.912 seconds |
| Pit-cycle gap at laps 19, 20, and 23 | #23 ahead by 20.655 seconds, behind by 189.063 seconds, then ahead by 41.378 seconds |
| Lap 27 raw finish gap | #23 ahead by 64.312 seconds |
| Official finish | #23 has 91.000 seconds added. It finishes P6, 26.688 seconds behind #123 in P5. |

These values use the corrected lap report and official classification. The first public view opens this featured matchup. The same analysis generates the ranked fights for every car.

[Corrected lap report](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Lap_by_Lap_NEU.pdf) · [Official class classification](https://teilnehmer.vln.de/download.php?file=onb%2F2026-09-12%2FNLS8_Rennen_Klassenergebnis_offiziell.pdf#page=21)

**Checkpoint** Run `uv run race-story build --event nls-2026-08 --out build/data`. Check the reference values and inspect the stories for #14 and #37.

## 3. Serve the data and build the frontend

| New path and symbol | Change | Covers |
| --- | --- | --- |
| `backend/race_story/api.py` — `create_app()`, `list_races()`, `get_race()`, `get_recap()` | Read the data from `build/data` and the frontend from `frontend/dist`. Serve the frontend at `/` and the recap routes. Mount its files under `/assets`. | FR-1, FR-2, FR-3, FR-4, FR-5, FR-6 |
| `frontend/package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Set up React, TypeScript, ECharts, and the local proxy for `/api`. Run the TypeScript check before `vite build`. Add the browser test script. | FR-2, FR-5, FR-6 |
| `frontend/src/main.tsx`, `App.tsx`, `api.ts` — `App`, `loadRace()`, `loadRecap()` | Load the event and recap. Restore state from the URL. Show clear empty, error, and unavailable-data states. | FR-2, FR-5 |
| `frontend/src/CarPicker.tsx` — `CarPicker`, `filterEntries()` | Add the race and car selectors. Filter by team, number, and driver with accent-insensitive search. | FR-2 |
| `frontend/src/RecapPage.tsx` — `RecapPage`, `FinishSummary`, `FightCards`, `MomentList` | Show the official result and any verified reversal. Connect the fight and moment controls to the chart and source links. | FR-3, FR-4, FR-5 |
| `frontend/src/GapChart.tsx`, `styles.css` — `GapChart` | Draw the signed gap against lap number. Add a zero line, pit bands, driver changes, zoom, and a lap table. | FR-3, FR-4, FR-5 |
| `tests/test_api.py`, `frontend/playwright.config.ts`, `frontend/e2e/recap.spec.ts` | Check API responses, search, shared links, keyboard controls, and a mobile viewport. | AC-1, AC-2, AC-4, AC-5, AC-6 |

| Contract | Response or behavior |
| --- | --- |
| `GET /api/v1/races` | Race list with date, class, source revision, and featured car and rival. |
| `GET /api/v1/races/{race_id}` | Entry list with team, car number, model, drivers, status, and class position. |
| `GET /api/v1/races/{race_id}/cars/{car_number}/recap` | Result, ranked fights, moments, comparison series, and source links. Include available same-class rivals for direct comparisons. |
| `/races/nls-2026-08/cars/23?rival=123&from=19&to=23` | Open #23 versus #123 with laps 19–23 selected. Restore the view after refresh or direct navigation. |

Return JSON `404` responses for unknown API races and cars. Use text labels and chart symbols in addition to color. Let readers select fights and moments without using the chart. Keep chart values and source links available in the lap table and moment list. Add a copy-link button to the active fight view.

**Checkpoint** Run `npm --prefix frontend ci` and `npm --prefix frontend run build`. Start FastAPI with `uv run uvicorn race_story.api:create_app --factory`. Open the example deep link.

## 4. Verify and release

| New path and symbol | Change | Covers |
| --- | --- | --- |
| `Dockerfile`, `.dockerignore` | Build the frontend and event bundle in stages. Copy only runtime files and derived data into the final image. | FR-6 |
| `README.md` | Record data preparation, local commands, the timing method, source attribution, and the release process. | FR-4, FR-6 |

Review the timing provider's usage terms before public release. Keep source reports outside the public bundle and link to their original URLs. Use one HTTPS host for the frontend and API. Keep the previous image tag available for rollback.

| FR / AC | Steps | Verification |
| --- | --- | --- |
| FR-1 / AC-1 | 1–3 | Run the import validation. Check for #14, #22, #23, #32, #35, #37, #48, and #123. Check the #37 DNF and the #14 lap deficit. |
| FR-2 / AC-2 | 3 | Run the browser search cases. Select two distinct cars in sequence and verify that the recap and URL change. |
| FR-3 / AC-3 | 2–3 | Test stable ordering, ties, empty fights, the gap sign, and the largest gains and losses. Check that clicking a fight selects its lap range. |
| FR-4 / AC-4 | 1–4 | Check the reference values, unmatched pit markers, driver changes, DNF, and missing laps. Verify that pit windows never yield a clean timing-line order change. |
| FR-5 / AC-5 | 2–3 | Copy a fight link and open it in a fresh browser session. Repeat with a keyboard and a 390-pixel viewport. Check chart values in the lap table. |
| FR-6 / AC-6 | 1–4 | Build from a clean checkout. Compare two event bundles for equality. Smoke-test the public HTTPS deep link and original source links. |

1. Run `uv sync --locked`.
2. Run `uv run race-story validate --event nls-2026-08`.
3. Run `uv run race-story build --event nls-2026-08 --out build/data`.
4. Run `uv run pytest`.
5. Run `npm --prefix frontend ci`.
6. Run `npm --prefix frontend run build`.
7. Run `npm --prefix frontend exec -- playwright install chromium`.
8. Run `npm --prefix frontend run test:e2e`.
9. Run `docker build -t race-story:nls-2026-08 .`.
10. Run `docker run --rm -p 8000:8000 race-story:nls-2026-08`.
11. Check the car list, #23 recap, and example deep link against the local image.
12. Deploy that image to the selected HTTPS host.
13. Check the same URLs on the public host.

Release each phase from its preceding checkpoint. If a corrected report causes a validation error, retain the previous event bundle. If deployment fails the smoke test, restore the previous image.

## Scope audit

Each planned file maps to a requirement or acceptance criterion. The plan adds no migrations or changes to existing application behavior. The versioned source tables, pure timing calculations, and stable browser links cover the first public release.

The release scope is one completed race, one class, and post-race analysis. Later releases can add other races and classes, including Slovakia Ring when suitable timing data is available. Live timing, sector analysis, and GPS replay are outside this release.
