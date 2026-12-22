import { useEffect, useRef, useState } from 'react';
import { useReveal, useSmoothScroll } from './motion';
import SiteFooter from './SiteFooter';
import AppPage from './AppPage';
import aboutBg from './assets/about-bg.jpg';
import logoMark from './assets/logo-mark.png';

const FEATURES = [
  { icon: '⤓', title: 'Fall detection', text: 'A TinyML model (Edge Impulse) on the ESP32-S3 recognises falls from the vest’s accelerometer. No movement afterwards is escalated.' },
  { icon: '♥', title: 'Vital signs', text: 'An upper-arm band measures heart rate, blood oxygen and skin temperature, keeping reliable skin contact.' },
  { icon: '☀', title: 'Heat stress', text: 'Heat index, skin temperature and heart rate are checked together to flag heat stress early.' },
  { icon: '≋', title: 'Air quality', text: 'A gas sensor in the vest detects poor air quality around the worker.' },
  { icon: '◉', title: 'One button: SOS & cancel', text: 'Hold for SOS, short press to cancel. The buzzer sounds first, giving the worker 3 seconds to stop a false alarm.' },
  { icon: '▣', title: 'Worker app', text: 'Green, yellow and red status cards in plain language, SOS from the phone, advice, and an “OK to return to work” check.' },
  { icon: '⌖', title: 'Location & danger zones', text: 'Every alert carries the worker’s location. Supervisors draw danger zones on the site map and are alerted on entry.' },
  { icon: '▤', title: 'Live supervisor dashboard', text: 'Every worker’s status, live alerts and history graphs. Acknowledging an alert tells the worker help is coming.' },
  { icon: '↯', title: 'Solar powered', text: 'Rigid solar panels recharge the battery, with power saving and early low-battery warnings.' },
];

const STEPS = [
  { n: '01', title: 'Sense', text: 'The vest’s motion and gas sensors and the arm band’s heart-rate, blood oxygen and skin-temperature sensors take readings every few seconds, while the solar panels top up the battery.' },
  { n: '02', title: 'Detect', text: 'On the ESP32-S3, a TinyML model detects falls and thresholds check vitals, heat stress and air quality. The buzzer sounds first, and a quick press within 3 seconds cancels a false alarm.' },
  { n: '03', title: 'Alert', text: 'The vest sends the alert over Bluetooth to the worker’s phone, which adds its location and uploads it instantly. SOS can be raised from the vest button or the app.' },
  { n: '04', title: 'Respond', text: 'The supervisor sees it live on the dashboard map and acknowledges it, and the worker’s phone shows “Help is coming”. No movement after a fall is escalated automatically.' },
];

const POWER = [
  { k: 'Rigid solar panels', v: 'Harvest sunlight' },
  { k: 'Boost charger', v: 'Charges the battery' },
  { k: 'Lithium battery', v: 'Runs the vest' },
];

const TIMELINE = [
  { k: 'Worker app', v: 'Complete', state: 'done' },
  { k: 'Supervisor website', v: 'Complete', state: 'done' },
  { k: 'Hardware', v: 'Fully assembled', state: 'done' },
  { k: 'Testing', v: 'In progress', state: 'now' },
];

const d = (i: number) => ({ '--d': `${i * 90}ms` }) as React.CSSProperties;

function Visual({ i }: { i: number }) {
  if (i === 0)
    return (
      <div className="v-card">
        <div className="v-head"><span className="v-live" />Omar Hassan · W02<span className="v-sub">Live</span></div>
        <div className="v-tiles">
          <div className="v-tile ok"><span>Heart rate</span><b>88<small> bpm</small></b><em>Normal</em></div>
          <div className="v-tile ok"><span>Blood oxygen</span><b>97<small> %</small></b><em>Normal</em></div>
          <div className="v-tile warn"><span>Feels like</span><b>34<small>°C</small></b><em>Hot, drink water</em></div>
          <div className="v-tile ok"><span>Air quality</span><b>Good</b><em>Sensor 52 kΩ</em></div>
        </div>
        <div className="v-solar"><span>☀ Solar charging</span><div className="v-bar"><i style={{ width: '78%' }} /></div><span>Battery 78%</span></div>
      </div>
    );
  if (i === 1)
    return (
      <div className="v-card v-detect">
        <div className="v-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" /><circle className="v-ring-fg" cx="60" cy="60" r="52" /></svg><b>3</b><span>seconds</span></div>
        <div>
          <div className="v-tag bad">Fall detected</div>
          <p className="v-big">Vest buzzer sounding</p>
          <p className="v-note">Fall model confidence <b>0.93</b>. Short press the button now to cancel, otherwise the alert is sent.</p>
        </div>
      </div>
    );
  if (i === 2)
    return (
      <div className="v-phone">
        <div className="v-notch" />
        <div className="v-modal">
          <div className="v-icon">⚠</div>
          <b>Fall detected</b>
          <div className="v-advice"><span>WHAT TO DO</span>Stay still if you are hurt. Help is being sent.</div>
          <small>📍 Your location was sent (±6 m)</small>
          <div className="v-wait">… Waiting for your supervisor</div>
          <div className="v-btn">I’m OK, false alarm</div>
        </div>
      </div>
    );
  return (
    <div className="v-card v-dash">
      <div className="v-head">Supervisor dashboard<span className="v-sub">Amro</span></div>
      <div className="v-map">
        <span className="v-zone">Crane lift area</span>
        <span className="v-pin" />
        <span className="v-w" style={{ left: '22%', top: '30%' }}>AK</span>
        <span className="v-w" style={{ left: '70%', top: '64%' }}>SR</span>
      </div>
      <div className="v-alert">
        <div><b>Omar Hassan</b> · Fall detected<br /><small>12:41 · 📍 location attached</small></div>
        <span className="v-ack">Acknowledged</span>
      </div>
      <div className="v-toast">✓ Phone: “Amro has seen your alert. Help is coming.”</div>
    </div>
  );
}

function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const rail = useRef<HTMLElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const steps = [...el.querySelectorAll<HTMLElement>('.how-step')];
      const mid = innerHeight * 0.5;
      let best = 0, bestD = Infinity;
      steps.forEach((s, i) => {
        const r = s.getBoundingClientRect();
        const dist = Math.abs(r.top + r.height / 2 - mid);
        if (dist < bestD) { bestD = dist; best = i; }
      });
      setActive(best);
      const r = el.getBoundingClientRect();
      // follows the scroll step by step, with a short ease so it is only slightly softened
      if (rail.current) rail.current.style.transform = `scaleY(${Math.max(0, Math.min(1, (mid - r.top) / r.height))})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section id="how" className="section section-alt how">
      <div className="wrap">
        <span className="eyebrow" data-reveal>How it works</span>
        <h2 className="section-title" data-reveal style={d(1)}>From the sensor to the supervisor</h2>
        <div className="how-grid" ref={ref}>
          <div className="how-steps">
            <div className="how-rail"><i ref={rail} style={{ transform: 'scaleY(0)' }} /></div>
            {STEPS.map((s, i) => (
              <div key={s.n} className={`how-step${i === active ? ' on' : ''}`}>
                <div className="sn">{s.n}</div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <div className="how-vis-mobile"><Visual i={i} /></div>
              </div>
            ))}
          </div>
          <div className="how-sticky">
            <div className="how-stage">
              {STEPS.map((s, i) => (
                <div key={s.n} className={`how-panel${i === active ? ' on' : i < active ? ' past' : ''}`} aria-hidden={i !== active}>
                  <Visual i={i} />
                </div>
              ))}
            </div>
            <div className="how-count"><b>{STEPS[active].n}</b> / 04 · {STEPS[active].title}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Landing({ onSignIn, onAsk }: { onSignIn: () => void; onAsk: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useSmoothScroll();

  // '#app' shows the worker app page; any other link goes back to the homepage (and its section)
  const [page, setPage] = useState<'home' | 'app'>(() => (location.hash === '#app' ? 'app' : 'home'));
  useEffect(() => {
    const onHash = () => {
      const next = location.hash === '#app' ? 'app' : 'home';
      setPage(next);
      if (next === 'app' || !location.hash) scrollTo(0, 0);
      else requestAnimationFrame(() => document.querySelector(location.hash)?.scrollIntoView());
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useReveal(root, [page]);

  return (
    <div className="landing" ref={root}>
      <nav className="topnav">
        <div className="wrap topnav-in">
          <div className="brand"><img className="brand-mark" src={logoMark} alt="" /><span className="brand-word">VITAGUARD</span></div>
          <div className="nav-links">
            <a href="#about">About</a>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#status">Status</a>
            <a href="#app" className={page === 'app' ? 'nav-on' : ''}>App</a>
            <button className="btn-outline" onClick={onSignIn}>Log in</button>
          </div>
        </div>
      </nav>

      {page === 'app' ? <AppPage onSignIn={onSignIn} /> : (<>
      <section className="hero-band grid-bg">
        <div className="wrap hero">
          <div className="hero-text">
            <div className="crumbs" data-reveal style={d(0)}><span>Industrial safety</span> / <span>Wearables</span> / <span className="cur">VitaGuard</span></div>
            <h1 data-reveal style={d(1)}>An <em className="it-b">intelligent safety vest</em> powered by <span className="hl">solar energy harvesting</span>.</h1>
            <p className="lead" data-reveal style={d(2)}>
              Built for high-risk environments such as construction sites, manufacturing facilities and power plants.
              VitaGuard detects falls, abnormal vital signs, heat stress and poor air quality, and alerts
              supervisors in real time.
            </p>
            <div className="hero-cta" data-reveal style={d(3)}>
              <button className="btn-vest big" onClick={onSignIn}>Open supervisor dashboard <span aria-hidden>→</span></button>
              <a className="text-link" href="#status">Project status →</a>
            </div>
          </div>

          <div className="hero-card" data-reveal style={d(3)}>
            <span className="plus" aria-hidden />
            <div className="hc-title">Powered by</div>
            <ol className="power">
              {POWER.map((p, i) => (
                <li key={p.k} className={i < 1 ? 'src' : ''}>
                  <span className="pdot" aria-hidden />
                  <div>
                    <strong>{p.k}</strong>
                    <span>{p.v}</span>
                  </div>
                </li>
              ))}
            </ol>
            <p className="hc-foot">Fewer recharges, longer use.</p>
          </div>
        </div>
      </section>

      <section id="about" className="about" style={{ backgroundImage: `url(${aboutBg})` }}>
        <div className="wrap">
          <div className="about-text" data-reveal>
            <span className="eyebrow">About VitaGuard</span>
            <h2>Protective equipment that can call for help.</h2>
            <p>
              Falls and other hazardous events remain leading causes of workplace injury, yet traditional protective
              equipment offers no real-time monitoring. Existing smart safety systems depend on batteries that need
              frequent charging, which limits their use in remote or harsh environments. VitaGuard addresses both.
            </p>
            <ul className="about-points">
              <li><strong>Solar energy harvesting</strong><span>Rigid solar panels recharge the vest’s battery</span></li>
              <li><strong>Vest + upper-arm band</strong><span>Motion and air sensing in the vest, vital signs on the arm</span></li>
              <li><strong>Worker app + supervisor dashboard</strong><span>Alerts reach the supervisor in real time, with the worker’s location</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section id="features" className="section">
        <div className="wrap">
          <span className="eyebrow" data-reveal>Features</span>
          <h2 className="section-title" data-reveal style={d(1)}>What VitaGuard does</h2>
          <div className="features">
            {FEATURES.map((f, i) => (
              <div key={f.title} className="feature" data-reveal style={d(i % 3)}>
                <div className="ficon" aria-hidden>{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <HowItWorks />

      <section id="status" className="section">
        <div className="wrap">
          <span className="eyebrow" data-reveal>Project status</span>
          <h2 className="section-title" data-reveal style={d(1)}>Built and now in testing</h2>
          <p className="status-lead" data-reveal style={d(2)}>
            The worker app and supervisor website are essentially complete and the hardware is fully assembled.
            We are now testing the complete system.
          </p>
          <ol className="timeline">
            {TIMELINE.map((t, i) => (
              <li key={t.k} className={`tl-${t.state}`} data-reveal style={d(i)}>
                <span className="tl-dot" aria-hidden>{t.state === 'done' ? '✓' : ''}</span>
                <strong>{t.k}</strong>
                <span>{t.v}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      </>)}

      <SiteFooter mode="public" onSignIn={onSignIn} onAsk={onAsk} />
    </div>
  );
}
