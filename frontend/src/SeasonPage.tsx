import { useEffect, useState } from 'react';
import { type Season, type SeasonRound, loadSeason } from './api';
import photo from './assets/dottinger-hohe.webp';
import { eventDate, eventDates } from './format';
import { filterEntries, matchesSearch } from './search';

const YEAR = 2026;
const featuredRaceId = 'nls-2026-08';
const photoSource = 'https://commons.wikimedia.org/wiki/File:Falken-Porsche-33-44_N24H_D%C3%B6ttingerH%C3%B6he.jpg';

function RoundCard({ round }: { round: SeasonRound }) {
  const { race, status } = round;
  const winner = race?.winner;
  const heading = (
    <>
      <div className="round-card-meta mono">
        <span className="round-label">{round.label}</span>
        <span>{eventDates(round.date, round.end_date)} <span className="context-divider">/</span> {round.hours}H</span>
      </div>
      <h3>{round.name}</h3>
    </>
  );

  return (
    <li className="round-card">
      {race ? (
        <a href={'/races/' + round.id} className="round-card-link">
          {heading}
          <div className="round-card-result">
            {winner && (
              <div className="round-winner">
                <span className="round-winner-number mono">#{winner.number}</span>
                <div><small>SP9 winner</small><strong>{winner.team}</strong></div>
              </div>
            )}
            <div className="round-card-action">
              <span>{race.entry_count} SP9 entries</span>
              <strong>View race <span aria-hidden="true">→</span></strong>
            </div>
          </div>
        </a>
      ) : (
        <div className="round-card-link round-card-unavailable">
          {heading}
          <div className="round-card-result">
            <p>{status === 'cancelled' ? 'Cancelled before the start' : status === 'abandoned' ? 'Abandoned · No official result' : 'Race data unavailable'}</p>
            {round.source_url && <a className="season-source" href={round.source_url} target="_blank" rel="noreferrer">Official notice <span aria-hidden="true">↗</span></a>}
          </div>
        </div>
      )}
    </li>
  );
}

function StandaloneRace({ event }: { event: SeasonRound }) {
  if (!event.race) return null;
  return (
    <a className="standalone-race" href={'/races/' + event.id}>
      <div>
        <p className="season-kicker mono">{eventDates(event.date, event.end_date)} <span className="context-divider">/</span> {event.hours}H</p>
        <h3>{event.name}</h3>
        <p className="muted">{event.race.entry_count} SP9 entries
          {event.race.winner && <> <span className="context-divider">·</span> Winner #{event.race.winner.number} {event.race.winner.team}</>}
        </p>
      </div>
      <strong>View 24h race <span aria-hidden="true">→</span></strong>
    </a>
  );
}

function SeasonResults({ rounds, query }: { rounds: SeasonRound[]; query: string }) {
  const number = /^#?(\d+)$/.exec(query)?.[1];
  const races = rounds.filter((round) => {
    if (query.startsWith('#')) return false;
    if (number) return round.label === 'NLS ' + number;
    return matchesSearch(
      [round.label, round.label.replaceAll(' ', ''), round.name, round.date, eventDate(round.date), round.status].join(' '),
      query,
    );
  });
  const cars = rounds.flatMap((round) => {
    const matches = number ? round.entries.filter((entry) => entry.number === number) : filterEntries(round.entries, query);
    return matches.map((entry) => ({ round, entry }));
  });

  if (!races.length && !cars.length) {
    return <p className="quiet-panel" role="status">No races or entries match “{query}”.</p>;
  }

  return (
    <div className="season-results">
      <p className="mono season-result-count" role="status">
        {races.length} {races.length === 1 ? 'race' : 'races'} <span className="context-divider">/</span> {cars.length} {cars.length === 1 ? 'entry' : 'entries'}
      </p>
      {races.length > 0 && <ul className="round-grid">{races.map((round) => <RoundCard key={round.id} round={round} />)}</ul>}
      {cars.length > 0 && (
        <ul className="race-entry-list" aria-label="Matching car recaps">
          {cars.map(({ round, entry }) => (
            <li key={round.id + '/' + entry.number}>
              <a className="race-entry season-entry" href={`/races/${round.id}/cars/${entry.number}`}>
                <span className="field-car-number mono">#{entry.number}</span>
                <span className="field-team">
                  <strong>{entry.team}</strong>
                  <span>{entry.drivers.join(' · ')}</span>
                </span>
                <span className="season-entry-round mono" title={round.name}>{round.label} <span>· {eventDate(round.date)}</span></span>
                <span className="race-entry-arrow" aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SeasonPage() {
  const [season, setSeason] = useState<Season>();
  const [error, setError] = useState('');
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');

  useEffect(() => {
    const controller = new AbortController();
    loadSeason(YEAR, controller.signal).then(setSeason).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, []);

  const featured = season?.rounds.find((round) => round.id === featuredRaceId)?.race;
  const recaps = season?.rounds.filter((round) => round.race).length;

  function updateQuery(value: string) {
    setQuery(value);
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set('q', value.trim());
    else url.searchParams.delete('q');
    window.history.replaceState(window.history.state, '', url);
  }

  return (
    <>
      <section className="season-hero" aria-labelledby="season-title">
        <img className="season-photo" src={photo} alt="" fetchPriority="high" />
        <div className="season-hero-content">
          <p className="season-kicker mono">Nürburgring Langstrecken-Serie</p>
          <h1 id="season-title">2026 <em>Season</em></h1>
          <p className="season-description">Follow the SP9 GT3 field through every round. Pick a car to replay its closest fights, pit stops and driver changes.</p>
          <div className="season-hero-actions">
            <a className="season-button" href="#season-calendar">Browse races <span aria-hidden="true">↓</span></a>
            {featured && (
              <a className="season-secondary" href={`/races/${featured.id}/cars/${featured.featured_car}?rival=${featured.featured_rival}`}>
                Featured duel <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
        </div>
        <span className="season-photo-caption mono">Döttinger Höhe · Nordschleife</span>
      </section>
      <section className="season-calendar" id="season-calendar" aria-labelledby="calendar-title">
        <div className="season-section-heading">
          <h2 id="calendar-title">Race calendar</h2>
          {season && <p className="mono">{season.rounds.length} NLS rounds <span className="context-divider">/</span> {recaps} NLS recaps</p>}
        </div>
        {error ? <p className="status-panel" role="alert">{error}</p> : season ? (
          <>
            <div className="season-search" role="search">
              <input type="search" aria-label="Search the season" placeholder="Race, team, car number, or driver"
                value={query} onChange={(event) => updateQuery(event.target.value)} />
            </div>
            {query.trim() ? <SeasonResults rounds={[...season.rounds, ...season.events]} query={query.trim()} /> : (
              <>
                {season.events.map((event) => <StandaloneRace key={event.id} event={event} />)}
                <ul className="round-grid">{season.rounds.map((round) => <RoundCard key={round.id} round={round} />)}</ul>
              </>
            )}
          </>
        ) : <p className="status-panel" role="status">Loading season…</p>}
      </section>
      <footer className="season-footer">
        {season && <a href={season.source_url} target="_blank" rel="noreferrer">Official NLS calendar ↗</a>}
        <p>Archive photo · <a href={photoSource} target="_blank" rel="noreferrer">Danosaur jr, Nürburgring 24h, 2021</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a> · resized</p>
      </footer>
    </>
  );
}
