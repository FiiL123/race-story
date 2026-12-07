import { type GapPoint, type PitStop } from './api';
import { raceTime } from './format';

export const activityColors = ['#f3c677', '#83baff'];

export interface ActivityCar {
  number: string;
  markers: number[];
  stops: PitStop[];
}

export interface ActivityEvent {
  car: string;
  lap: number;
  kind: 'Pit-in' | 'Driver change';
  detail: string;
}

export function getActivity(car: ActivityCar, points: GapPoint[], selected: boolean): ActivityEvent[] {
  const pits = car.markers.map((lap): ActivityEvent => {
    const stop = car.stops.find((stop) => stop.lap === lap);
    return {
      car: car.number, lap, kind: 'Pit-in',
      detail: stop ? raceTime(stop.duration_ms) + ' stationary · ' + stop.clock : 'Stationary time unavailable',
    };
  });
  const changes = points.flatMap((point, index): ActivityEvent[] => {
    const changed = selected ? point.selected_change : point.rival_change;
    const driver = selected ? point.selected_driver : point.rival_driver;
    if (!changed || !driver) return [];
    const previous = points[index - 1];
    const before = selected ? previous?.selected_driver : previous?.rival_driver;
    return [{ car: car.number, lap: point.lap, kind: 'Driver change', detail: before ? before + ' → ' + driver : driver }];
  });
  return [...pits, ...changes].sort((a, b) => a.lap - b.lap);
}

export function activityLabel(event: ActivityEvent) {
  return '#' + event.car + ' ' + event.kind + ' · Lap ' + event.lap;
}

interface Props {
  cars: [ActivityCar, ActivityCar];
  events: ActivityEvent[];
  active?: ActivityEvent;
  from: number;
  to: number;
  throughLap: number;
  axisMin: number;
  axisMax: number;
  left: number;
  right: number;
  onSelect: (event: ActivityEvent | undefined) => void;
}

export function CarActivity({ cars, events, active, from, to, throughLap, axisMin, axisMax, left, right, onSelect }: Props) {
  const percent = (lap: number) => 100 * (lap - axisMin) / (axisMax - axisMin);

  return (
    <section className="car-activity" aria-label="Car activity by lap">
      <div className="activity-legend">
        <span><i className="activity-pit legend-marker" aria-hidden="true">P</i> Pit-in</span>
        <span><i className="activity-driver legend-marker" aria-hidden="true">◆</i> Driver change</span>
      </div>
      <div className={'activity-lanes' + (to - from >= 60 ? ' activity-long-range' : '')}>
        {cars.map((car, index) => {
          const carEvents = events.filter((event) => event.car === car.number && event.lap >= from && event.lap <= throughLap);
          return (
            <div className="activity-lane" key={car.number} role="group" aria-label={'Car #' + car.number}
              style={{ gridTemplateColumns: left + 'px minmax(0, 1fr) ' + right + 'px', color: activityColors[index] }}>
              <span className="activity-car mono">#{car.number}</span>
              <div className="activity-rail">
                {car.markers.filter((lap) => lap <= throughLap).map((lap) => {
                  const start = Math.max(axisMin, lap - 0.5);
                  const end = Math.min(axisMax, lap + 1.5, throughLap + 0.5);
                  return start < end && <span key={lap} className="activity-window" aria-hidden="true"
                    style={{ left: percent(start) + '%', width: (percent(end) - percent(start)) + '%' }} />;
                })}
                {carEvents.map((event) => {
                  const pit = event.kind === 'Pit-in';
                  const staggered = pit && to - from >= 18 && car.markers.includes(event.lap - 1);
                  return (
                    <button key={event.lap + event.kind} type="button"
                      className={'activity-marker ' + (pit ? 'activity-pit' : 'activity-driver') + (staggered ? ' activity-staggered' : '')}
                      style={{ left: percent(event.lap) + '%' }}
                      aria-label={activityLabel(event)} aria-pressed={event === active}
                      title={activityLabel(event) + ' · ' + event.detail}
                      onClick={() => onSelect(event === active ? undefined : event)}>
                      <span aria-hidden="true">{pit ? 'P' : '◆'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {active && <p className="activity-detail" role="status"><strong>{activityLabel(active)}</strong> {active.detail}</p>}
      <p className="activity-note">The shaded pit window covers the pit-in lap and the following lap. Select a marker for stop time or driver details.</p>
    </section>
  );
}
