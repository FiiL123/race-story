import { useEffect, useMemo, useState } from 'react';
import { type Comparison, type Entry, type Fight, type GapPoint, type PitStop } from './api';
import { activityColors, getActivity, type ActivityCar, type ActivityEvent } from './CarActivity';
import { duelPosition, gapLabel, lapRange, signed } from './format';
import { GapChart } from './GapChart';

const LAP_INTERVAL_MS = 850;
const ACTIVITY_INTERVAL_MS = 1450;
const speeds = [0.5, 1, 2, 4];

interface Props {
  car: Entry;
  rival: Entry;
  comparison: Comparison;
  fight?: Fight;
  markers: number[];
  stops: PitStop[];
  from: number;
  to: number;
  lap?: number;
  setLap: (lap?: number) => void;
}

function ReplayFrame({ point, previous, cars, events, lap, to }: {
  point?: GapPoint;
  previous?: GapPoint;
  cars: [Entry, Entry];
  events: ActivityEvent[];
  lap: number;
  to: number;
}) {
  const gap = point?.gap_ms ?? null;
  const priorGap = previous?.gap_ms ?? null;
  const delta = gap !== null && priorGap !== null ? gap - priorGap : null;

  return (
    <div className="replay-frame" role="group" aria-label="Current replay lap">
      <div className="replay-scoreboard">
        <div className="replay-gap">
          <span className="replay-lap mono">Lap {lap} / {to}</span>
          <strong className={gap === null || gap === 0 ? '' : gap > 0 ? 'positive' : 'negative'}>{gapLabel(gap)}</strong>
          <span className="muted">Gap for #{cars[0].number}</span>
          {delta !== null && delta !== 0 && <span className={'mono ' + (delta > 0 ? 'positive' : 'negative')}>{signed(delta)} this lap</span>}
        </div>
        <div className="replay-cars">
          {cars.map((entry, index) => {
            const driver = index === 0 ? point?.selected_driver : point?.rival_driver;
            const carEvents = events.filter((event) => event.car === entry.number);
            return (
              <div className="replay-car" key={entry.number}>
                <span className="replay-car-number mono" style={{ color: activityColors[index] }}>#{entry.number}</span>
                <div className="replay-car-copy">
                  <strong>{driver ?? 'Driver unavailable'}</strong>
                  {carEvents.map((event) => (
                    <p className="replay-event" key={event.lap + event.kind}>
                      <span style={{ color: activityColors[index] }}>{event.kind}</span> {event.detail}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ReplayOutcome({ car, rival, comparison }: Pick<Props, 'car' | 'rival' | 'comparison'>) {
  const { finish } = comparison;
  const headline = finish.penalty_reversal ? 'Penalty changed the result'
    : finish.official_gap_ms !== null ? 'Official finish' : 'End of shared timing';

  return (
    <section className="replay-outcome" aria-label="Replay outcome">
      <div><h3>{headline}</h3><span>Official · #{car.number} {duelPosition(car, rival)} vs #{rival.number} {duelPosition(rival, car)}</span></div>
      {finish.official_gap_ms !== null && (
        <strong className={'mono ' + (finish.official_gap_ms === 0 ? '' : finish.official_gap_ms > 0 ? 'positive' : 'negative')}>
          {gapLabel(finish.official_gap_ms)}
        </strong>
      )}
    </section>
  );
}

export function DuelTimeline({ car, rival, comparison, fight, markers, stops, from, to, lap, setLap }: Props) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const cars = useMemo<[ActivityCar, ActivityCar]>(() => [
    { number: car.number, markers, stops },
    { number: rival.number, markers: comparison.pit_markers, stops: comparison.pit_stops },
  ], [car.number, rival.number, markers, stops, comparison.pit_markers, comparison.pit_stops]);
  const events = useMemo(() => cars.flatMap((entry, index) => getActivity(entry, comparison.points, index === 0)), [cars, comparison.points]);

  useEffect(() => {
    if (!playing || lap === undefined || lap >= to) return;
    const next = lap + 1;
    const interval = events.some((event) => event.lap === lap) ? ACTIVITY_INTERVAL_MS : LAP_INTERVAL_MS;
    const timer = window.setTimeout(() => {
      setLap(next);
      if (next === to) setPlaying(false);
    }, interval / speed);
    return () => window.clearTimeout(timer);
  }, [events, lap, playing, setLap, speed, to]);

  function start() {
    setLap(from);
    setPlaying(from < to);
  }

  function toggle() {
    if (lap === undefined) start();
    else {
      setPlaying(false);
      setLap(undefined);
    }
  }

  const point = comparison.points.find((point) => point.lap === lap);
  const previous = lap !== undefined && lap > from ? comparison.points.find((point) => point.lap === lap - 1) : undefined;
  const atFinish = lap !== undefined && lap === comparison.points.at(-1)?.lap;
  const visibleFight = fight && fight.end_lap >= from && fight.start_lap <= to ? fight : undefined;

  return (
    <>
      <div className="replay-toolbar">
        <div className="chart-legend">
          <span><i className="legend-line ahead" />Ahead</span>
          <span><i className="legend-line behind" />Behind</span>
          {visibleFight && <span className="fight-legend"><i className="legend-fight" />Fight span · {lapRange(visibleFight.start_lap, visibleFight.end_lap)}</span>}
        </div>
        <button type="button" className="control replay-toggle" aria-expanded={lap !== undefined} onClick={toggle}>
          <span aria-hidden="true">{lap === undefined ? '▶' : '×'}</span>
          {lap === undefined ? 'Replay duel' : 'Exit replay'}
        </button>
      </div>
      {lap !== undefined && (
        <section className="replay-panel" aria-label="Duel replay">
          <div className="replay-controls">
            <button type="button" className="control replay-play" disabled={from === to} onClick={() => {
              if (lap === to) start();
              else setPlaying(!playing);
            }}>
              <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span><span>{playing ? 'Pause' : lap === to ? 'Replay' : 'Play'}</span>
            </button>
            <label className="replay-scrub">
              <span className="replay-scrub-label">Replay lap</span>
              <input type="range" min={from} max={to} value={lap} disabled={from === to}
                aria-valuetext={'Lap ' + lap} onChange={(event) => {
                  setPlaying(false);
                  setLap(Number(event.target.value));
                }} />
            </label>
            <label className="replay-speed">
              <span className="replay-scrub-label">Playback speed</span>
              <select className="control" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                {speeds.map((value) => <option key={value} value={value}>{value}×</option>)}
              </select>
            </label>
          </div>
          <ReplayFrame point={point} previous={previous} cars={[car, rival]} lap={lap} to={to}
            events={events.filter((event) => event.lap === lap)} />
          {atFinish && <ReplayOutcome car={car} rival={rival} comparison={comparison} />}
        </section>
      )}
      <GapChart points={comparison.points} from={from} to={to} cars={cars} events={events} fight={visibleFight} replayLap={lap} />
      <p className="chart-caption">Gap for #{car.number} after the same number of completed laps. Values use elapsed race time.</p>
      {lap === undefined && !comparison.finish.penalty_reversal && comparison.finish.raw_gap_ms !== null && (
        <p className="chart-caption">Official · {duelPosition(car, rival)} vs {duelPosition(rival, car)} · {gapLabel(comparison.finish.official_gap_ms)}.</p>
      )}
      {lap === undefined && comparison.finish.official_gap_ms !== null && comparison.finish.raw_gap_ms === null && (
        <p className="chart-caption">Elapsed finish comparison unavailable. Official gap for #{car.number} · {gapLabel(comparison.finish.official_gap_ms)}.</p>
      )}
    </>
  );
}
