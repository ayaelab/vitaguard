import logoMark from './assets/logo-mark.png';

// Full-width dark footer, used on the homepage and on every supervisor page
export default function SiteFooter(p:
  | { mode: 'public'; onSignIn: () => void; onAsk: () => void }
  | { mode: 'supervisor'; onAsk: () => void; onOverview: () => void; onReports: () => void; onSignOut: () => void }) {
  return (
    <footer className="site-foot grid-dark">
      <div className="wrap">
        <div className="foot-cta" data-reveal>
          {p.mode === 'public' ? (
            <>
              <div>
                <h2>Supervisors</h2>
                <p>Log in to see live worker status, alerts, locations and history for your site.</p>
              </div>
              <button className="btn-vest big" onClick={p.onSignIn}>Log in <span aria-hidden>→</span></button>
            </>
          ) : (
            <>
              <div>
                <h2>Questions about your site?</h2>
                <p>Ask VitaGuard answers from the last 30 days and what is happening right now.</p>
              </div>
              <button className="btn-vest big" onClick={p.onAsk}>Ask VitaGuard <span aria-hidden>→</span></button>
            </>
          )}
        </div>
        <div className="foot-grid">
          <div className="foot-brand">
            <div className="foot-logo"><img src={logoMark} alt="" /><span>VITAGUARD</span></div>
            <p>An intelligent safety vest powered by solar energy harvesting. It detects falls, abnormal vital signs, heat stress and poor air quality, and alerts supervisors in real time.</p>
          </div>
          {p.mode === 'public' ? (
            <div>
              <h4>Project</h4>
              <a href="#about">About</a>
              <a href="#features">Features</a>
              <a href="#how">How it works</a>
              <a href="#status">Project status</a>
            </div>
          ) : (
            <div>
              <h4>Dashboard</h4>
              <button className="foot-link" onClick={p.onOverview}>Site overview</button>
              <button className="foot-link" onClick={p.onReports}>Reports</button>
              <button className="foot-link" onClick={p.onAsk}>Ask VitaGuard</button>
            </div>
          )}
          <div>
            <h4>System</h4>
            <span>Smart vest + arm band</span>
            <span>Worker phone app</span>
            <span>Supervisor dashboard</span>
            <span>Solar energy harvesting</span>
          </div>
          {p.mode === 'public' ? (
            <div>
              <h4>Supervisors</h4>
              <button className="foot-link" onClick={p.onSignIn}>Log in</button>
              <button className="foot-link" onClick={p.onAsk}>Ask VitaGuard</button>
            </div>
          ) : (
            <div>
              <h4>Account</h4>
              <button className="foot-link" onClick={p.onSignOut}>Sign out</button>
            </div>
          )}
        </div>
        <div className="foot-bottom">
          <span>VitaGuard · Capstone engineering project</span>
          <span>Presented at WorldCUR 2027</span>
        </div>
      </div>
    </footer>
  );
}
