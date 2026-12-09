import { useEffect, useState } from 'react';
import { type DriverProfile, type DriverSummary, loadDriver, loadDrivers } from './api';
import { eventDate, position } from './format';
import './drivers.css';

const PAGE_SIZE = 30;

function searchParams() {
  const params = new URLSearchParams(window.location.search);
  const page = Number(params.get('page'));
  return { query: (params.get('q') ?? '').slice(0, 120), page: Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1 };
}

function searchSuffix(query: string, page: number) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (page > 1) params.set('page', String(page));
  return params.size ? '?' + params : '';
}

export function DriverDirectory() {
  const [{ query, page }, setSearch] = useState(searchParams);
  const suffix = searchSuffix(query, page);
  const [results, setResults] = useState<{ key: string; drivers?: DriverSummary[]; error?: string }>();
  const current = results?.key === suffix ? results : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      loadDrivers(query.trim(), PAGE_SIZE + 1, (page - 1) * PAGE_SIZE, controller.signal).then((drivers) => {
        if (!controller.signal.aborted) setResults({ key: suffix, drivers });
      }).catch((error: Error) => {
        if (!controller.signal.aborted) setResults({ key: suffix, error: error.message });
      });
    }, 150);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [page, query, suffix]);

  function updateSearch(nextQuery: string, nextPage = 1) {
    setSearch({ query: nextQuery, page: nextPage });
    window.history.replaceState(window.history.state, '', '/drivers' + searchSuffix(nextQuery, nextPage));
  }

  return (
    <section className="driver-page" aria-labelledby="drivers-title">
      <header className="driver-heading">
        <h1 id="drivers-title">Drivers</h1>
        <p>Find a driver and browse their NLS and Nürburgring 24h entries.</p>
      </header>
      <div className="season-search" role="search">
        <input type="search" aria-label="Search drivers" placeholder="Driver name" maxLength={120}
          value={query} onChange={(event) => updateSearch(event.target.value)} />
      </div>
      {!current ? <p className="status-panel" role="status">Loading drivers…</p>
        : current.error ? <p className="status-panel" role="alert">{current.error}</p>
        : current.drivers?.length ? (
          <ul className="race-entry-list" aria-label="Driver results">
            {current.drivers.slice(0, PAGE_SIZE).map((driver) => (
              <li key={driver.id}>
                <a className="driver-row" href={'/drivers/' + encodeURIComponent(driver.id) + suffix}>
                  <strong>{driver.name}</strong>
                  <span className="mono muted">{driver.race_count} {driver.race_count === 1 ? 'race' : 'races'}</span>
                  <span className="race-entry-arrow" aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        ) : <p className="status-panel" role="status">No drivers found.</p>}
      {(page > 1 || (current?.drivers?.length ?? 0) > PAGE_SIZE) && (
        <nav className="driver-pagination" aria-label="Driver result pages">
          <button type="button" className="control" disabled={page === 1} onClick={() => updateSearch(query, page - 1)}>Previous</button>
          <span className="mono muted">Page {page}</span>
          <button type="button" className="control" disabled={(current?.drivers?.length ?? 0) <= PAGE_SIZE}
            onClick={() => updateSearch(query, page + 1)}>Next</button>
        </nav>
      )}
    </section>
  );
}

export function DriverPage({ id }: { id: string }) {
  const [profile, setProfile] = useState<DriverProfile>();
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    loadDriver(id, controller.signal).then((driver) => {
      if (!controller.signal.aborted) setProfile(driver);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (profile) document.title = `${profile.name} | Ring Replay`;
  }, [profile]);

  const entryCount = profile?.entries.length ?? 0;
  const raceCount = new Set(profile?.entries.map((entry) => entry.race_id)).size;

  return (
    <div className="driver-page">
      <a className="season-back" href={'/drivers' + window.location.search}>← Drivers</a>
      {error ? <p className="status-panel" role="alert">{error}</p> : profile ? (
        <>
          <header className="driver-heading">
            <h1>{profile.name}</h1>
            <p>{entryCount} {entryCount === 1 ? 'entry' : 'entries'} in {raceCount} {raceCount === 1 ? 'race' : 'races'}</p>
          </header>
          <ul className="race-entry-list" aria-label="Race entries">
            {profile.entries.map((entry) => (
              <li key={`${entry.race_id}/${entry.number}`}>
                <a className="race-entry driver-entry" href={`/races/${entry.race_id}/cars/${entry.number}`}>
                  <span className="field-car-number mono">#{entry.number}</span>
                  <span className="field-team">
                    <strong>{entry.race_label} <span className="muted">· {eventDate(entry.date, true)}</span></strong>
                    <span>{entry.team} · {entry.model}</span>
                  </span>
                  <span className="field-category mono">{entry.category} · {position(entry)}</span>
                  <span className="race-entry-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="status-panel" role="status">Loading driver…</p>}
    </div>
  );
}
