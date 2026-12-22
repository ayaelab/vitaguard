import { useEffect, useMemo, useState } from 'react';
import type { Auth, User } from 'firebase/auth';
import { firebaseConfig } from './config';
import { createDemoSource } from './demoSource';
import Dashboard from './Dashboard';
import Landing from './Landing';
import ChatWidget from './ChatWidget';
import loginBg from './assets/login-bg.jpg';
import logoFull from './assets/logo-full.png';
import type { Source } from './types';

const demo = !firebaseConfig.apiKey || new URLSearchParams(location.search).has('demo');

// Demo-mode supervisor account
const DEMO_USER = { email: 'amro@vitaguard.com', password: 'vitaguard123', name: 'Amro' };

type SignIn = (email: string, password: string) => Promise<void>;

const nameFrom = (u: User) => {
  if (u.displayName) return u.displayName;
  const n = (u.email ?? 'Supervisor').split('@')[0];
  return n.charAt(0).toUpperCase() + n.slice(1);
};

export default function App() {
  return demo ? <DemoApp /> : <FirebaseApp />;
}

function DemoApp() {
  const source = useMemo(createDemoSource, []);
  const [name, setName] = useState<string | null>(null);
  const signIn: SignIn = async (email, pw) => {
    if (email.trim().toLowerCase() !== DEMO_USER.email || pw !== DEMO_USER.password) throw new Error();
    setName(DEMO_USER.name);
  };
  if (!name) return <Public signIn={signIn} hint={DEMO_USER} source={source} />;
  return <Dashboard source={source} supervisor={name} onSignOut={() => setName(null)} />;
}

function FirebaseApp() {
  const [fb, setFb] = useState<{ source: Source; auth: Auth } | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [allowed, setAllowed] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let unsub = () => {};
    Promise.all([import('./firebaseSource'), import('firebase/auth')]).then(([m, a]) => {
      setFb({ source: m.firebaseSource, auth: m.auth });
      unsub = a.onAuthStateChanged(m.auth, async (u) => {
        setAllowed(undefined);
        setUser(u);
        if (u) setAllowed(await m.isSupervisor(u.uid));
      });
    });
    return () => unsub();
  }, []);

  if (!fb || user === undefined) return <Boot />;
  if (!user) {
    const signIn: SignIn = async (email, pw) => {
      const { signInWithEmailAndPassword } = await import('firebase/auth');
      await signInWithEmailAndPassword(fb.auth, email, pw);
    };
    return <Public signIn={signIn} source={fb.source} />;
  }
  if (allowed === undefined) return <Boot label="Checking your account…" />;
  if (!allowed)
    return (
      <div className="center">
        <div className="login">
          <h2 style={{ margin: 0 }}>Supervisor access only</h2>
          <p className="muted">This account isn't set up as a supervisor. Workers sign in on the VitaGuard phone app.</p>
          <button onClick={() => import('firebase/auth').then((a) => a.signOut(fb.auth))}>Sign out</button>
        </div>
      </div>
    );
  return (
    <Dashboard
      source={fb.source}
      supervisor={nameFrom(user)}
      onSignOut={() => import('firebase/auth').then((a) => a.signOut(fb.auth))}
    />
  );
}

function Public({ signIn, hint, source }: { signIn: SignIn; hint?: { email: string; password: string }; source: Source }) {
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState(false);
  return (
    <>
      <Landing onSignIn={() => setOpen(true)} onAsk={() => setChat(true)} />
      <ChatWidget mode="public" open={chat} onOpen={() => setChat(true)} onClose={() => setChat(false)} source={source} onSignIn={() => setOpen(true)} />
      {open && <Login signIn={signIn} hint={hint} onClose={() => setOpen(false)} />}
    </>
  );
}

function Login({ signIn, hint, onClose }: { signIn: SignIn; hint?: { email: string; password: string }; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await signIn(email, pw);
    } catch {
      setErr('Wrong email or password');
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="signin" role="dialog" aria-label="Supervisor sign-in">
        <button type="button" className="signin-x" aria-label="Close" onClick={onClose}>×</button>
        <div className="signin-art" style={{ backgroundImage: `url(${loginBg})` }}>
          <div className="signin-brand">
            <img src={logoFull} alt="VitaGuard" />
            <p>Smart safety vests for high-risk work sites.</p>
          </div>
          <ul className="signin-points">
            <li><i />Live worker status and alerts</li>
            <li><i />Falls, heat stress and air quality</li>
            <li><i />Reports and Ask VitaGuard</li>
          </ul>
        </div>
        <form className="signin-form" onSubmit={submit}>
          <h2>Welcome back</h2>
          <p className="muted small">Sign in to the supervisor dashboard.</p>
          <label className="field"><span>Email</span><input type="email" placeholder="you@company.com" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label className="field"><span>Password</span><input type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
          {err && <p className="err">{err}</p>}
          <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          {hint && (
            <div className="hint">
              <div><strong>Demo account</strong>: Amro (supervisor)</div>
              <div>{hint.email} · {hint.password}</div>
              <button type="button" className="ghost small-btn" onClick={() => { setEmail(hint.email); setPw(hint.password); }}>
                Fill in demo login
              </button>
            </div>
          )}
          <p className="small muted signin-note">Workers sign in on the VitaGuard phone app.</p>
        </form>
      </div>
    </div>
  );
}

// Loading screen: logo and a moving line (same look as the one in index.html)
function Boot({ label }: { label?: string }) {
  return (
    <div className="boot" role="status" aria-label={label ?? 'Loading'}>
      <img src="./boot-logo.png" alt="VitaGuard" width="180" />
      <div className="boot-bar"><i /></div>
      {label && <p>{label}</p>}
    </div>
  );
}
