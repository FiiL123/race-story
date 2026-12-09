import { lazy, Suspense, useState } from 'react';
import { type RaceDetail } from './api';
import { eventDate, position, sp9Position } from './format';
import { filterEntries } from './search';

const RaceAnalysis = lazy(async () => ({ default: (await import('./RaceAnalysis')).RaceAnalysis }));

export function RaceOverview({ detail, showAnalysis = false }: { detail: RaceDetail; showAnalysis?: boolean }) {
  const { race, entries } = detail;
  const winner = entries.find((entry) => entry.sp9_position === 1);
  const raceUrl = '/races/' + race.id;
  const seasonYear = race.date.slice(0, 4);

  return (
    <>
      <a className="season-back" href={'/?year=' + seasonYear}>← {seasonYear} season</a>
      <section className="race-overview-hero" aria-labelledby="race-title">
        <div>
          <p className="season-kicker mono">{race.label} <span className="context-divider">/</span> {eventDate(race.date, true)} <span className="context-divider">/</span> {race.venue}</p>
          <h1 id="race-title">{race.name}</h1>
        </div>
        {winner && (
          <a className="race-overview-winner" href={`/races/${race.id}/cars/${winner.number}`}>
            <span className="race-winner-number mono">#{winner.number}</span>
            <span><small className="mono">SP9 WINNER</small><strong>{winner.team}</strong></span>
            <span className="race-entry-arrow" aria-hidden="true">↗</span>
          </a>
        )}
      </section>

      <nav className="race-views" aria-label="Race views">
        <a href={raceUrl} aria-current={showAnalysis ? undefined : 'page'}>Race field</a>
        <a href={raceUrl + '/analysis'} aria-current={showAnalysis ? 'page' : undefined}>Race analysis</a>
      </nav>

      {showAnalysis ? (
        <Suspense fallback={<p className="status-panel" role="status">Loading race analysis…</p>}>
          <RaceAnalysis detail={detail} />
        </Suspense>
      ) : <RaceField detail={detail} />}

      <footer className="source-footer">
        <h2>Timing sources</h2>
        <ul>{race.sources.map((source) => (
          <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.label} <span aria-hidden="true">↗</span></a></li>
        ))}</ul>
      </footer>
    </>
  );
}

function RaceField({ detail }: { detail: RaceDetail }) {
  const { race, entries } = detail;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const categories = [...new Set(entries.map((entry) => entry.category ?? race.class_name))];
  const matches = filterEntries(entries.filter((entry) => !category || entry.category === category), query);
  const featured = entries.find((entry) => entry.number === race.featured_car);
  const rival = entries.find((entry) => entry.number === race.featured_rival);

  return (
    <>
      {featured && rival && (
        <a className="featured-duel" href={`/races/${race.id}/cars/${featured.number}?rival=${rival.number}`}>
          <span className="mono">FEATURED DUEL</span>
          <strong>#{featured.number} {featured.team} <span>vs.</span> #{rival.number} {rival.team}</strong>
          <span className="race-entry-arrow" aria-hidden="true">→</span>
        </a>
      )}

      <section className="race-field" aria-labelledby="field-title">
        <div className="season-section-heading">
          <h2 id="field-title">Race field</h2>
          <p className="mono">{matches.length} entries</p>
        </div>
        <div className="race-field-controls">
          <div className="field-filters" aria-label="Filter by class" role="group">
            {categories.length > 1 && ['', ...categories].map((item) => (
              <button type="button" className="control field-filter" key={item}
                aria-pressed={category === item} onClick={() => setCategory(item)}>{item || 'All classes'}</button>
            ))}
          </div>
          <input className="field-search" type="search" aria-label="Find a team, car, or driver"
            placeholder="Find a team, car, or driver" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <ul className="race-entry-list">
          {matches.map((entry) => (
            <li key={entry.number}>
              <a className="race-entry" href={`/races/${race.id}/cars/${entry.number}`}>
                <span className="field-position mono" title={!category && entry.sp9_position != null ? 'SP9 position' : 'Class position'}>
                  {category ? position(entry) : sp9Position(entry)}
                </span>
                <span className="field-car-number mono">#{entry.number}</span>
                <span className="field-team">
                  <strong>{entry.team}</strong>
                  <span>{entry.model} <span className="context-divider">·</span> {entry.drivers.join(' · ')}</span>
                </span>
                <span className="field-category mono">
                  {entry.category}{!category && entry.sp9_position != null && entry.category !== 'SP9' ? ' ' + position(entry) : ''}
                </span>
                <span className="race-entry-arrow" aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ul>
        {matches.length === 0 && <p className="quiet-panel" role="status">No entries match your search.</p>}
      </section>
    </>
  );
}
