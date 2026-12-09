import { lazy, Suspense, useCallback, useState } from 'react';
import { trackLayout, type Comparison, type Entry, type Fight, type GapPoint, type Moment, type PitStop, type Race, type Recap } from './api';
import { duelPosition, gapLabel, lapRange, position, raceTime, seconds, signed, sp9Position } from './format';
const DuelTimeline = lazy(() => import('./DuelTimeline').then(({ DuelTimeline }) => ({ default: DuelTimeline })));
const DuelTrackMap = lazy(() => import('./TrackMap').then(({ DuelTrackMap }) => ({ default: DuelTrackMap })));

interface Props {
  race: Race;
  entries: Entry[];
  recap: Recap;
  requestedRival?: string;
  requestedFrom?: number;
  requestedTo?: number;
  makeUrl: (rival?: string, from?: number, to?: number) => string;
  onCompare: (rival: string, from?: number, to?: number) => void;
}

function FinishSummary({ recap, rival, comparison }: { recap: Recap; rival: Entry; comparison: Comparison }) {
  const { finish } = comparison;
  if (!finish.penalty_reversal || finish.raw_gap_ms === null || finish.official_gap_ms === null) return null;
  const penalized = recap.car.penalty_ms ? recap.car : rival;
  const penalty = '#' + penalized.number + ' received ' + seconds(penalized.penalty_ms)
    + (penalized.penalty_reason ? ' for ' + penalized.penalty_reason : ' in added time');
  return (
    <section className="finish-strip" aria-label="Finish reversal">
      <div className="finish-copy">
        <span className="finish-icon" aria-hidden="true">⇄</span>
        <div><h2>Finish reversed</h2><p>{penalty}.</p></div>
      </div>
      <dl className="finish-values">
        <div><dt>On elapsed time</dt><dd className={finish.raw_gap_ms > 0 ? 'positive' : 'negative'}>{gapLabel(finish.raw_gap_ms)}</dd></div>
        <div><dt>Official · {duelPosition(recap.car, rival)} vs {duelPosition(rival, recap.car)}</dt><dd className={finish.official_gap_ms > 0 ? 'positive' : 'negative'}>{gapLabel(finish.official_gap_ms)}</dd></div>
      </dl>
    </section>
  );
}

function FightCards({ fights, rivals, active, onFight }: {
  fights: Fight[];
  rivals: Entry[];
  active?: string;
  onFight: (fight: Fight) => void;
}) {
  return (
    <section className="fight-section" aria-labelledby="fights-title">
      <div className="section-heading">
        <h2 id="fights-title">Main fights</h2>
        <span className="section-note">Same class · ranked by close laps, order changes, and result</span>
      </div>
      {fights.length === 0 && <p className="quiet-panel">No rival met the fight threshold. You can compare any two cars below.</p>}
      <div className="fight-grid">
        {fights.map((fight) => {
          const rival = rivals.find((entry) => entry.number === fight.number)!;
          return (
            <button type="button" className="fight-card" key={fight.number}
              aria-pressed={active === fight.number} onClick={() => onFight(fight)}>
              <div className="fight-card-header">
                <span className="car-number mono">#{rival.number}</span>
                <span className="fight-team">{rival.team}</span>
                <span className="fight-position mono">{position(rival)}</span>
              </div>
              <div className="fight-span">
                <span className="mono">{lapRange(fight.start_lap, fight.end_lap)}</span>
                {fight.penalty_reversal && <span className="reversal-label">Result reversed</span>}
              </div>
              <div className="fight-gap">
                <span>{gapLabel(fight.start_gap_ms, 1)}</span>
                <span className="fight-arrow" aria-hidden="true">→</span>
                <strong className={fight.end_gap_ms >= 0 ? 'positive' : 'negative'}>
                  {gapLabel(fight.end_gap_ms, 1)}
                </strong>
              </div>
              <p>{fight.close_laps} close {fight.close_laps === 1 ? 'lap' : 'laps'} · {fight.order_changes} timing-line {fight.order_changes === 1 ? 'change' : 'changes'}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const momentLabels = {
  largest_lead: 'Largest lead',
  pit_cycle: 'Pit-cycle swing',
  gain: 'Largest sustained gain',
  loss: 'Largest sustained loss',
  order_change: 'Timing-line order change',
};

function momentText(moment: Moment) {
  if (moment.kind === 'largest_lead') return gapLabel(moment.end_gap_ms);
  if (moment.kind === 'pit_cycle') {
    const opening = gapLabel(moment.start_gap_ms);
    const closing = gapLabel(moment.end_gap_ms);
    if (moment.peak_lap === null || moment.peak_lap === moment.end_lap) return opening + ' → ' + closing;
    return opening + ' → ' + gapLabel(moment.peak_gap_ms) + ' on lap ' + moment.peak_lap + ' → ' + closing;
  }
  if (moment.kind === 'order_change') return gapLabel(moment.start_gap_ms) + ' → ' + gapLabel(moment.end_gap_ms);
  return signed(moment.delta_ms) + ' relative to the rival';
}

function MomentList({ comparison, from, to, onZoom }: {
  comparison: Comparison;
  from: number;
  to: number;
  onZoom: (from: number, to: number) => void;
}) {
  const { moments, finish } = comparison;
  const pitCycles = moments.filter((moment) => moment.kind === 'pit_cycle');
  const biggestPit = pitCycles.reduce<Moment | undefined>((largest, moment) => {
    const swing = (item: Moment) => Math.abs((item.peak_gap_ms ?? item.end_gap_ms) - item.start_gap_ms);
    return !largest || swing(moment) > swing(largest) ? moment : largest;
  }, undefined);
  const featured = moments.filter((moment) => moment.kind !== 'pit_cycle' || moment === biggestPit);
  const lastLap = comparison.points.at(-1)?.lap;
  return (
    <aside className="moment-panel" aria-labelledby="moments-title">
      <h3 id="moments-title">Key moments</h3>
      {featured.length === 0 && <p className="muted">No key moments in the available timing.</p>}
      <div className="moments">
        {featured.map((moment) => (
          <button type="button" className={'moment moment-' + moment.kind}
            key={moment.kind + '-' + moment.start_lap + '-' + moment.end_lap}
            aria-pressed={from === moment.start_lap && to === moment.end_lap}
            onClick={() => onZoom(moment.start_lap, moment.end_lap)}>
            <span className="moment-dot" aria-hidden="true" />
            <span className="moment-copy">
              <span className="moment-laps mono">{lapRange(moment.start_lap, moment.end_lap)}</span>
              <strong>{momentLabels[moment.kind]}</strong>
              <span className="moment-description">{momentText(moment)}</span>
            </span>
            <span className="moment-arrow" aria-hidden="true">↗</span>
          </button>
        ))}
        {finish.penalty_reversal && lastLap && (
          <button type="button" className="moment moment-penalty"
            aria-pressed={from === lastLap && to === lastLap}
            onClick={() => onZoom(lastLap, lastLap)}>
            <span className="moment-dot" aria-hidden="true" />
            <span className="moment-copy">
              <span className="moment-laps mono">{lapRange(lastLap, lastLap)}</span>
              <strong>Penalty changed the result</strong>
              <span className="moment-description">{gapLabel(finish.raw_gap_ms)} on elapsed time. {gapLabel(finish.official_gap_ms)} officially.</span>
            </span>
            <span className="moment-arrow" aria-hidden="true">↗</span>
          </button>
        )}
      </div>
    </aside>
  );
}

function StopList({ car, stops, markers }: { car: Entry; stops: PitStop[]; markers: number[] }) {
  const unmatched = markers.filter((lap) => !stops.some((stop) => stop.lap === lap));
  return (
    <div className="stop-list">
      <h3>#{car.number} {car.team}</h3>
      <ul>
        {stops.map((stop) => (
          <li key={stop.stop}>
            <span>{stop.lap !== null ? 'Lap ' + stop.lap : 'Lap unavailable'} <span className="muted">· {stop.clock}</span></span>
            <strong className="mono">{raceTime(stop.duration_ms)}</strong>
          </li>
        ))}
        {unmatched.map((lap) => (
          <li key={'unmatched-' + lap}><span>Lap {lap} · Pit marker</span><span className="muted">Duration unavailable</span></li>
        ))}
      </ul>
      {stops.length === 0 && unmatched.length === 0 && <p className="muted">No reported pit activity.</p>}
    </div>
  );
}

function LapTable({ points, stops, rivalStops, car, rival, from, to }: {
  points: GapPoint[];
  stops: PitStop[];
  rivalStops: PitStop[];
  car: Entry;
  rival: Entry;
  from: number;
  to: number;
}) {
  function activity(pit: boolean, lap: number, number: string, records: PitStop[]) {
    if (!pit) return '';
    const stop = records.find((item) => item.lap === lap);
    return '#' + number + ' pit · ' + (stop ? raceTime(stop.duration_ms) : 'duration unavailable');
  }

  return (
    <details className="detail-panel">
      <summary>Lap-by-lap timing <span className="mono">{lapRange(from, to)}</span></summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Lap timing table">
        <table>
          <thead><tr><th>Lap</th><th>Gap for #{car.number}</th><th>#{car.number} driver</th><th>#{rival.number} driver</th><th>Pit activity</th></tr></thead>
          <tbody>
            {points.filter((point) => point.lap >= from && point.lap <= to).map((point) => (
              <tr key={point.lap}>
                <th scope="row" className="mono">{point.lap}</th>
                <td className={'mono ' + (point.gap_ms && point.gap_ms > 0 ? 'positive' : point.gap_ms && point.gap_ms < 0 ? 'negative' : '')}>{gapLabel(point.gap_ms)}</td>
                <td>{point.selected_driver ?? 'Unavailable'}{point.selected_change && <small className="driver-tag">Change</small>}</td>
                <td>{point.rival_driver ?? 'Unavailable'}{point.rival_change && <small className="driver-tag">Change</small>}</td>
                <td>{[activity(point.selected_pit, point.lap, car.number, stops), activity(point.rival_pit, point.lap, rival.number, rivalStops)].filter(Boolean).join(' / ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function RecapPage({
  race, entries, recap, requestedRival, requestedFrom, requestedTo, makeUrl, onCompare,
}: Props) {
  const [copyState, setCopyState] = useState<{ url: string; result: 'copied' | 'fallback' }>();
  const [replay, setReplay] = useState<{ view: string; lap?: number }>();
  const car = recap.car;
  const rivals = entries.filter((entry) => entry.number !== car.number);
  const defaultRival = car.number === race.featured_car
    ? race.featured_rival
    : recap.fights[0]?.number
      ?? rivals.find((entry) => entry.category === car.category && entry.completed_laps > 0)?.number
      ?? rivals[0]?.number;
  const rival = rivals.find((entry) => entry.number === requestedRival)
    ?? rivals.find((entry) => entry.number === defaultRival);
  const comparison = rival ? recap.comparisons[rival.number] : undefined;
  const activeFight = recap.fights.find((fight) => fight.number === rival?.number);
  const lastLap = comparison?.points.at(-1)?.lap ?? 1;
  const from = Math.min(requestedFrom ?? 1, requestedTo ?? lastLap, lastLap);
  const to = Math.min(Math.max(requestedTo ?? lastLap, requestedFrom ?? 1), lastLap);
  const zoomed = from !== 1 || to !== lastLap;
  const replayView = [race.id, car.number, rival?.number, from, to].join('-');
  const replayLap = replay?.view === replayView ? replay.lap : undefined;
  if (replay && replay.view !== replayView) setReplay(undefined);
  const setReplayLap = useCallback((lap?: number) => setReplay({ view: replayView, lap }), [replayView]);
  const layout = trackLayout(race, recap.sources);
  const lapRanges = lastLap > 60 ? Array.from({ length: Math.ceil(lastLap / 40) }, (_, index) => {
    const start = index * 40 + 1;
    return { start, end: Math.min(lastLap, start + 39) };
  }) : [];
  const shareUrl = new URL(makeUrl(rival?.number, from, to), window.location.origin).href;
  const copied = copyState?.url === shareUrl ? copyState.result : undefined;
  const leadersLaps = Math.max(...entries.filter((entry) => entry.category === car.category)
    .map((entry) => entry.completed_laps));
  const deficit = leadersLaps - car.completed_laps;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyState({ url: shareUrl, result: 'copied' });
    } catch {
      setCopyState({ url: shareUrl, result: 'fallback' });
    }
  }

  return (
    <>
      <section className="car-hero" aria-labelledby="car-title">
        <div className="hero-identity">
          <div className="hero-number mono"><span>#</span>{car.number}</div>
          <div className="hero-team">
            <p className="hero-class mono">{car.category ?? race.class_name}</p>
            <h1 id="car-title">{car.team}</h1>
            <p className="hero-model">{car.model}</p>
          </div>
        </div>
        <dl className="hero-stats">
          <div><dt>Class finish</dt><dd>{position(car)}</dd>
            {car.sp9_position != null && car.category !== 'SP9' && <small className="muted">SP9 {sp9Position(car)}</small>}
          </div>
          <div><dt>Laps</dt><dd>{car.completed_laps}</dd></div>
          <div><dt>{car.penalty_ms ? 'Time penalty' : 'Official time'}</dt><dd className={car.penalty_ms ? 'negative' : 'hero-time'}>{car.penalty_ms ? signed(car.penalty_ms) : car.official_time_ms === null ? '—' : raceTime(car.official_time_ms)}</dd></div>
        </dl>
        <div className="hero-drivers">
          <span className="driver-label">Drivers</span>
          <ul>{car.drivers.map((driver) => <li key={driver}><a href={'/drivers?q=' + encodeURIComponent(driver)}>{driver}</a></li>)}</ul>
          {car.status === 'classified' && deficit > 0 && <span className="lap-deficit">{deficit} {deficit === 1 ? 'lap' : 'laps'} down</span>}
        </div>
      </section>

      {rival && comparison && <FinishSummary recap={recap} rival={rival} comparison={comparison} />}
      <FightCards fights={recap.fights} rivals={rivals} active={rival?.number}
        onFight={(fight) => {
          onCompare(fight.number);
          if (window.matchMedia('(max-width: 680px)').matches) {
            document.getElementById('timeline-title')?.focus();
          }
        }} />

      {rival && comparison && (
        <section className="timeline-section" aria-labelledby="timeline-title">
          <div className="section-heading">
            <h2 id="timeline-title" tabIndex={-1}>Gap timeline</h2>
            <div className="share-controls">
              <span className="copy-status" role="status">{copied === 'copied' ? 'Link copied' : ''}</span>
              <button type="button" className="control copy-button" onClick={copyLink}><span aria-hidden="true">↗</span> Copy view link</button>
            </div>
          </div>
          {copied === 'fallback' && <input className="share-input" aria-label="View link" readOnly value={shareUrl} onFocus={(event) => event.target.select()} />}
          <div className="timeline-grid">
            <div className="chart-panel">
              <div className="chart-header">
                <div className="comparison-controls">
                  <label>
                    <span className="muted">Compare with</span>
                    <select className="control rival-select" value={rival.number}
                      onChange={(event) => onCompare(event.target.value)}>
                      {rivals.map((entry) => <option key={entry.number} value={entry.number}>#{entry.number} {entry.team} · {entry.category}</option>)}
                    </select>
                  </label>
                  {lapRanges.length > 0 ? (
                    <label className="range-heading">
                      <span>Lap range</span>
                      <select className="control" value={zoomed ? from + '-' + to : ''}
                        onChange={(event) => {
                          const range = lapRanges.find(({ start, end }) => event.target.value === start + '-' + end);
                          onCompare(rival.number, range?.start, range?.end);
                        }}>
                        <option value="">Full race · {lapRange(1, lastLap)}</option>
                        {lapRanges.map(({ start, end }) => <option key={start} value={start + '-' + end}>{lapRange(start, end)}</option>)}
                        {zoomed && !lapRanges.some(({ start, end }) => start === from && end === to) && (
                          <option value={from + '-' + to}>{lapRange(from, to)}</option>
                        )}
                      </select>
                    </label>
                  ) : (
                    <div className="range-heading">
                      <span className="mono" aria-live="polite">{comparison.points.length ? lapRange(from, to) : 'No shared laps'}</span>
                      {zoomed && <button className="text-button" type="button" onClick={() => onCompare(rival.number)}>Full race</button>}
                    </div>
                  )}
                </div>
              </div>
              {comparison.points.some((point) => point.lap >= from && point.lap <= to && point.gap_ms !== null) ? (
                <Suspense fallback={<p className="gap-chart chart-empty" role="status">Loading timeline…</p>}>
                  <DuelTimeline key={replayView} car={car} rival={rival}
                    comparison={comparison} fight={activeFight} markers={recap.pit_markers} stops={recap.pit_stops}
                    from={from} to={to} lap={replayLap} setLap={setReplayLap} />
                </Suspense>
              ) : <p className="chart-empty">No comparable lap times in this range.</p>}
            </div>
            <MomentList comparison={comparison} from={from} to={to} onZoom={(start, end) => onCompare(rival.number, start, end)} />
          </div>

          {layout && (
            <Suspense fallback={<p className="quiet-panel" role="status">Loading track map…</p>}>
              <DuelTrackMap raceId={race.id} layout={layout} entries={entries} car={car} rival={rival} points={comparison.points}
                from={from} to={to} replayLap={replayLap} />
            </Suspense>
          )}

          <div className="details-grid">
            {comparison.points.length > 0 && <LapTable points={comparison.points} stops={recap.pit_stops} rivalStops={comparison.pit_stops} car={car} rival={rival} from={from} to={to} />}
            <details className="detail-panel">
              <summary>Pit stops <span>Stationary time</span></summary>
              <div className="pit-lists">
                <StopList car={car} stops={recap.pit_stops} markers={recap.pit_markers} />
                <StopList car={rival} stops={comparison.pit_stops} markers={comparison.pit_markers} />
              </div>
            </details>
          </div>
        </section>
      )}

      <footer id="sources" className="source-footer">
        <div>
          <h2>Timing sources</h2>
          <p>Official race classification and Wige Solutions timing.</p>
          {!!car.clock_offset_ms && <p>Elapsed time for #{car.number} includes {raceTime(car.clock_offset_ms)} before its first timed lap.</p>}
          {!recap.time_reconciles && recap.lap_sum_ms !== null && car.official_time_ms !== null && (
            <p>#{car.number} lap sum {raceTime(recap.lap_sum_ms)} · Recorded result {raceTime(car.official_time_ms)}.</p>
          )}
        </div>
        <ul>
          {recap.sources.map((source) => (
            <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.label} <span aria-hidden="true">↗</span></a></li>
          ))}
        </ul>
      </footer>
    </>
  );
}
