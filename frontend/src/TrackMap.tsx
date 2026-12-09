import { useEffect, useState } from 'react';
import { loadSectors, type Entry, type GapPoint, type SectorAnalysis, type TrackLayout } from './api';
import { gapLabel, raceTime, seconds } from './format';
import './track-map.css';

// Simplified 24h layout, with sector boundaries from the organizer's timing map.
const sectors24h = [
  { path: 'M306 800 C286 817 248 847 236 844 C231 842 243 827 233 828 C220 828 224 844 211 864 L196 892 C191 905 218 906 216 921 C212 932 176 928 155 953', marker: [247, 882] },
  { path: 'M155 953 C141 975 120 958 137 944 L163 922 C175 911 166 896 183 870 L195 847 C201 835 172 830 177 817 L220 781 C243 762 258 779 280 771', marker: [128, 868] },
  { path: 'M280 771 C301 760 322 756 323 753 C316 730 302 760 275 742 C261 734 250 747 239 729 C222 703 179 677 171 663', marker: [249, 694] },
  { path: 'M171 663 C166 653 181 625 178 591', marker: [208, 619] },
  { path: 'M178 591 C174 553 146 533 156 517 C167 505 208 493 224 459 C241 424 275 416 283 398 C294 383 264 376 272 363 C278 357 284 344 293 340 C307 332 308 323 324 339 C335 349 355 338 375 338 C388 336 379 311 397 313 L419 312', marker: [267, 450] },
  { path: 'M419 312 C433 312 440 294 449 304 C461 314 443 329 450 344 C465 368 490 363 518 373', marker: [453, 381] },
  { path: 'M518 373 C541 380 560 403 580 397 C600 392 625 370 630 391 C634 404 604 400 608 417 C613 431 628 406 644 406 C669 406 678 364 693 369 C709 371 707 391 726 399 C747 408 725 414 735 439 C749 466 732 468 712 469 C692 468 705 490 692 507 C681 520 669 515 655 539 C644 558 623 553 603 554 C593 555 587 541 577 547 C565 557 575 569 584 569 C595 570 587 583 595 591 C604 600 594 601 585 603', marker: [697, 432] },
  { path: 'M585 603 C568 612 575 615 536 634 C493 660 434 678 413 695', marker: [480, 633] },
  { path: 'M413 695 C401 703 380 727 352 755 C333 775 325 785 306 800', marker: [343, 712] },
];

const layoutSectors = {
  '24h': sectors24h.map(({ path, marker }) => ({ paths: [path], marker })),
  // The NLS exports use five intervals. The four intermediate locations are
  // inferred from the matching split durations and trap speeds on the 24h layout.
  nls: [
    { paths: ['M306 800 C286 817 248 847 236 844 C231 842 243 827 233 828 C220 828 224 844 211 858 L201 867 C188 874 184 860 191 853 L195 847 C201 835 172 830 177 817 L220 781 C243 762 258 779 280 771'], marker: [249, 868] },
    { paths: [sectors24h[2].path], marker: [249, 694] },
    { paths: [sectors24h[3].path, sectors24h[4].path], marker: [221, 566] },
    { paths: [sectors24h[5].path, sectors24h[6].path], marker: [687, 432] },
    { paths: [sectors24h[7].path, sectors24h[8].path], marker: [438, 643] },
  ],
};

const paceColors = { car: '#62e4b7', rival: '#ff806b', level: '#bed0cf', missing: '#47575c' };
const hotColors = ['#47575c', '#9d6342', '#dc8c4c', '#ffbc65'];

interface DuelTiming {
  car: Entry;
  rival: Entry;
  points: GapPoint[];
  from: number;
  to: number;
  replayLap?: number;
}

export type FieldMapMode = 'hotspots' | 'records';

export function useSectorTiming(raceId?: string) {
  const [data, setData] = useState<SectorAnalysis>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!raceId) return;
    const controller = new AbortController();
    loadSectors(raceId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setData(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [raceId, attempt]);

  return { data, error, retry: () => { setError(false); setAttempt((attempt) => attempt + 1); } };
}

export function DuelTrackMap({ raceId, layout, entries, ...duel }: DuelTiming & {
  raceId: string; layout: TrackLayout; entries: Entry[];
}) {
  const timing = useSectorTiming(raceId);
  return <TrackMap layout={layout} entries={entries} timing={timing} duel={duel} />;
}

export function TrackMap({ layout, entries, duel, field, timing }: {
  layout: TrackLayout;
  entries: Entry[];
  duel?: DuelTiming;
  field?: { car: Entry; onCar: (car: string) => void; mode: FieldMapMode; onMode: (mode: FieldMapMode) => void };
  timing: ReturnType<typeof useSectorTiming>;
}) {
  const { data, error, retry } = timing;
  const sectors = layoutSectors[layout];
  const [selected, setSelected] = useState(1);
  const [mapLap, setMapLap] = useState<number>();
  const [carFilter, setCarFilter] = useState('');
  const [first, setFirst] = useState<string>();
  const [last, setLast] = useState<string>();

  const maxLap = Math.max(1, ...entries.map((entry) => entry.completed_laps));
  const { from = 1, to = maxLap, replayLap } = duel ?? {};
  const pace = duel !== undefined;
  const records = field?.mode === 'records';
  const hotspots = !pace && !records;
  const lap = replayLap ?? Math.max(from, Math.min(mapLap ?? from, to));
  const splitA = duel && data?.splits[duel.car.number]?.[lap];
  const splitB = duel && data?.splits[duel.rival.number]?.[lap];
  const index = selected - 1;
  const timeA = splitA?.[index];
  const timeB = splitB?.[index];
  const point = duel?.points[lap - 1];
  const finishGap = point?.gap_ms ?? null;
  const checkpointGap = finishGap === null || !splitA || !splitB ? null
    : splitA.slice(selected).reduce((gap, split, offset) => gap + split - splitB[selected + offset], finishGap);
  const eligible = new Set(entries.map((entry) => entry.number));
  const start = Number(first ?? 1);
  const end = Number(last ?? maxLap);
  const validRange = Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end <= maxLap && start <= end;
  const changes = !hotspots || !validRange ? [] : (data?.changes ?? []).filter((change) => (
    change.lap >= start && change.lap <= end
      && eligible.has(change.ahead) && eligible.has(change.behind)
      && (!carFilter || change.ahead === carFilter || change.behind === carFilter)
  ));
  const counts = sectors.map((_, i) => changes.filter((change) => change.sector === i + 1).length);
  const peak = Math.max(1, ...counts);
  const selectedChanges = changes.filter((change) => change.sector === selected);
  const theoretical = data?.theoretical_laps;
  const carBest = field && theoretical?.[field.car.number];
  const bestBySector = sectors.map((_, i) => {
    if (!records) return [];
    const times = entries.flatMap((entry) => {
      const split = theoretical?.[entry.number]?.sectors[i];
      return split ? [{ entry, ...split }] : [];
    });
    const fastest = Math.min(...times.map(({ time_ms }) => time_ms));
    return times.filter(({ time_ms }) => time_ms === fastest);
  });
  const fieldBest = bestBySector.reduce<number | null>(
    (total, [fastest]) => total === null || !fastest ? null : total + fastest.time_ms,
    0,
  );

  function sectorAppearance(i: number) {
    if (records) {
      const winners = bestBySector[i];
      const fastest = winners[0];
      if (!fastest) return { label: 'No eligible split', color: paceColors.missing, summary: '—' };
      const numbers = winners.map(({ entry }) => '#' + entry.number);
      return {
        label: numbers.join(' and ') + ' fastest · ' + raceTime(fastest.time_ms),
        color: winners.some(({ entry }) => entry.number === field.car.number) ? paceColors.car : paceColors.level,
        summary: numbers.length === 1 ? numbers[0] : 'Tie',
      };
    }
    if (!pace) {
      const count = counts[i];
      return {
        label: count + (count === 1 ? ' order change' : ' order changes'),
        color: hotColors[Math.ceil(count / peak * (hotColors.length - 1))],
        summary: String(count),
      };
    }
    const a = splitA?.[i];
    const b = splitB?.[i];
    if (a === undefined || b === undefined) {
      return { label: 'Comparison unavailable', color: paceColors.missing, summary: '—' };
    }
    if (a === b) return { label: 'Level', color: paceColors.level, summary: 'Level' };
    const carFaster = a < b;
    const winner = '#' + (carFaster ? duel.car.number : duel.rival.number);
    return {
      label: winner + ' faster by ' + seconds(a - b),
      color: carFaster ? paceColors.car : paceColors.rival,
      summary: winner,
    };
  }

  const appearances = sectors.map((_, i) => sectorAppearance(i));

  return (
    <section className="track-panel" aria-labelledby="track-map-title">
      <header className="track-header">
        <div>
          {duel ? <h2 id="track-map-title">Track map</h2> : <h3 id="track-map-title">{records ? 'Best sectors' : 'Pass hotspots'}</h3>}
          <p>Nordschleife · {layout === 'nls' ? 'NLS layout · 24.358 km · Approximate sector boundaries' : '24h layout · 25.378 km'}</p>
        </div>
        {field && <div className="track-modes" role="group" aria-label="Track map mode">
          <button type="button" className="control" aria-pressed={hotspots} onClick={() => field.onMode('hotspots')}>Pass hotspots</button>
          <button type="button" className="control" aria-pressed={records} onClick={() => field.onMode('records')}>Best sectors</button>
        </div>}
      </header>

      {!data && (error ? (
        <div className="track-status">
          <p role="status">Sector timing could not be loaded.</p>
          <button type="button" className="control" onClick={retry}>Retry</button>
        </div>
      ) : <p className="track-status" role="status">Loading sector timing…</p>)}

      {data && (
        <>
          <div className={'track-controls' + (records ? ' track-records-controls' : '')}>
            {pace ? (
              <>
                <label className="track-lap">
                  <span>{replayLap === undefined ? 'Track map lap' : 'Following replay'} <strong className="mono">{lap}</strong></span>
                  <input type="range" min={from} max={to} value={lap} disabled={replayLap !== undefined || from === to}
                    aria-label="Track map lap" aria-valuetext={'Lap ' + lap}
                    onChange={(event) => setMapLap(Number(event.target.value))} />
                </label>
                <div className="track-legend" aria-label="Faster car colors">
                  <span><i style={{ background: paceColors.car }} />#{duel.car.number} faster</span>
                  <span><i style={{ background: paceColors.rival }} />#{duel.rival.number} faster</span>
                </div>
              </>
            ) : records ? (
              <>
                <label><span id="track-theoretical-car-label">Theoretical lap car</span>
                  <select className="control" aria-labelledby="track-theoretical-car-label" value={field.car.number}
                    onChange={(event) => field.onCar(event.target.value)}>
                    {entries.map((entry) => <option key={entry.number} value={entry.number}>#{entry.number} {entry.team}</option>)}
                  </select>
                </label>
                <dl className="track-theoretical">
                  <div>
                    <dt>#{field.car.number} theoretical best</dt>
                    <dd className="mono">{carBest ? raceTime(carBest.time_ms) : 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Field theoretical best</dt>
                    <dd className="mono">{fieldBest === null ? 'Unavailable' : raceTime(fieldBest)}</dd>
                  </div>
                </dl>
                <div className="track-legend"><span><i style={{ background: paceColors.car }} />#{field.car.number} fastest</span></div>
              </>
            ) : (
              <>
                <label><span id="track-car-label">Car</span>
                  <select className="control" aria-labelledby="track-car-label" value={carFilter}
                    onChange={(event) => setCarFilter(event.target.value)}>
                    <option value="">All cars</option>
                    {entries.map((entry) => <option key={entry.number} value={entry.number}>#{entry.number} {entry.team}</option>)}
                  </select>
                </label>
                <label>From lap
                  <input className="control track-lap-number" type="number" min={1} max={maxLap} value={first ?? start}
                    onChange={(event) => setFirst(event.target.value)} />
                </label>
                <label>To lap
                  <input className="control track-lap-number" type="number" min={1} max={maxLap} value={last ?? end}
                    onChange={(event) => setLast(event.target.value)} />
                </label>
              </>
            )}
          </div>
          {hotspots && !validRange && <p className="track-status">Choose an ordered lap range between 1 and {maxLap}.</p>}

          <div className="track-grid">
            <div className="track-visual">
              <svg viewBox={layout === 'nls' ? '90 266 700 635' : '90 266 700 725'} role="img"
                aria-label={`Nürburgring ${layout === 'nls' ? 'NLS' : '24h'} circuit showing ${sectors.length} timed sectors`}>
                {sectors.flatMap(({ paths }) => paths.map((path) => <path key={path} d={path} className="track-bed" />))}
                {sectors.map(({ paths }, i) => (
                  <g key={paths[0]} className={'track-line' + (i + 1 === selected ? ' track-line-active' : '')}
                    stroke={appearances[i].color} onClick={() => setSelected(i + 1)}>
                    {paths.map((path) => <path key={path} d={path} />)}
                  </g>
                ))}
                <path d="M296 790 L316 810" className="track-start-line" />
                <text x="315" y="831" className="track-landmark">Start / finish</text>
                <text x="470" y="294" className="track-landmark">Bergwerk</text>
                <text x="695" y="348" className="track-landmark">Hohe Acht</text>
                <text x="602" y="682" className="track-landmark">Döttinger Höhe</text>
                {sectors.map(({ marker: [x, y] }, i) => (
                  <g key={i} className="track-marker" onClick={() => setSelected(i + 1)}>
                    <circle cx={x} cy={y} r={16} stroke={i + 1 === selected ? '#eef2ef' : appearances[i].color} />
                    <text x={x} y={y + 6} textAnchor="middle">{i + 1}</text>
                  </g>
                ))}
              </svg>
              <div className={'track-sectors track-sectors-' + layout} role="group" aria-label="Select sector">
                {sectors.map((sector, i) => {
                  const { color, label, summary } = appearances[i];
                  return (
                    <button key={sector.paths[0]} className="control" type="button" aria-pressed={selected === i + 1}
                      aria-label={`Sector ${i + 1}, ${label}`} onClick={() => setSelected(i + 1)}>
                      <span>S{i + 1}</span><strong className="mono" style={{ color }}>{summary}</strong>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="track-detail">
              <h3>Sector {selected}</h3>
              {pace ? (
                <>
                  <p className="track-detail-summary">Lap {lap} · {appearances[index].label}</p>
                  <dl className="track-splits">
                    <div><dt>#{duel.car.number} · {point?.selected_driver ?? duel.car.team}</dt><dd className="mono">{timeA === undefined ? '—' : raceTime(timeA)}</dd></div>
                    <div><dt>#{duel.rival.number} · {point?.rival_driver ?? duel.rival.team}</dt><dd className="mono">{timeB === undefined ? '—' : raceTime(timeB)}</dd></div>
                    <div><dt>Gap for #{duel.car.number} at sector end</dt><dd className="mono">{gapLabel(checkpointGap)}</dd></div>
                  </dl>
                  {point?.in_pit_window && <p className="track-method">This lap includes pit-in or pit-out timing.</p>}
                  {(!splitA || !splitB) && <p className="track-method">A sector comparison requires all {sectors.length} splits for both cars.</p>}
                </>
              ) : records ? (
                <SectorRecords car={field.car} best={carBest?.sectors[index]} winners={bestBySector[index]} />
              ) : (
                <>
                  {validRange && <p className="track-detail-summary" aria-live="polite">
                    {selectedChanges.length} of {changes.length} detected order changes
                  </p>}
                  {selectedChanges.length > 0 ? (
                    <div className="track-move-list" role="region" aria-label="Sector order changes" tabIndex={0}>
                      <ul>
                        {selectedChanges.map((change) => (
                          <li key={[change.lap, change.ahead, change.behind].join('-')}>
                            <strong className="mono">Lap {change.lap}</strong>
                            <span>#{change.ahead} moved ahead of #{change.behind}</span>
                            <small>{seconds(change.before_ms)} behind → {seconds(change.after_ms)} ahead</small>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : validRange && <p className="track-method">No order changes detected in this sector for these filters.</p>}
                  <p className="track-method">Counts come from checkpoint order reversals within this field. Opening, pit-in, pit-out, and incomplete laps are excluded.</p>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function SectorRecords({ car, best, winners }: {
  car: Entry;
  best?: { lap: number; time_ms: number };
  winners: { entry: Entry; lap: number; time_ms: number }[];
}) {
  const fastest = winners[0];
  return (
    <>
      <dl className="track-splits" aria-live="polite">
        <div>
          <dt>{winners.length > 1 ? 'Joint fastest in field' : 'Fastest in field'}</dt>
          {winners.map(({ entry, lap, time_ms }) => (
            <dd key={entry.number}>
              <strong>#{entry.number} {entry.team}</strong>
              <span className="mono">{raceTime(time_ms)} · Lap {lap}</span>
            </dd>
          ))}
          {!fastest && <dd>Unavailable</dd>}
        </div>
        <div>
          <dt>#{car.number} theoretical lap split</dt>
          <dd className="mono">{best ? raceTime(best.time_ms) + ' · Lap ' + best.lap : 'Unavailable'}</dd>
          {best && fastest && best.time_ms > fastest.time_ms && (
            <dd className="track-record-gap">+{seconds(best.time_ms - fastest.time_ms)} to fastest</dd>
          )}
        </div>
      </dl>
      <p className="track-method">Fastest eligible splits from complete laps in the current class filter.</p>
    </>
  );
}
