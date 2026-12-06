import { useEffect, useState } from 'react';
import { type Race, type RaceDetail, type Recap, loadRace, loadRaces, loadRecap } from './api';
import { CarPicker } from './CarPicker';
import { RecapPage } from './RecapPage';

interface Location {
  race?: string;
  car?: string;
  rival?: string;
  from?: number;
  to?: number;
}

function readLocation(): Location {
  const match = window.location.pathname.match(/^\/races\/([a-z0-9-]+)\/cars\/([0-9]+)\/?$/);
  const params = new URLSearchParams(window.location.search);
  const lap = (key: string) => {
    const value = Number(params.get(key));
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  };
  return {
    race: match?.[1],
    car: match?.[2],
    rival: params.get('rival') || undefined,
    from: lap('from'),
    to: lap('to'),
  };
}

function recapUrl(race: string, car: string, rival?: string, from?: number, to?: number) {
  const params = new URLSearchParams();
  if (rival) params.set('rival', rival);
  if (from && to) {
    params.set('from', String(from));
    params.set('to', String(to));
  }
  return '/races/' + race + '/cars/' + car + (params.size ? '?' + params.toString() : '');
}

type Loaded<T> = { key: string; data: T } | { key: string; error: string };

export function App() {
  const [location, setLocation] = useState(readLocation);
  const [races, setRaces] = useState<Race[]>([]);
  const [raceError, setRaceError] = useState('');
  const [raceResult, setRaceResult] = useState<Loaded<RaceDetail>>();
  const [recapResult, setRecapResult] = useState<Loaded<Recap>>();
  const raceId = location.race ?? races[0]?.id;
  const raceInfo = raceResult?.key === raceId ? raceResult : undefined;
  const raceDetail = raceInfo && 'data' in raceInfo ? raceInfo.data : undefined;
  const car = location.car ?? raceDetail?.race.featured_car;
  const recapKey = raceId && car ? raceId + '/' + car : undefined;
  const recapInfo = recapResult?.key === recapKey ? recapResult : undefined;
  const recap = recapInfo && 'data' in recapInfo ? recapInfo.data : undefined;
  const error = raceError || (raceInfo && 'error' in raceInfo && raceInfo.error)
    || (recapInfo && 'error' in recapInfo && recapInfo.error);

  useEffect(() => {
    const controller = new AbortController();
    loadRaces(controller.signal).then(setRaces).catch((error: Error) => {
      if (!controller.signal.aborted) setRaceError(error.message);
    });
    const restore = () => setLocation(readLocation());
    window.addEventListener('popstate', restore);
    return () => {
      controller.abort();
      window.removeEventListener('popstate', restore);
    };
  }, []);

  useEffect(() => {
    if (!raceId) return;
    const controller = new AbortController();
    loadRace(raceId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setRaceResult({ key: raceId, data });
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setRaceResult({ key: raceId, error: error.message });
    });
    return () => controller.abort();
  }, [raceId]);

  useEffect(() => {
    if (!raceId || !car || !recapKey) return;
    const controller = new AbortController();
    loadRecap(raceId, car, controller.signal).then((data) => {
      if (!controller.signal.aborted) setRecapResult({ key: recapKey, data });
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setRecapResult({ key: recapKey, error: error.message });
    });
    return () => controller.abort();
  }, [raceId, car, recapKey]);

  useEffect(() => {
    document.title = recap && raceDetail
      ? '#' + recap.car.number + ' ' + recap.car.team + ' · ' + raceDetail.race.label + ' | Race Story'
      : 'Race Story';
  }, [recap, raceDetail]);

  function navigate(url: string) {
    const current = window.location.pathname + window.location.search;
    if (url === current) return;
    window.history.pushState(null, '', url);
    setLocation(readLocation());
  }

  const date = raceDetail && new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(raceDetail.race.date));

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to race recap</a>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href="/" aria-label="Race Story home">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>Race<span className="brand-accent">Story</span></span>
          </a>
          <div className="header-controls">
            {races.length > 0 && (
              <label className="race-control control">
                <span className="race-control-label">Race</span>
                <select
                  aria-label="Race"
                  value={races.some((race) => race.id === raceId) ? raceId : ''}
                  onChange={(event) => {
                    const chosen = races.find((race) => race.id === event.target.value);
                    if (chosen) navigate(recapUrl(chosen.id, chosen.featured_car));
                  }}
                >
                  {!races.some((race) => race.id === raceId) && <option value="" disabled>Choose race</option>}
                  {races.map((race) => (
                    <option key={race.id} value={race.id}>{race.label} · {race.date.slice(0, 4)}</option>
                  ))}
                </select>
              </label>
            )}
            {recap && <a className="header-sources" href="#sources">Sources <span aria-hidden="true">↗</span></a>}
          </div>
        </div>
      </header>
      <main id="main-content" className="page">
        {raceDetail && car && (
          <div className="event-context">
            <p><span className="event-pip" aria-hidden="true" />{raceDetail.race.label} <span className="context-divider">/</span> {raceDetail.race.venue} <span className="context-divider">/</span> {date}</p>
            <CarPicker entries={raceDetail.entries} selected={car}
              onSelect={(number) => navigate(recapUrl(raceDetail.race.id, number))} />
          </div>
        )}
        {error ? (
          <section className="status-panel" role="alert">
            <h1>Recap unavailable</h1>
            <p>{error}</p>
            <a href="/">Open the featured recap</a>
          </section>
        ) : !recap || !raceDetail ? (
          <p className="status-panel" role="status">Loading race recap…</p>
        ) : (
          <RecapPage
            race={raceDetail.race}
            entries={raceDetail.entries}
            recap={recap}
            requestedRival={location.rival}
            requestedFrom={location.from}
            requestedTo={location.to}
            makeUrl={(rival, from, to) => recapUrl(raceDetail.race.id, recap.car.number, rival, from, to)}
            onCompare={(rival, from, to) => navigate(recapUrl(raceDetail.race.id, recap.car.number, rival, from, to))}
          />
        )}
      </main>
    </>
  );
}
