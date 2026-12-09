import { useEffect, useState, type CSSProperties } from 'react';
import { type Entry, type FieldAnalysis, type LeaderCheckpoint, type RaceDetail, type SectorAnalysis, type Stint, type TheoreticalLap, type TrackLayout, loadAnalysis, trackLayout } from './api';
import { lapRange, position, raceTime, seconds, signed, sp9Position } from './format';
import { RaceLapPlot, type PlotSeries } from './RaceLapPlot';
import { TrackMap, useSectorTiming, type FieldMapMode } from './TrackMap';

const seriesColors = ['#62e4b7', '#ff806b', '#a8bbff', '#f3c677', '#eaa6e4', '#61caec', '#b9dc72', '#d2af8b'];
const driverColors = ['#62e4b7', '#8db7fa', '#c4a3f6', '#eda5aa', '#f3c677'];

function carLink(raceId: string, car: string) {
  return '/races/' + raceId + '/cars/' + car;
}

function GapPanel({ entries, checkpoints }: { entries: Entry[]; checkpoints: LeaderCheckpoint[] }) {
  const lapCount = checkpoints.at(-1)?.lap ?? 0;
  const [lap, setLap] = useState(1);
  const eligible = new Set(checkpoints.flatMap((point) => Object.keys(point.gaps_ms)));
  const timed = entries.filter((entry) => eligible.has(entry.number));
  const [shown, setShown] = useState(() => new Set(timed.slice(0, 5).map((entry) => entry.number)));
  const checkpoint = checkpoints[lap - 1];
  const colors = new Map(timed.map((entry, index) => [entry.number, seriesColors[index % seriesColors.length]]));
  const visible = timed.filter((entry) => shown.has(entry.number));
  const series: PlotSeries[] = visible.map((entry) => ({
    name: '#' + entry.number,
    color: colors.get(entry.number)!,
    points: checkpoints.map((point) => ({ value: [point.lap, point.gaps_ms[entry.number] ?? null] })),
  }));
  const snapshot = visible.flatMap((entry) => {
    const gap = checkpoint?.gaps_ms[entry.number];
    return gap === undefined ? [] : [{ entry, gap }];
  }).sort((a, b) => a.gap - b.gap);

  function toggle(number: string, checked: boolean) {
    setShown((selected) => {
      const next = new Set(selected);
      if (checked) next.add(number);
      else next.delete(number);
      return next;
    });
  }

  return (
    <section className="analysis-panel" aria-labelledby="leader-title">
      <div className="analysis-panel-heading">
        <h3 id="leader-title">Gap to leader</h3>
        <span className="mono">{lapCount > 0 && lapRange(1, lapCount)}</span>
      </div>
      {lapCount > 0 ? (
        <>
          <div className="leader-layout">
            <div className="leader-plot">
              {series.length > 0 ? <RaceLapPlot title="Time behind the leader at each completed lap" kind="gap"
                series={series} lastLap={lapCount} focusLap={lap} /> : <p className="analysis-empty">Choose cars to plot.</p>}
              <label className="leader-lap">
                <span className="mono">Lap {lap}</span>
                <input type="range" min={1} max={lapCount} value={lap} aria-label="Leader chart lap"
                  onChange={(event) => setLap(Number(event.target.value))} />
              </label>
            </div>
            <div className="leader-snapshot" aria-label="Gaps at selected lap">
              <div className="leader-snapshot-header">
                <span className="mono">LAP {lap} LEADER</span>
                <strong>#{checkpoint.leader} {entries.find((entry) => entry.number === checkpoint.leader)?.team}</strong>
              </div>
              <ul>
                {snapshot.map(({ entry, gap }) => (
                  <li key={entry.number}>
                    <span className="mono" style={{ color: colors.get(entry.number) }}>#{entry.number}</span>
                    <span>{entry.team}</span>
                    <strong className="mono">{gap === 0 ? '0.000s' : '+' + seconds(gap)}</strong>
                  </li>
                ))}
              </ul>
              {snapshot.length === 0 && <p>No selected cars reached this lap.</p>}
            </div>
          </div>
          <details className="analysis-car-choices">
            <summary>Cars on chart <span className="mono">{visible.length} selected</span></summary>
            <div className="analysis-choices">
              {timed.map((entry) => (
                <label key={entry.number} className="analysis-choice" title={entry.team}>
                  <input type="checkbox" checked={shown.has(entry.number)} onChange={(event) => toggle(entry.number, event.target.checked)} />
                  <span className="mono" style={{ color: colors.get(entry.number) }}>#{entry.number}</span>
                </label>
              ))}
            </div>
          </details>
          <p className="analysis-caption">Gaps use elapsed time at the same lap count, among cars on a shared timing clock. Finish penalties appear in the classification.</p>
        </>
      ) : <p className="analysis-caption">No shared lap timing is available for this field.</p>}
    </section>
  );
}

function stintLabel(stint: Stint) {
  return stint.driver + ' · ' + lapRange(stint.start_lap, stint.end_lap);
}

function StrategyPanel({ entries, data, selectedCar, selectedStint, onStint }: {
  entries: Entry[]; data: FieldAnalysis; selectedCar: string; selectedStint?: Stint;
  onStint: (car: string, stint: Stint) => void;
}) {
  const lapCount = Math.max(0, ...entries.map((entry) => data.cars[entry.number].laps.at(-1)?.lap ?? 0));
  const ticks = Array.from({ length: lapCount }, (_, index) => index + 1)
    .filter((lap) => lap === 1 || lap % 5 === 0 || (lap === lapCount && lapCount % 5 > 1));

  return (
    <section className="analysis-panel" aria-labelledby="strategy-title">
      <div className="analysis-panel-heading">
        <h3 id="strategy-title">Stint strategy</h3>
        <span className="mono"><i className="stint-pit-key" /> Pit-in</span>
      </div>
      {lapCount > 0 ? (
        <>
          <div className="strategy-scroll" tabIndex={0} role="region" aria-label="Driver stints by car and lap">
            <div className="strategy-grid" style={{ '--laps': lapCount } as CSSProperties}>
              <div className="strategy-axis mono">
                <span>Lap</span>
                {ticks.map((lap) => <span key={lap} className="strategy-tick" style={{ gridColumn: lap + 1 }}>{lap}</span>)}
              </div>
              {entries.map((entry) => (
                <div className={'strategy-row' + (entry.number === selectedCar ? ' strategy-row-selected' : '')} key={entry.number}>
                  <span className="strategy-number mono" title={entry.team}>#{entry.number}</span>
                  <div className="strategy-track">
                    {data.cars[entry.number].stints.map((stint) => (
                      <button type="button" className={'strategy-stint' + (stint.pit_in ? ' strategy-stint-pit' : '')}
                        key={stint.start_lap} aria-label={'#' + entry.number + ' ' + stintLabel(stint)}
                        aria-pressed={entry.number === selectedCar && stint === selectedStint}
                        title={stintLabel(stint)}
                        onClick={() => onStint(entry.number, stint)}
                        style={{
                          gridColumn: stint.start_lap + ' / ' + (stint.end_lap + 1),
                          '--driver-color': stint.driver_code === null ? '#7f8a89' : driverColors[(stint.driver_code - 1) % driverColors.length],
                        } as CSSProperties}>
                        <span>{stint.driver}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="analysis-caption">Select a stint to inspect its driver, pit stop, and lap pace.</p>
        </>
      ) : <p className="analysis-caption">No stints recorded for this field.</p>}
    </section>
  );
}

function PacePanel({ raceId, entries, data, car, stint, theoretical, onCar }: {
  raceId: string; entries: Entry[]; data: FieldAnalysis; car: Entry; stint?: Stint; theoretical?: TheoreticalLap;
  onCar: (car: string) => void;
}) {
  const { laps, best_lap: best } = data.cars[car.number];
  const lapCount = laps.at(-1)?.lap ?? 0;
  const byLap = new Map(laps.map((sample) => [sample.lap, sample]));
  const series: PlotSeries[] = [{
    name: '#' + car.number,
    color: seriesColors[0],
    points: Array.from({ length: lapCount }, (_, index) => {
      const lap = index + 1;
      const sample = byLap.get(lap);
      const event = sample?.pit_in ? 'Pit-in' : sample?.pit_out ? 'Lap after pit-in' : '';
      return {
        value: [lap, sample?.time_ms ?? null],
        note: [sample?.driver, event].filter(Boolean).join(' · '),
        itemStyle: event ? { color: '#f3c677' } : undefined,
        symbol: event ? 'diamond' : undefined,
        symbolSize: event ? 9 : undefined,
      };
    }),
  }];

  return (
    <section className="analysis-panel" aria-labelledby="pace-title">
      <div className="analysis-panel-heading">
        <h3 id="pace-title">Lap pace</h3>
        <span className="mono"><i className="stint-pit-key" /> Pit-in and following laps</span>
      </div>
      <label className="pace-car-control">
        <span className="muted">Car</span>
        <select className="control" aria-label="Lap pace car" value={car.number} onChange={(event) => onCar(event.target.value)}>
          {entries.map((entry) => <option key={entry.number} value={entry.number}>#{entry.number} {entry.team}</option>)}
        </select>
      </label>
      {lapCount > 0 ? (
        <RaceLapPlot title={'Recorded lap times for #' + car.number} kind="pace" series={series}
          lastLap={lapCount} focusLap={stint?.start_lap} />
      ) : <p className="analysis-empty">This entry has no recorded laps.</p>}
      <div className="pace-details">
        {best && <p className="mono"><span>Best non-pit lap</span> <strong>{raceTime(best.time_ms)}</strong> <span>· Lap {best.lap}</span></p>}
        {theoretical && (
          <details className="theoretical-lap">
            <summary><span>Theoretical best lap</span> <strong className="mono">{raceTime(theoretical.time_ms)}</strong></summary>
            <dl className="theoretical-splits mono">
              {theoretical.sectors.map((sector, index) => (
                <div key={index}><dt>Sector {index + 1}</dt><dd>{raceTime(sector.time_ms)} · Lap {sector.lap}</dd></div>
              ))}
            </dl>
          </details>
        )}
        {stint && (
          <p role="status">{stintLabel(stint)}{stint.pit_in && (
            <> · Pit-in on lap {stint.end_lap} · {stint.stationary_ms === null ? 'Stationary time unavailable' : raceTime(stint.stationary_ms) + ' stationary'}</>
          )}</p>
        )}
        <a href={carLink(raceId, car.number)}>Open car recap <span aria-hidden="true">→</span></a>
      </div>
    </section>
  );
}

function finishGap(entry: Entry, leader: Entry | undefined) {
  if (entry.status !== 'classified' || !leader) return '—';
  if (entry.number === leader.number) return 'Winner';
  const deficit = leader.completed_laps - entry.completed_laps;
  if (deficit > 0) return '+' + deficit + (deficit === 1 ? ' lap' : ' laps');
  return deficit === 0 && entry.official_time_ms !== null && leader.official_time_ms !== null
    ? signed(entry.official_time_ms - leader.official_time_ms) : '—';
}

function Classification({ entries, data, raceId, category, theoretical }: {
  entries: Entry[]; data: FieldAnalysis; raceId: string; category: string; theoretical?: SectorAnalysis['theoretical_laps'];
}) {
  const leader = entries.find((entry) => (category ? entry.position : entry.sp9_position) === 1);
  return (
    <section className="analysis-panel" aria-labelledby="classification-title">
      <div className="analysis-panel-heading"><h3 id="classification-title">Classification</h3></div>
      <div className="analysis-table table-scroll" tabIndex={0} role="region" aria-label="Race classification table">
        <table>
          <thead>
            <tr><th scope="col">Finish</th><th scope="col">Car / Team</th><th scope="col">Class</th><th scope="col">Laps</th>
              <th scope="col">Official time</th><th scope="col">Finish gap</th><th scope="col">Best non-pit lap</th>
              {theoretical && <th scope="col">Theoretical best lap</th>}</tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const best = data.cars[entry.number].best_lap;
              const theoreticalLap = theoretical?.[entry.number];
              return (
                <tr key={entry.number}>
                  <td className="mono">{category ? position(entry) : sp9Position(entry)}</td>
                  <th scope="row"><a href={carLink(raceId, entry.number)}><span className="mono">#{entry.number}</span> {entry.team}</a></th>
                  <td>{entry.category ?? '—'}</td>
                  <td className="mono">{entry.completed_laps}</td>
                  <td className="mono">{entry.official_time_ms === null ? '—' : raceTime(entry.official_time_ms)}
                    {entry.penalty_ms > 0 && <small className="negative">{signed(entry.penalty_ms, entry.penalty_ms % 1_000 === 0 ? 0 : 3)} penalty included</small>}
                  </td>
                  <td className="mono">{finishGap(entry, leader)}</td>
                  <td className="mono">{best ? <>{raceTime(best.time_ms)} <small>Lap {best.lap}</small></> : '—'}</td>
                  {theoretical && <td className="mono">{theoreticalLap ? raceTime(theoreticalLap.time_ms) : '—'}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="analysis-caption">Best lap excludes lap 1, pit-in laps, and the lap after each pit-in.</p>
      {theoretical && <p className="analysis-caption">Theoretical best sums each car’s fastest sectors from complete split records, with the same lap exclusions.</p>}
    </section>
  );
}

function FieldCharts({ detail, analysis, category, layout, sectorTiming, mapMode, onMapMode }: {
  detail: RaceDetail; analysis: FieldAnalysis; category: string; sectorTiming?: ReturnType<typeof useSectorTiming>;
  layout?: TrackLayout; mapMode: FieldMapMode; onMapMode: (mode: FieldMapMode) => void;
}) {
  const entries = detail.entries.filter((entry) => category ? entry.category === category : entry.category?.startsWith('SP9'));
  const [selection, setSelection] = useState<{ car: string; stint?: Stint }>({ car: entries[0].number });
  const selected = entries.find((entry) => entry.number === selection.car)!;
  const theoretical = sectorTiming?.data?.theoretical_laps;

  return (
    <div className="analysis-panels">
      <GapPanel entries={entries} checkpoints={analysis.gaps[category] ?? []} />
      {layout && sectorTiming && <TrackMap layout={layout} entries={entries} timing={sectorTiming} field={{
        car: selected, onCar: (car) => setSelection({ car }), mode: mapMode, onMode: onMapMode,
      }} />}
      <div className="analysis-split">
        <StrategyPanel entries={entries} data={analysis} selectedCar={selection.car} selectedStint={selection.stint}
          onStint={(car, stint) => setSelection({ car, stint })} />
        <PacePanel raceId={detail.race.id} entries={entries} data={analysis} car={selected} stint={selection.stint}
          theoretical={theoretical?.[selected.number]} onCar={(car) => setSelection({ car })} />
      </div>
      <Classification entries={entries} data={analysis} raceId={detail.race.id} category={category} theoretical={theoretical} />
    </div>
  );
}

export function RaceAnalysis({ detail }: { detail: RaceDetail }) {
  const [analysis, setAnalysis] = useState<FieldAnalysis>();
  const [error, setError] = useState('');
  const [mapMode, setMapMode] = useState<FieldMapMode>('hotspots');
  const layout = trackLayout(detail.race, detail.race.sources);
  const sectorTiming = useSectorTiming(layout ? detail.race.id : undefined);
  const categories = [...new Set(detail.entries.flatMap((entry) => entry.category ? [entry.category] : []))];
  const groups = categories.some((item) => item.startsWith('SP9') && item !== 'SP9') ? ['', ...categories] : categories;
  const [category, setCategory] = useState(groups[0] ?? '');

  useEffect(() => {
    const controller = new AbortController();
    loadAnalysis(detail.race.id, controller.signal).then(setAnalysis).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [detail.race.id]);

  if (error) return <p className="status-panel" role="alert">{error}</p>;
  if (!analysis) return <p className="status-panel" role="status">Loading race analysis…</p>;

  return (
    <section className="race-analysis" aria-labelledby="analysis-title">
      <div className="season-section-heading">
        <h2 id="analysis-title">Race analysis</h2>
        {groups.length > 1 && (
          <div className="field-filters" aria-label="Analysis class" role="group">
            {groups.map((item) => (
              <button type="button" className="control field-filter" key={item}
                aria-pressed={item === category} onClick={() => setCategory(item)}>{item || 'All SP9'}</button>
            ))}
          </div>
        )}
      </div>
      <FieldCharts key={category} detail={detail} analysis={analysis} category={category}
        layout={layout} sectorTiming={sectorTiming} mapMode={mapMode} onMapMode={setMapMode} />
    </section>
  );
}
