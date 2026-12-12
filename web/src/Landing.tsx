import { useEffect, useRef } from 'react';
import aboutBg from './assets/about-bg.jpg';
import logoMark from './assets/logo-mark.png';

const FEATURES = [
  { icon: '⤓', title: 'Fall detection', text: 'An accelerometer in the vest feeds threshold-based fall detection on the ESP32-S3 microcontroller.' },
  { icon: '♥', title: 'Vital signs', text: 'An upper-arm band measures heart rate, blood oxygen and skin temperature, keeping reliable skin contact.' },
  { icon: '☀', title: 'Heat stress', text: 'Skin temperature, heart rate and surrounding conditions are checked together to flag heat stress.' },
  { icon: '≋', title: 'Air quality', text: 'A gas sensor in the vest detects poor air quality around the worker.' },
  { icon: '!', title: 'Wireless alerts', text: 'When a fall, abnormal vital signs, heat stress or poor air quality is detected, supervisors are alerted wirelessly.' },
  { icon: '✕', title: 'False-alarm button', text: 'A pushbutton on the vest lets the worker cancel a false alarm.' },
];

const STEPS = [
  { n: '01', title: 'Sense', text: 'The vest’s accelerometer and gas sensor, and the arm band’s heart-rate, SpO₂ and skin-temperature sensors, take readings.' },
  { n: '02', title: 'Detect', text: 'The ESP32-S3 checks readings against thresholds for falls, abnormal vitals, heat stress and air quality.' },
  { n: '03', title: 'Alert', text: 'Alerts are sent wirelessly through the worker’s phone. The worker can cancel a false alarm with the pushbutton.' },
  { n: '04', title: 'Respond', text: 'Supervisors see every worker’s status, live alerts and history on the dashboard.' },
];

const POWER = [
  { k: 'TEGs', v: 'Body heat' },
  { k: 'Solar panels', v: 'Sunlight' },
  { k: 'Boost charger', v: 'Charges the battery' },
  { k: 'Lithium battery', v: 'Runs the vest' },
];

const d = (i: number) => ({ '--d': `${i * 90}ms` }) as React.CSSProperties;

export default function Landing({ onSignIn }: { onSignIn: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || !('IntersectionObserver' in window)) return;
    el.classList.add('reveal-on');
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
    );
    el.querySelectorAll('[data-reveal]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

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
            <button className="btn-outline" onClick={onSignIn}>Log in</button>
          </div>
        </div>
      </nav>

      <section className="hero-band grid-bg">
        <div className="wrap hero">
          <div className="hero-text">
            <div className="crumbs" data-reveal style={d(0)}><span>Industrial safety</span> / <span>Wearables</span> / <span className="cur">VitaGuard</span></div>
            <h1 data-reveal style={d(1)}>An intelligent safety vest powered by <span className="hl">hybrid energy harvesting</span>.</h1>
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
                <li key={p.k} className={i < 2 ? 'src' : ''}>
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
              <li><strong>Hybrid energy harvesting</strong><span>Body heat and sunlight recharge the vest’s battery</span></li>
              <li><strong>Vest + upper-arm band</strong><span>Motion and air sensing in the vest, vital signs on the arm</span></li>
              <li><strong>Real-time alerts</strong><span>Supervisors are notified wirelessly when something goes wrong</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section id="features" className="section">
        <div className="wrap">
          <span className="eyebrow" data-reveal>Features</span>
          <h2 className="section-title" data-reveal style={d(1)}>What VitaGuard watches for</h2>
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

      <section id="how" className="section section-alt">
        <div className="wrap">
          <span className="eyebrow" data-reveal>How it works</span>
          <h2 className="section-title" data-reveal style={d(1)}>From the sensor to the supervisor</h2>
          <div className="steps">
            {STEPS.map((s, i) => (
              <div key={s.n} className="step" data-reveal style={d(i)}>
                <div className="sn">{s.n}</div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="status" className="section">
        <div className="wrap">
          <span className="eyebrow" data-reveal>Project status</span>
          <h2 className="section-title" data-reveal style={d(1)}>Currently at the prototype stage</h2>
          <div className="status-grid">
            <div className="status-col" data-reveal>
              <div className="status-tag done">Tested so far</div>
              <ul>
                <li>Sensor readings on early hardware</li>
                <li>Threshold-based fall detection on early hardware</li>
              </ul>
            </div>
            <div className="status-col" data-reveal style={d(1)}>
              <div className="status-tag next">Next steps</div>
              <ul>
                <li>Testing in simulated work scenarios</li>
                <li>Report detection accuracy and false-alarm rate</li>
                <li>Measure harvested energy and battery-life improvement</li>
                <li>Integrate a TinyML model to further reduce false alarms</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap">
        <div className="cta-band grid-dark" data-reveal>
          <div>
            <h2>Supervisors</h2>
            <p>Log in to see live worker status, alerts and history for your site.</p>
          </div>
          <button className="btn-vest big" onClick={onSignIn}>Log in <span aria-hidden>→</span></button>
        </div>
      </section>

      <footer className="foot"><img src={logoMark} alt="" className="foot-mark" />VitaGuard · Capstone engineering project</footer>
    </div>
  );
}
