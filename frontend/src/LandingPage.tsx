import { useEffect, useRef } from 'react';
import photo from './assets/dottinger-hohe.webp';
import { TrackPhotoCredit } from './TrackPhotoCredit';
import './landing.css';

const featured24h = {
  firstLap: 1,
  lastLap: 132,
  // Lap and signed timing-line gap for #80 versus #3, in milliseconds.
  samples: [[1, -12557], [5, -17641], [10, -16587], [15, -26147], [20, -56178], [25, -49997],
    [30, -8401], [35, 579], [40, -270], [45, 414], [50, 1142], [55, -720], [60, 10284], [65, 388],
    [70, -2248], [75, -5333], [80, -18286], [85, -17876], [90, -11281], [95, -17100], [100, -21144],
    [105, -11622], [110, -12064], [115, -7304], [120, -11582], [125, -26624], [130, -48390], [132, -28486]],
};
const duel24hUrl = `/races/n24-2026/cars/80?rival=3&from=${featured24h.firstLap}&to=${featured24h.lastLap}`;
const nlsDuelUrl = '/races/nls-2026-08/cars/23?rival=123&from=19&to=23';

function DuelPreview() {
  const { firstLap, lastLap, samples } = featured24h;
  return (
    <section className="landing-duel" aria-labelledby="landing-duel-title">
      <div className="landing-duel-copy">
        <p className="season-kicker mono">2026 Nürburgring 24h · SP9 Pro</p>
        <h2 id="landing-duel-title">#80 RAVENOL <em>vs.</em> #3 Verstappen</h2>
        <p>The two Mercedes-AMG crews ran within 30 seconds of each other for 86 laps outside pit windows.</p>
        <a className="season-button" href={duel24hUrl}>Replay laps {firstLap}–{lastLap} <span aria-hidden="true">→</span></a>
      </div>
      <figure className="landing-duel-chart">
        <figcaption className="landing-chart-caption">
          <span className="mono">Gap on selected laps</span>
          <strong className="mono">0.028s <small>apart on lap 53</small></strong>
        </figcaption>
        <div className="landing-gap-legend mono">
          <span className="landing-gap-ahead">#80 ahead</span>
          <span className="landing-gap-behind">#3 ahead</span>
        </div>
        <div className="landing-gap-bars" role="img"
          aria-label="Sampled timing-line gaps from lap 1 to 132. #80 and #3 traded the lead mid-race, and #3 was 28.486 seconds ahead on lap 132.">
          {samples.map(([lap, gap]) => (
            <span className={'landing-gap-column ' + (gap < 0 ? 'landing-gap-behind' : 'landing-gap-ahead')}
              key={lap} title={`Lap ${lap} · #${gap < 0 ? '3' : '80'} ahead by ${(Math.abs(gap) / 1000).toFixed(3)}s`}>
              <i style={{ height: Math.abs(gap) / 130_000 * 100 + '%' }} />
            </span>
          ))}
        </div>
        <div className="landing-gap-laps mono"><span>Lap {firstLap}</span><span>Lap {lastLap}</span></div>
      </figure>
    </section>
  );
}

export function LandingPage() {
  const seasons = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.location.hash === '#seasons') seasons.current?.scrollIntoView();
  }, []);

  return (
    <>
      <section className="landing-hero" aria-labelledby="landing-title">
        <img className="landing-photo" src={photo} alt="" fetchPriority="high" />
        <div className="landing-hero-content">
          <p className="season-kicker mono">Nürburgring endurance racing</p>
          <h1 id="landing-title">The Ring.<br /><em>Lap by lap.</em></h1>
          <p className="landing-intro">Replay the battles, pit stops and driver changes that shaped the NLS and Nürburgring 24h. Built from official timing across five classes.</p>
          <div className="season-hero-actions">
            <a className="season-button" href={duel24hUrl}>Watch the 24h duel <span aria-hidden="true">↗</span></a>
            <a className="season-secondary" href="#seasons">Explore seasons <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <span className="landing-photo-caption mono">Döttinger Höhe · Nordschleife</span>
      </section>

      <DuelPreview />

      <section className="landing-seasons" id="seasons" aria-labelledby="seasons-title" ref={seasons}>
        <h2 id="seasons-title">Seasons</h2>
        <div className="landing-season-grid">
          <article className="landing-season">
            <div className="landing-season-heading">
              <h3>2026</h3>
              <p className="mono">Race archive</p>
            </div>
            <p>Browse NLS results, search by driver or car, and replay the Nürburgring 24h.</p>
            <div className="landing-season-links">
              <a href="/?year=2026">View 2026 season <span aria-hidden="true">→</span></a>
              <a href="/races/n24-2026">24h race <span aria-hidden="true">↗</span></a>
            </div>
          </article>
          <article className="landing-season">
            <div className="landing-season-heading">
              <h3>2027</h3>
              <p className="mono">Race calendar</p>
            </div>
            <p>See the eight provisional NLS rounds and the May 27–30 Nürburgring 24h.</p>
            <div className="landing-season-links">
              <a href="/?year=2027">View 2027 calendar <span aria-hidden="true">→</span></a>
            </div>
          </article>
        </div>
      </section>

      <section className="landing-analysis" aria-labelledby="landing-analysis-title">
        <div>
          <h2 id="landing-analysis-title">Explore the timing</h2>
          <p>Compare lap pace, sector times and stints by class, or share a link to the laps that decided a duel.</p>
        </div>
        <div className="landing-analysis-links">
          <a className="season-secondary" href={nlsDuelUrl}>Replay the NLS 8 duel <span aria-hidden="true">↗</span></a>
          <a className="season-secondary" href="/races/n24-2026/analysis">Open 24h race analysis <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      <footer className="season-footer"><TrackPhotoCredit /></footer>
    </>
  );
}
