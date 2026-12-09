import { useEffect, useState } from 'react';
import { type Race, type RaceDetail, type Recap, loadRace, loadRaces, loadRecap } from './api';
import { CarPicker } from './CarPicker';
import { DriverDirectory, DriverPage } from './DriverPage';
import { eventDate } from './format';
import { LandingPage } from './LandingPage';
import { RaceOverview } from './RaceOverview';
import { RecapPage } from './RecapPage';
import { SeasonPage } from './SeasonPage';

interface Location {
  seasonYear?: number;
  drivers?: boolean;
  driver?: string;
  race?: string;
  analysis?: boolean;
  car?: string;
  rival?: string;
  from?: number;
  to?: number;
}

function readLocation(): Location {
  const match = window.location.pathname.match(/^\/races\/([a-z0-9-]+)(?:\/(analysis)|\/cars\/([0-9]+))?\/?$/);
  const driverPath = window.location.pathname.match(/^\/drivers(?:\/([^/]+))?\/?$/);
  const params = new URLSearchParams(window.location.search);
  const lap = (key: string) => {
    const value = Number(params.get(key));
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  };
  return {
    seasonYear: params.get('year') === '2027' ? 2027
      : params.get('year') === '2026' || params.has('q') ? 2026 : undefined,
    drivers: Boolean(driverPath),
    driver: driverPath?.[1],
    race: match?.[1],
    analysis: Boolean(match?.[2]),
    car: match?.[3],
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
  const [raceResult, setRaceResult] = useState<Loaded<RaceDetail>>();
  const [recapResult, setRecapResult] = useState<Loaded<Recap>>();
  const raceId = location.race;
  const { seasonYear } = location;
  const inRace = Boolean(raceId);
  const raceInfo = raceResult?.key === raceId ? raceResult : undefined;
  const raceDetail = raceInfo && 'data' in raceInfo ? raceInfo.data : undefined;
  const car = location.car;
  const recapKey = raceId && car ? raceId + '/' + car : undefined;
  const recapInfo = recapResult?.key === recapKey ? recapResult : undefined;
  const recap = recapInfo && 'data' in recapInfo ? recapInfo.data : undefined;
  const error = (raceInfo && 'error' in raceInfo && raceInfo.error)
    || (recapInfo && 'error' in recapInfo && recapInfo.error);

  useEffect(() => {
    const restore = () => setLocation(readLocation());
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  useEffect(() => {
    if (!inRace) return;
    const controller = new AbortController();
    loadRaces(controller.signal).then(setRaces).catch(() => {});
    return () => controller.abort();
  }, [inRace]);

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
    document.title = location.drivers ? 'Drivers | Ring Replay' : recap && raceDetail
      ? '#' + recap.car.number + ' ' + recap.car.team + ' · ' + raceDetail.race.label + ' | Ring Replay'
      : raceDetail ? raceDetail.race.label + (location.analysis ? ' · Race analysis' : ' · Race field') + ' | Ring Replay'
      : !raceId && seasonYear ? `NLS ${seasonYear} Season | Ring Replay` : 'Ring Replay | Nürburgring Race Replays';
  }, [recap, raceDetail, raceId, location.analysis, location.drivers, location.driver, seasonYear]);

  function navigate(url: string) {
    const current = window.location.pathname + window.location.search;
    if (url === current) return;
    window.history.pushState(null, '', url);
    setLocation(readLocation());
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href="/" aria-label="Ring Replay home">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>Ring <span className="brand-accent">Replay</span></span>
          </a>
          <div className="header-controls">
            <a className="header-sources header-season" href="/#seasons">Seasons</a>
            <a className="header-sources" href="/drivers" aria-current={location.drivers && !location.driver ? 'page' : undefined}>Drivers</a>
            {raceId && races.length > 0 && (
              <label className="race-control control">
                <span className="race-control-label">Race</span>
                <select
                  aria-label="Race"
                  value={races.some((race) => race.id === raceId) ? raceId : ''}
                  onChange={(event) => {
                    const chosen = races.find((race) => race.id === event.target.value);
                    if (chosen) navigate('/races/' + chosen.id + (location.analysis ? '/analysis' : ''));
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
      <main id="main-content" className={raceId ? 'page' : 'page season-page'}>
        {raceDetail && car && (
          <div className="event-context">
            <p><span className="event-pip" aria-hidden="true" /><a className="context-race" href={'/races/' + raceDetail.race.id}>{raceDetail.race.label} field</a> <span className="context-divider">/</span> {raceDetail.race.venue} <span className="context-divider">/</span> {eventDate(raceDetail.race.date, true)}</p>
            <CarPicker entries={raceDetail.entries} selected={car}
              onSelect={(number) => navigate(recapUrl(raceDetail.race.id, number))} />
          </div>
        )}
        {location.drivers ? (location.driver ? <DriverPage key={location.driver} id={location.driver} /> : <DriverDirectory />)
          : !raceId ? (seasonYear ? <SeasonPage key={seasonYear} year={seasonYear} /> : <LandingPage />) : error ? (
          <section className="status-panel" role="alert">
            <h1>Race unavailable</h1>
            <p>{error}</p>
            <a href="/#seasons">Browse seasons</a>
          </section>
        ) : raceDetail && !car ? (
          <RaceOverview key={raceDetail.race.id} detail={raceDetail} showAnalysis={location.analysis} />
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
