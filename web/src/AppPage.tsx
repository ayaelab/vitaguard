import { useEffect, useRef } from 'react';

const APP_FEATURES = [
  { t: 'Status in plain language', d: 'Green, yellow and red cards for heart rate, blood oxygen, heat and air, with a short tip when you tap them.' },
  { t: 'Alerts with advice', d: 'If the vest detects a fall, heat stress or bad air, the app tells you what to do and shows when your supervisor has seen it.' },
  { t: 'SOS from your phone', d: 'Hold the SOS button to call for help. The vest buzzer sounds too, and the vest button can cancel it.' },
  { t: 'False alarm in one tap', d: '“I’m OK, false alarm” cancels the alert and stops the buzzer. You can also just silence the vest.' },
  { t: 'Location and danger zones', d: 'Your location is sent with every alert, and the app warns you when you walk into a danger zone.' },
  { t: 'OK to return to work', d: 'After heat or heart-rate alerts, the app tells you when your readings have been normal long enough to go back.' },
];

const STEPS = [
  { t: 'Get your worker ID and PIN', d: 'Your supervisor adds you on the VitaGuard dashboard and gives you a worker ID (for example W01) and a 6-digit PIN.' },
  { t: 'Install the app', d: 'During the pilot, the VitaGuard team installs the app on your iPhone. App Store and Google Play releases are planned.' },
  { t: 'Sign in and pair your vest', d: 'Turn on Bluetooth and location, sign in once, and the app finds your vest by itself. You stay signed in until you sign out.' },
];

const MARQUEE = ['Fall detection', 'Heat stress', 'Heart rate', 'Blood oxygen', 'Air quality', 'SOS', 'Danger zones', 'Solar powered'];

// Buttons that lean towards the cursor a little (off for touch screens and reduced motion)
function useMagnet() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return;
    const els = [...root.querySelectorAll<HTMLElement>('.magnet')];
    const offs = els.map((el) => {
      const move = (e: MouseEvent) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
        el.style.transform = `translate(${x * 0.25}px, ${y * 0.3}px)`;
      };
      const leave = () => { el.style.transform = ''; };
      el.addEventListener('mousemove', move);
      el.addEventListener('mouseleave', leave);
      return () => { el.removeEventListener('mousemove', move); el.removeEventListener('mouseleave', leave); };
    });
    return () => offs.forEach((f) => f());
  }, []);
  return ref;
}

function PhoneMock() {
  return (
    <div className="ap-phone" aria-hidden>
      <div className="ap-notch" />
      <div className="ap-screen">
        <div className="ap-top"><b>Hi, Omar</b><span><i />Vest connected</span></div>
        <div className="ap-tiles">
          <div className="ap-tile ok"><span>Heart rate</span><b>88</b><em>Normal</em></div>
          <div className="ap-tile ok"><span>Blood oxygen</span><b>97%</b><em>Normal</em></div>
          <div className="ap-tile warn"><span>Feels like</span><b>34°</b><em>Hot</em></div>
          <div className="ap-tile ok"><span>Air quality</span><b>Good</b><em>Clean air</em></div>
          <div className="ap-tile ok"><span>Skin temp</span><b>35.2°</b><em>Normal</em></div>
          <div className="ap-tile ok"><span>Battery</span><b>78%</b><em>Charging</em></div>
        </div>
        <div className="ap-sos">Hold for SOS</div>
        <div className="ap-tabs"><i className="on" /><i /><i /><i /><i /></div>
      </div>
    </div>
  );
}

export default function AppPage({ onSignIn }: { onSignIn: () => void }) {
  const magnets = useMagnet();
  return (
    <>
      <section className="hero-band grid-bg ap-hero">
        <div className="wrap ap-hero-in">
          <div>
            <div className="crumbs" data-reveal><span>VitaGuard</span> / <span className="cur">Worker app</span></div>
            <h1 data-reveal style={{ '--d': '90ms' } as React.CSSProperties}>The VitaGuard <span className="hl">worker app</span>.</h1>
            <p className="lead" data-reveal style={{ '--d': '180ms' } as React.CSSProperties}>
              The app connects to your vest over Bluetooth, shows how you are doing in plain language, and gets help to you fast when something goes wrong.
            </p>
            <div className="ap-stores" data-reveal style={{ '--d': '270ms' } as React.CSSProperties}>
              <span className="ap-store">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.04 2.26-.79 3.59-.76 1.56.04 2.87.67 3.55 1.76-3.13 1.77-2.62 5.92.35 7.14-.65 1.58-1.57 3.1-2.57 4.03zm-3.21-14.7c-.55 1.4-1.89 2.37-3.25 2.28.09-1.5 1.05-2.82 2.38-3.4 1.25-.57 2.66-.41 3.25.04-.15.35-.26.72-.38 1.08z" /></svg>
                <span><small>iPhone</small>Pilot install</span>
              </span>
              <span className="ap-store soon">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M17.52 15.34a1 1 0 110-2 1 1 0 010 2m-11.04 0a1 1 0 110-2 1 1 0 010 2m11.4-6.02l2-3.46a.42.42 0 00-.73-.42l-2.02 3.5A12.4 12.4 0 0012 7.85c-1.85 0-3.59.39-5.14 1.1L4.84 5.45a.42.42 0 00-.72.42l2 3.46C2.69 11.19.34 14.66 0 18.76h24c-.34-4.1-2.69-7.57-6.12-9.44" /></svg>
                <span><small>Android</small>Coming soon</span>
              </span>
            </div>
            <p className="small muted ap-note" data-reveal>Not on the App Store yet: during testing the team installs the app for each worker.</p>
          </div>
          <div className="ap-phone-wrap" data-reveal style={{ '--d': '200ms' } as React.CSSProperties}><PhoneMock /></div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow" data-reveal>In the app</span>
          <h2 className="section-title" data-reveal>Made for the worker wearing the vest</h2>
          <div className="features">
            {APP_FEATURES.map((f, i) => (
              <div key={f.t} className="feature" data-reveal style={{ '--d': `${(i % 3) * 90}ms` } as React.CSSProperties}>
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="wrap">
          <span className="eyebrow" data-reveal>Getting started</span>
          <h2 className="section-title" data-reveal>Three steps to get set up</h2>
          <ol className="ap-steps">
            {STEPS.map((s, i) => (
              <li key={s.t} data-reveal style={{ '--d': `${i * 90}ms` } as React.CSSProperties}>
                <span className="ap-n">{i + 1}</span>
                <div><h3>{s.t}</h3><p>{s.d}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="ap-cine" ref={magnets}>
        <div className="ap-marquee" aria-hidden>
          <div className="ap-marquee-track">
            {[0, 1].map((k) => (
              <span key={k}>{MARQUEE.map((m) => <span key={m}>{m}<i>✦</i></span>)}</span>
            ))}
          </div>
        </div>
        <div className="wrap ap-cine-in">
          <h2 data-reveal>Ready to start?</h2>
          <p data-reveal>Supervisors add workers from the dashboard. Workers sign in on the app with their ID and PIN.</p>
          <div className="ap-pills" data-reveal>
            <button className="ap-pill magnet primary" onClick={onSignIn}>Supervisor log in</button>
            <a className="ap-pill magnet" href="#features">What the vest detects</a>
            <a className="ap-pill magnet" href="#how">How it works</a>
          </div>
        </div>
        <div className="ap-giant" aria-hidden>VITAGUARD</div>
        <button className="ap-top-btn magnet" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 11l7-7 7 7M12 4v16" /></svg>
        </button>
      </section>
    </>
  );
}
