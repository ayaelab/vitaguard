import { useEffect, useRef, useState } from 'react';
import {
  Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { VestLink } from './src/ble';
import AskScreen from './src/AskScreen';
import { DemoLink } from './src/demo';
import {
  cancelAlert, cancelVestAlert, cloudEnabled, patchAlert, uploadAlert, uploadLocation, uploadReading, watchAlert, watchZones,
} from './src/cloud';
import { notify, setupNotifications } from './src/notify';
import { DEMO_PIN, onSession, signIn, signOut } from './src/auth';
import {
  airStatus, batteryStatus, CardStatus, feelsLikeStatus, heartStatus, Level, oxygenStatus, skinStatus,
} from './src/status';
import { currentFix, distanceM, lastFix, mapsLink, nearestZone, setLast, setOverride, startTracking } from './src/location';
import {
  DEMO_ACK_MS, DEMO_NO_MOTION_MS, DEMO_RECOVERY_MS, DEMO_SITE, DEMO_ZONES, LIMITS, NO_MOTION_MS, RECOVERY_MS,
  ZONE_EXIT_MARGIN_M, ZONE_MAX_ACCURACY_M,
} from './src/config';
import {
  ADVICE, ALERT_LABEL, AlertType, Fix, Link, LinkStatus, LoggedAlert, Reading, RECOVERABLE, VestAlert, VestCommand, Worker, Zone,
} from './src/types';

const noBle = Platform.OS === 'web' || Constants.executionEnvironment === 'storeClient';
const C = { ok: '#0ca30c', warn: '#e09a00', bad: '#d03b3b', ink: '#0b0b0b', sub: '#52514e', bg: '#f4f3ef', card: '#fff' };

export default function App() {
  const [worker, setWorker] = useState<Worker | null | undefined>(undefined);

  useEffect(() => {
    setupNotifications();
    return onSession(setWorker);
  }, []);

  if (worker === undefined)
    return (
      <View style={[s.screen, { justifyContent: 'center' }]}>
        <Image source={require('./assets/logo-full.png')} style={s.setupLogo} resizeMode="contain" />
      </View>
    );
  if (!worker) return <Login />;
  return <Main key={worker.id} worker={worker} onSignOut={() => signOut()} />;
}

function Login() {
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr('');
    setBusy(true);
    try {
      await signIn(id, pin);
    } catch (e: any) {
      setErr(e?.message ?? 'Could not sign in.');
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={s.loginWrap} keyboardShouldPersistTaps="handled">
      <StatusBar style="dark" />
      <Image source={require('./assets/logo-full.png')} style={s.setupLogo} resizeMode="contain" accessibilityLabel="VitaGuard" />
      <Text style={s.loginTitle}>Worker sign-in</Text>
      <Text style={[s.sub, { textAlign: 'center' }]}>Use the worker ID and PIN from your supervisor.</Text>
      <TextInput style={s.input} placeholder="Worker ID (e.g. W03)" value={id} onChangeText={setId} autoCapitalize="characters" autoCorrect={false} />
      <TextInput
        style={s.input}
        placeholder="6-digit PIN"
        value={pin}
        onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        onSubmitEditing={submit}
      />
      {!!err && <Text style={s.err}>{err}</Text>}
      <Pressable style={[s.btn, busy && { opacity: 0.5 }]} disabled={busy} onPress={submit}>
        <Text style={s.btnText}>{busy ? 'Signing in…' : 'Sign in'}</Text>
      </Pressable>
      <Text style={[s.sub, { textAlign: 'center', marginTop: 14 }]}>You'll stay signed in until you sign out from the menu.</Text>
      {!cloudEnabled && (
        <View style={s.hint}>
          <Text style={s.hintText}>
            <Text style={{ fontWeight: '800' }}>Demo mode</Text>: sign in as W01 to W05 with PIN {DEMO_PIN}.
          </Text>
          <Pressable onPress={() => { setId('W03'); setPin(DEMO_PIN); }}>
            <Text style={s.hintLink}>Fill in demo login</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

// In the browser preview, React Native's Modal covers the whole window; keep overlays inside the app instead
function Layer({ visible, children, onRequestClose }: { visible: boolean; children: React.ReactNode; onRequestClose?: () => void }) {
  if (Platform.OS !== 'web')
    return <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>{children}</Modal>;
  return visible ? <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>{children}</View> : null;
}

type Page = 'home' | 'alerts' | 'vest' | 'ask' | 'profile';
const PAGES: { key: Page; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', iconOn: 'home' },
  { key: 'alerts', label: 'Alerts', icon: 'notifications-outline', iconOn: 'notifications' },
  { key: 'vest', label: 'My vest', icon: 'shield-checkmark-outline', iconOn: 'shield-checkmark' },
  { key: 'ask', label: 'Ask', icon: 'sparkles-outline', iconOn: 'sparkles' },
  { key: 'profile', label: 'Profile', icon: 'person-circle-outline', iconOn: 'person-circle' },
];
const initials = (n: string) => n.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
const alertTitle = (a: { type: AlertType; zoneName?: string }) =>
  a.type === 'ZONE' && a.zoneName ? `Danger zone: ${a.zoneName}` : ALERT_LABEL[a.type];
const isOpenAlert = (a: LoggedAlert) => a.status === 'active' || a.status === 'acknowledged';

function Main({ worker, onSignOut }: { worker: Worker; onSignOut: () => void }) {
  const [page, setPage] = useState<Page>('home');
  const [confirmOut, setConfirmOut] = useState(false);
  const [reconnect, setReconnect] = useState(0);
  const [locStatus, setLocStatus] = useState<'pending' | 'on' | 'denied' | 'off'>('pending');
  const [fix, setFix] = useState<Fix | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const zonesRef = useRef<Zone[]>([]);
  const inZone = useRef(new Map<string, string>()); // zone id -> open alert doc id
  const fixRef = useRef<(f: Fix) => void>(() => {});
  const [mode, setMode] = useState<'vest' | 'demo'>(noBle ? 'demo' : 'vest');
  const [status, setStatus] = useState<LinkStatus>('idle');
  const [deviceName, setDeviceName] = useState<string>();
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState<Reading>();
  const [updatedAt, setUpdatedAt] = useState<number>();
  const [log, setLog] = useState<LoggedAlert[]>([]);
  const [popupId, setPopupId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const link = useRef<Link | null>(null);
  const vestDocs = useRef(new Map<number, string>());
  const phoneRef = useRef(0);
  const latest = useRef<Reading | undefined>(undefined);
  const logRef = useRef<LoggedAlert[]>([]);
  const modeRef = useRef(mode);
  const watches = useRef(new Map<string, () => void>());
  const calmSince = useRef(new Map<string, number>());
  const stillSince = useRef(new Map<string, number>());
  modeRef.current = mode;
  logRef.current = log;

  const isDemo = () => modeRef.current === 'demo';
  const popup = log.find((a) => a.docId === popupId) ?? null;

  const update = (docId: string, patch: Partial<LoggedAlert>) =>
    setLog((l) => l.map((a) => (a.docId === docId ? { ...a, ...patch } : a)));

  const vestRefOf = (docId: string) => [...vestDocs.current].find(([, d]) => d === docId)?.[0];
  const vestCmd = (cmd: VestCommand) => link.current?.send?.(cmd);
  // keep = only silence the buzzer; the alert stays open and the vest's cancel button still works
  const silenceVest = (docId: string, keep = false) => {
    const ref = vestRefOf(docId);
    if (ref !== undefined) vestCmd({ cmd: 'STOP', ref, ...(keep ? { keep: true } : {}) });
  };

  const stopWatching = (docId: string) => {
    silenceVest(docId); // alert is over: stop the vest buzzer too
    watches.current.get(docId)?.();
    watches.current.delete(docId);
    calmSince.current.delete(docId);
    stillSince.current.delete(docId);
  };

  const acknowledged = (docId: string, by: string) => {
    const a = logRef.current.find((x) => x.docId === docId);
    if (!a || a.status !== 'active') return;
    update(docId, { status: 'acknowledged', ackBy: by });
    notify('Help is coming', `${by} has seen your alert and is responding.`);
  };

  const markCancelled = (docId: string) => {
    stopWatching(docId);
    update(docId, { status: 'cancelled' });
    setPopupId((p) => (p === docId ? null : p));
    if (isDemo()) (link.current as DemoLink)?.calm?.();
  };

  const raise = (type: AlertType, source: 'vest' | 'phone', vestId?: number, extra: { zoneName?: string; zoneId?: string } = {}) => {
    // Attach the phone's position so the supervisor knows where to go
    const f = lastFix();
    const location = f && Date.now() - f.ts < 30_000 ? f : undefined;
    const docId = uploadAlert(worker, type, source, vestId, { ...extra, ...(location ? { location } : {}) });
    if (!location)
      currentFix().then((g) => {
        if (!g) return;
        patchAlert(docId, { location: g });
        update(docId, { location: g });
      });
    if (vestId !== undefined) vestDocs.current.set(vestId, docId);
    else if (type === 'SOS') {
      // SOS from the app: sound the vest buzzer too. App refs start at 10000 so they never clash with vest ids.
      const ref = 10_000 + (phoneRef.current++ % 50_000);
      vestDocs.current.set(ref, docId);
      vestCmd({ cmd: 'BUZZ', type: 'SOS', ref });
    }
    if (latest.current) uploadReading(worker, latest.current, true);
    const entry: LoggedAlert = { docId, type, at: Date.now(), source, status: 'active', zoneName: extra.zoneName, location };
    logRef.current = [entry, ...logRef.current];
    setLog((l) => [entry, ...l].slice(0, 30));
    setPopupId(docId);
    notify(alertTitle({ type, zoneName: extra.zoneName }), ADVICE[type] ?? `${worker.name} (${worker.id})`);

    // Follow the alert in the cloud so the worker sees when the supervisor responds
    watches.current.set(
      docId,
      watchAlert(docId, (d) => {
        if (d.status === 'acknowledged' && d.ackBy) acknowledged(docId, d.ackBy);
        if (d.status === 'resolved') {
          update(docId, { status: 'resolved' });
          stopWatching(docId);
        }
      }),
    );
    // Without a cloud connection, Demo mode simulates the supervisor responding
    if (!cloudEnabled && isDemo()) setTimeout(() => acknowledged(docId, 'Amro (demo)'), DEMO_ACK_MS);
    return docId;
  };

  // Danger zones: alert on entering, clear the alert automatically on leaving
  const checkZones = (f: Fix) => {
    for (const z of zonesRef.current) {
      const d = distanceM(f, z);
      const docId = inZone.current.get(z.id);
      if (!docId && d <= z.radius && f.acc <= ZONE_MAX_ACCURACY_M) {
        inZone.current.set(z.id, raise('ZONE', 'phone', undefined, { zoneName: z.name, zoneId: z.id }));
      } else if (docId && d > z.radius + ZONE_EXIT_MARGIN_M) {
        inZone.current.delete(z.id);
        const a = logRef.current.find((x) => x.docId === docId);
        if (a && isOpenAlert(a)) {
          stopWatching(docId);
          update(docId, { status: 'resolved', left: true });
          patchAlert(docId, { status: 'resolved', resolvedBy: 'auto', leftZoneAt: Date.now() });
          setPopupId((p) => (p === docId ? null : p));
          notify('You have left the danger zone', z.name);
        }
      }
    }
  };

  const handleFix = (f: Fix) => {
    setFix(f);
    uploadLocation(worker, f);
    checkZones(f);
  };
  fixRef.current = handleFix;

  const testZone = () => {
    const z = zonesRef.current[0];
    if (!z) return;
    setOverride({ lat: z.lat, lng: z.lng, acc: 5, ts: Date.now() }, 20_000);
    fixRef.current(lastFix()!);
    setTimeout(() => {
      const f = lastFix();
      if (f) fixRef.current(f);
    }, 20_500);
  };

  const onVestAlert = async (a: VestAlert) => {
    if (a.type !== 'CANCEL') return raise(a.type, 'vest', a.id);
    if (a.ref === undefined) return;
    const local = vestDocs.current.get(a.ref);
    if (local) {
      markCancelled(local);
      cancelAlert(local);
    } else {
      const id = await cancelVestAlert(worker, a.ref);
      if (id) markCancelled(id);
    }
  };

  // Runs on every reading: back-to-normal check and no-movement-after-fall check
  const checkOpenAlerts = (r: Reading) => {
    const now = Date.now();
    const recoveryMs = isDemo() ? DEMO_RECOVERY_MS : RECOVERY_MS;
    const noMotionMs = isDemo() ? DEMO_NO_MOTION_MS : NO_MOTION_MS;
    for (const a of logRef.current) {
      if (a.status !== 'active' && a.status !== 'acknowledged') continue;

      if (RECOVERABLE.includes(a.type)) {
        if (!isSafe(a.type, r)) calmSince.current.delete(a.docId);
        else {
          const since = calmSince.current.get(a.docId) ?? now;
          calmSince.current.set(a.docId, since);
          if (now - since >= recoveryMs) {
            stopWatching(a.docId);
            update(a.docId, { status: 'resolved', recovered: true });
            patchAlert(a.docId, { status: 'resolved', resolvedBy: 'auto', recoveredAt: now });
            setPopupId(a.docId);
            notify('OK to return to work', 'Your readings are back to normal.');
          }
        }
      }

      if (a.type === 'FALL' && !a.escalated) {
        const moving = r.mot === 1;
        if (moving) stillSince.current.delete(a.docId);
        else {
          // No motion data from the vest: treat "no response" as still
          const since = stillSince.current.get(a.docId) ?? (r.mot === 0 ? now : a.at);
          stillSince.current.set(a.docId, since);
          if (now - since >= noMotionMs) {
            const reason = r.mot === 0 ? 'No movement after fall' : 'No response after fall';
            update(a.docId, { escalated: true });
            patchAlert(a.docId, { escalated: true, escalation: reason, escalatedAt: now });
            setPopupId(a.docId);
            notify(`${reason}: escalated`, 'Your supervisor has been told this is urgent.');
          }
        }
      }
    }
  };

  useEffect(() => {
    const events = {
      status: (st: LinkStatus, name?: string) => {
        setStatus(st);
        if (name) setDeviceName(name);
        if (st === 'connected') setError(undefined);
      },
      reading: (r: Reading) => {
        latest.current = r;
        setReading(r);
        setUpdatedAt(Date.now());
        uploadReading(worker, r);
        checkOpenAlerts(r);
      },
      alert: onVestAlert,
      error: setError,
    };
    const l = mode === 'demo' ? new DemoLink(events) : new VestLink(events);
    link.current = l;
    l.start();
    return () => l.stop();
  }, [mode, reconnect]);

  useEffect(() => () => watches.current.forEach((u) => u()), []);

  // Phone GPS, while signed in and the app is open
  useEffect(() => {
    let stop = () => {};
    let alive = true;
    startTracking((f) => fixRef.current(f), setLocStatus).then((s) => (alive ? (stop = s) : s()));
    return () => {
      alive = false;
      stop();
    };
  }, []);

  useEffect(() => {
    if (cloudEnabled)
      return watchZones((z) => {
        zonesRef.current = z;
        setZones(z);
      });
    zonesRef.current = DEMO_ZONES;
    setZones(DEMO_ZONES);
  }, []);

  // Demo mode without GPS (e.g. the browser preview): walk around the demo site
  useEffect(() => {
    if (mode !== 'demo' || locStatus === 'on' || locStatus === 'pending') return;
    let p = { ...DEMO_SITE };
    const step = () => {
      p = {
        lat: p.lat + (DEMO_SITE.lat - p.lat) * 0.2 + (Math.random() - 0.5) * 0.00012,
        lng: p.lng + (DEMO_SITE.lng - p.lng) * 0.2 + (Math.random() - 0.5) * 0.00012,
      };
      setLast({ ...p, acc: 8, ts: Date.now() });
      fixRef.current(lastFix()!);
    };
    step();
    const t = setInterval(step, 4000);
    return () => clearInterval(t);
  }, [mode, locStatus]);

  const r = reading;
  // 0 from the vest means "no reading yet" (band not on the skin, SpO2 not measured), not a real value
  const hrSt = r && r.hr > 0 ? heartStatus(r.hr) : undefined;
  const spSt = r && r.spo2 > 0 ? oxygenStatus(r.spo2) : undefined;
  const skSt = r && skinStatus(r.skin);
  const hiSt = r && feelsLikeStatus(r.hi);
  const btSt = r && batteryStatus(r.bat);
  const air = r && airStatus(r.gas / 1000);

  const statusText =
    status === 'connected' ? `Connected · ${deviceName ?? ''}` :
    status === 'scanning' ? 'Searching for vest…' :
    status === 'connecting' ? 'Connecting…' :
    status === 'disconnected' ? 'Vest disconnected, reconnecting' : 'Not connected';

  const logNote = (a: LoggedAlert) =>
    a.status === 'cancelled' ? ' · false alarm' :
    a.recovered ? ' · back to normal' :
    a.left ? ' · left the zone' :
    a.status === 'resolved' ? ' · resolved' :
    a.escalated ? ' · escalated' :
    a.status === 'acknowledged' ? ` · seen by ${a.ackBy}` : ' · open';

  const openCount = log.filter(isOpenAlert).length;
  const simulated = mode === 'demo' && locStatus !== 'on' && locStatus !== 'pending';
  const locLabel =
    locStatus === 'on' ? `📍 Location shared${fix ? ` · ±${fix.acc} m` : ''}` :
    simulated ? '📍 Simulated location (demo)' :
    locStatus === 'pending' ? '📍 Finding your location…' : '📍 Location off. Allow it in Settings';
  const near = fix && zones.length ? nearestZone(fix, zones) : null;
  const connected = status === 'connected';
  const go = (p: Page) => setPage(p);

  const alertList = (items: LoggedAlert[]) =>
    items.map((a) => (
      <Pressable key={a.docId} style={s.logRow} onPress={() => setPopupId(a.docId)}>
        <Text style={[s.logType, a.status === 'cancelled' && s.struck]}>
          {a.escalated ? '▲ ' : ''}{alertTitle(a)}
        </Text>
        <Text style={s.sub}>
          {new Date(a.at).toLocaleTimeString()} · {a.source}{logNote(a)}
        </Text>
      </Pressable>
    ));

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      <View style={s.header}>
        <Image source={require('./assets/logo-mark.png')} style={s.headerMark} resizeMode="contain" />
        <Text style={s.headerWord}>VITAGUARD</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => go('vest')} style={s.connChip}>
          <View style={[s.dot, { backgroundColor: connected ? C.ok : C.warn }]} />
          <Text style={s.connText}>{connected ? (mode === 'demo' ? 'Demo' : 'Vest') : 'Offline'}</Text>
        </Pressable>
      </View>

      {page === 'ask' ? (
        <AskScreen
          embedded
          ctx={{ worker, reading: r, connected, mode, log, zoneName: near && near.d <= 0 ? near.zone.name : undefined, locationOn: locStatus === 'on' }}
          onClose={() => go('home')}
          onSOS={() => raise('SOS', 'phone')}
        />
      ) : (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
        {page === 'home' && (
          <>
            <Text style={s.pageTitle}>Hi, {worker.name.split(' ')[0]}</Text>
            <Text style={s.sub}>{worker.id} · {connected ? 'Your vest is sending readings' : statusText}</Text>
            <Pressable onPress={() => go('vest')} style={[s.locChip, (locStatus === 'denied' || locStatus === 'off') && !simulated && s.locChipOff]}>
              <Text style={s.locText}>{locLabel}</Text>
            </Pressable>
            {openCount > 0 && (
              <Pressable style={s.openBanner} onPress={() => go('alerts')}>
                <Text style={s.openBannerText}>⚠ {openCount} open alert{openCount > 1 ? 's' : ''}. Tap to view</Text>
              </Pressable>
            )}
            <Text style={[s.sub, { marginTop: 14 }]}>Tap a card to see what it means.</Text>
            <View style={s.grid}>
              <Card label="Heart rate" value={r?.hr || undefined} unit="bpm" status={hrSt} />
              <Card label="Blood oxygen" value={r?.spo2 || undefined} unit="%" status={spSt} />
              <Card label="Feels like" value={r ? Math.round(r.hi) : undefined} unit="°C" status={hiSt} />
              <Card label="Skin temperature" value={r?.skin} unit="°C" status={skSt} />
              <Card label="Air quality" value={air?.word} status={air} detail={r ? `Sensor ${(r.gas / 1000).toFixed(0)} kΩ` : undefined} />
              <Card label="Vest battery" value={r?.bat} unit="%" status={btSt} />
              <Card label="Air temperature" value={r?.air} unit="°C" />
              <Card label="Humidity" value={r?.hum} unit="%" />
            </View>
            <Pressable style={s.sos} onLongPress={() => raise('SOS', 'phone')} delayLongPress={1000}>
              <Text style={s.sosText}>SOS</Text>
              <Text style={s.sosSub}>Hold for 1 second</Text>
            </Pressable>
            {mode === 'demo' && (
              <View style={s.demoGrid}>
                {(['FALL', 'HEAT', 'AIR'] as const).map((t) => (
                  <Pressable key={t} style={s.demoBtn} onPress={() => (link.current as DemoLink).fire(t)}>
                    <Text style={s.demoText}>Test {ALERT_LABEL[t].toLowerCase()}</Text>
                  </Pressable>
                ))}
                <Pressable style={[s.demoBtn, !zones.length && { opacity: 0.4 }]} disabled={!zones.length} onPress={testZone}>
                  <Text style={s.demoText}>{zones.length ? 'Test danger zone' : 'No zones yet'}</Text>
                </Pressable>
              </View>
            )}
          </>
        )}

        {page === 'alerts' && (
          <>
            <Text style={s.pageTitle}>Alerts</Text>
            <Text style={s.sub}>Tap an alert to see what to do or to cancel a false alarm.</Text>
            {openCount > 0 && <Text style={s.section}>Open</Text>}
            {alertList(log.filter(isOpenAlert))}
            <Text style={s.section}>History</Text>
            {log.filter((a) => !isOpenAlert(a)).length === 0 && <Text style={s.sub}>No past alerts this session.</Text>}
            {alertList(log.filter((a) => !isOpenAlert(a)))}
          </>
        )}

        {page === 'vest' && (
          <>
            <Text style={s.pageTitle}>My vest</Text>
            <View style={[s.pill, { borderColor: connected ? C.ok : C.warn }]}>
              <View style={[s.dot, { backgroundColor: connected ? C.ok : C.warn }]} />
              <Text style={s.pillText}>{statusText}</Text>
            </View>
            {error && <Text style={[s.sub, { color: C.bad, marginTop: 6 }]}>{error}</Text>}
            <Text style={s.section}>Connection</Text>
            <View style={s.toggleWide}>
              {(['vest', 'demo'] as const).map((m) => (
                <Pressable key={m} onPress={() => setMode(m)} style={[s.togWide, mode === m && s.togOn]}>
                  <Text style={[s.togText, mode === m && { color: '#fff' }]}>{m === 'vest' ? 'Real vest (Bluetooth)' : 'Demo vest'}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={s.ghostBtn} onPress={() => setReconnect((n) => n + 1)}>
              <Text style={s.ghostText}>Reconnect</Text>
            </Pressable>
            <Text style={[s.sub, { marginTop: 8 }]}>
              Cloud: {cloudEnabled ? 'on' : 'off (add Firebase config)'}
              {updatedAt ? ` · last reading ${new Date(updatedAt).toLocaleTimeString()}` : ''}
            </Text>
            <Pressable style={s.askBtn} onPress={() => setGuideOpen(true)} accessibilityRole="button">
              <View style={s.askIcon}><Ionicons name="book" size={18} color={C.ink} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.askTitle}>Safety guide</Text>
                <Text style={s.askSub}>What to do when VitaGuard alerts you</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.sub} />
            </Pressable>
            <Text style={s.section}>Location</Text>
            <View style={s.guideCard}>
              <Text style={s.guideTitle}>{locLabel}</Text>
              {fix ? (
                <>
                  <Text style={s.guideText}>{fix.lat.toFixed(5)}, {fix.lng.toFixed(5)} · updated {new Date(fix.ts).toLocaleTimeString()}</Text>
                  {near && (
                    <Text style={[s.guideText, near.d <= 0 && { color: C.bad, fontWeight: '700' }]}>
                      {near.d <= 0 ? `Inside danger zone: ${near.zone.name}` : `Nearest danger zone: ${near.zone.name}, ${Math.round(near.d)} m away`}
                    </Text>
                  )}
                  <Pressable onPress={() => Linking.openURL(mapsLink(fix))}>
                    <Text style={s.hintLink}>Open in Maps</Text>
                  </Pressable>
                </>
              ) : (
                <Text style={s.guideText}>No position yet.</Text>
              )}
              <Text style={[s.guideText, { marginTop: 6 }]}>{zones.length} danger zone{zones.length === 1 ? '' : 's'} on this site.</Text>
            </View>
            <Text style={s.section}>Power</Text>
            <View style={s.grid}>
              <Card label="Vest battery" value={r?.bat} unit="%" status={btSt} />
              <Card label="Solar power" value={r?.sol} unit="mW" />
            </View>
            <Text style={s.sub}>The vest's solar panels recharge its battery so it needs charging less often.</Text>
          </>
        )}


        {page === 'profile' && (
          <>
            <Text style={s.pageTitle}>Profile</Text>
            <View style={s.profileCard}>
              <View style={s.avatarBig}><Text style={s.avatarBigText}>{initials(worker.name)}</Text></View>
              <Text style={s.profileName}>{worker.name}</Text>
              <Text style={s.sub}>Worker {worker.id}</Text>
            </View>
            <View style={s.infoRow}><Text style={s.sub}>Sign-in</Text><Text style={s.infoVal}>{cloudEnabled ? 'Worker ID + PIN' : 'Demo account'}</Text></View>
            <View style={s.infoRow}><Text style={s.sub}>Cloud sync</Text><Text style={s.infoVal}>{cloudEnabled ? 'On' : 'Off'}</Text></View>
            <View style={s.infoRow}><Text style={s.sub}>Location sharing</Text><Text style={s.infoVal}>{locStatus === 'on' ? 'On' : simulated ? 'Simulated' : 'Off'}</Text></View>
            <Text style={[s.sub, { marginTop: 10, lineHeight: 19 }]}>Your location is shared with your supervisor only while you are signed in and the app is open. It is used to find you during an alert and to warn you about danger zones.</Text>
            <View style={s.infoRow}><Text style={s.sub}>App version</Text><Text style={s.infoVal}>{Constants.expoConfig?.version ?? '1.0.0'}</Text></View>
            <Pressable style={[s.ghostBtn, { borderColor: C.bad, marginTop: 20 }]} onPress={() => setConfirmOut(true)}>
              <Text style={[s.ghostText, { color: C.bad }]}>Sign out</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      )}

      <View style={s.tabBar} accessibilityRole="tablist">
        {PAGES.map((p) => {
          const on = page === p.key;
          return (
            <Pressable key={p.key} style={s.tab} onPress={() => go(p.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={p.label}>
              <View>
                <Ionicons name={on ? p.iconOn : p.icon} size={24} color={on ? '#0B38A9' : '#6b6a66'} />
                {p.key === 'alerts' && openCount > 0 && (
                  <View style={s.tabBadge}><Text style={s.badgeText}>{openCount}</Text></View>
                )}
              </View>
              <Text style={[s.tabLabel, on && s.tabLabelOn]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.stripe} />

      <Layer visible={guideOpen} onRequestClose={() => setGuideOpen(false)}>
        <View style={s.guideSheet}>
          <View style={s.guideHead}>
            <Text style={[s.pageTitle, { flex: 1, marginTop: 0 }]}>Safety guide</Text>
            <Pressable onPress={() => setGuideOpen(false)} hitSlop={12} accessibilityLabel="Close"><Ionicons name="close" size={26} color={C.sub} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>
            <Text style={s.sub}>What to do when VitaGuard alerts you.</Text>
            {(Object.keys(ADVICE) as AlertType[]).map((t) => (
              <View key={t} style={s.guideCard}>
                <Text style={s.guideTitle}>{ALERT_LABEL[t]}</Text>
                <Text style={s.guideText}>{ADVICE[t]}</Text>
              </View>
            ))}
            <View style={[s.guideCard, { backgroundColor: '#F8FBD9', borderColor: '#dfe78f' }]}>
              <Text style={s.guideTitle}>Working in the heat</Text>
              <Text style={s.guideText}>Drink water every 15–20 minutes, even if you are not thirsty. Take breaks in the shade. Tell your supervisor if you feel dizzy, sick or confused.</Text>
            </View>
            <View style={s.guideCard}>
              <Text style={s.guideTitle}>False alarms</Text>
              <Text style={s.guideText}>If an alert goes off by mistake, press the button on your vest or tap "I'm OK, false alarm" on the alert screen.</Text>
            </View>
          </ScrollView>
        </View>
      </Layer>
      <Layer visible={confirmOut} onRequestClose={() => setConfirmOut(false)}>
        <View style={s.modalBg}>
          <View style={s.confirm}>
            <Text style={s.confirmTitle}>Sign out?</Text>
            <Text style={[s.sub, { fontSize: 15, lineHeight: 21 }]}>Your vest will stop sending readings and alerts to your supervisor until you sign in again.</Text>
            <View style={[s.row, { marginTop: 18, gap: 10 }]}>
              <Pressable style={[s.ghostBtn, { flex: 1, marginTop: 0 }]} onPress={() => setConfirmOut(false)}>
                <Text style={s.ghostText}>Cancel</Text>
              </Pressable>
              <Pressable style={[s.ghostBtn, { flex: 1, marginTop: 0, backgroundColor: C.bad, borderColor: C.bad }]} onPress={() => { setConfirmOut(false); onSignOut(); }}>
                <Text style={[s.ghostText, { color: '#fff' }]}>Sign out</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Layer>

      <Layer visible={!!popup}>
        <View style={s.modalBg}>
          {popup && (popup.recovered ? (
            <View style={[s.modal, { backgroundColor: C.ok }]}>
              <Text style={s.modalIcon}>✓</Text>
              <Text style={s.modalTitle}>OK to return to work</Text>
              <Text style={s.modalText}>Your readings have been back to normal for a while. Keep drinking water and take breaks in the shade.</Text>
              <Pressable style={s.okBtn} onPress={() => setPopupId(null)}>
                <Text style={[s.okText, { color: C.ok }]}>Back to work</Text>
              </Pressable>
            </View>
          ) : (
            <View style={[s.modal, popup.escalated && { backgroundColor: '#8f1d1d' }]}>
              <Text style={s.modalIcon}>⚠</Text>
              <Text style={s.modalTitle}>
                {popup.escalated ? 'No movement after fall' : alertTitle(popup)}
              </Text>
              {ADVICE[popup.type] && (
                <View style={s.advice}>
                  <Text style={s.adviceLabel}>WHAT TO DO</Text>
                  <Text style={s.adviceText}>{ADVICE[popup.type]}</Text>
                </View>
              )}
              {popup.location && (
                <Text style={[s.ackText, { opacity: 0.85, fontWeight: '500', marginTop: 8 }]}>📍 Your location was sent (±{popup.location.acc} m)</Text>
              )}
              <View style={s.ackRow}>
                <Text style={s.ackText}>
                  {popup.status === 'acknowledged'
                    ? `✓ ${popup.ackBy} has seen your alert and is responding.`
                    : popup.escalated
                      ? 'Escalated: your supervisor has been told this is urgent.'
                      : '… Waiting for your supervisor to respond.'}
                </Text>
              </View>
              {(popup.status === 'active' || popup.status === 'acknowledged') && (
                <Pressable
                  style={s.okBtn}
                  onPress={() => {
                    cancelAlert(popup.docId);
                    markCancelled(popup.docId);
                  }}
                >
                  <Text style={s.okText}>I'm OK, false alarm</Text>
                </Pressable>
              )}
              {(popup.status === 'active' || popup.status === 'acknowledged') && vestRefOf(popup.docId) !== undefined && status === 'connected' && mode === 'vest' && (
                <Pressable style={[s.ghostBtn, { borderColor: '#fff', backgroundColor: 'transparent', marginTop: 10, alignSelf: 'stretch' }]} onPress={() => silenceVest(popup.docId, true)}>
                  <Text style={[s.ghostText, { color: '#fff' }]}>Silence vest alarm (keep alert)</Text>
                </Pressable>
              )}
              <Pressable onPress={() => setPopupId(null)}>
                <Text style={{ color: '#fff', marginTop: 14 }}>
                  {popup.status === 'active' || popup.status === 'acknowledged' ? 'Close (keep alert active)' : 'Close'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      </Layer>
    </View>
  );
}

function isSafe(type: AlertType, r: Reading) {
  if (type === 'HEAT') return r.hi < LIMITS.heatIndexCaution && r.skin < LIMITS.skinHigh && r.hr <= LIMITS.hrHigh;
  if (type === 'HR') return r.hr >= LIMITS.hrLow && r.hr <= LIMITS.hrHigh;
  if (type === 'SPO2') return r.spo2 >= LIMITS.spo2Low;
  if (type === 'AIR') return r.gas / 1000 >= LIMITS.gasLowK;
  return false;
}

const TONE: Record<Level, { bg: string; border: string; ink: string; icon: string }> = {
  ok: { bg: '#eaf6eb', border: '#bfe3c3', ink: '#0a7a0a', icon: '✓' },
  warn: { bg: '#fff5d6', border: '#f0d47c', ink: '#8a5c00', icon: '●' },
  bad: { bg: '#fdeaea', border: '#f0b4b4', ink: '#b42323', icon: '▲' },
};

// A reading card: the value and its colour; tap it to show what the reading means
function Card({ label, value, unit, status, detail }: {
  label: string; value?: number | string; unit?: string; status?: CardStatus | null; detail?: string;
}) {
  const [open, setOpen] = useState(false);
  const t = status ? TONE[status.level] : null;
  const style = [s.card, t && { backgroundColor: t.bg, borderColor: t.border }, status?.level === 'bad' && { borderWidth: 2 }];
  const body = (
    <>
      <View style={s.cardTop}>
        <Text style={s.cardLabel}>{label}</Text>
        {t && <View style={[s.cardDot, { backgroundColor: t.ink }]} />}
      </View>
      <Text style={s.cardValue}>
        {value ?? '--'}
        {!!unit && <Text style={s.cardUnit}> {unit}</Text>}
      </Text>
      {open && t && status && <Text style={[s.cardFlag, { color: t.ink }]}>{t.icon} {status.note}</Text>}
      {open && !!detail && <Text style={s.cardDetail}>{detail}</Text>}
    </>
  );
  if (!status && !detail) return <View style={style}>{body}</View>;
  return (
    <Pressable style={style} onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityHint="Shows what this reading means">
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  askBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e7e6e1', borderRadius: 16, padding: 14, marginTop: 12 },
  askIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#E4F23A', alignItems: 'center', justifyContent: 'center' },
  askTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  askSub: { fontSize: 12, color: C.sub, marginTop: 1 },
  guideSheet: { flex: 1, backgroundColor: C.bg, borderTopWidth: 7, borderTopColor: '#E4F23A' },
  guideHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 54, paddingBottom: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e7e6e1' },
  screen: { flex: 1, backgroundColor: C.bg },
  body: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 40 },
  loginWrap: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: 60 },
  loginTitle: { fontSize: 22, fontWeight: '800', color: C.ink, textAlign: 'center', marginTop: 10 },
  err: { color: C.bad, marginTop: 10, fontWeight: '600' },
  hint: { backgroundColor: '#F8FBD9', borderColor: '#dfe78f', borderWidth: 1, borderRadius: 10, padding: 12, marginTop: 18 },
  hintText: { color: '#4d5600', fontSize: 13 },
  hintLink: { color: '#0B38A9', fontWeight: '700', marginTop: 6, textDecorationLine: 'underline' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 52, paddingBottom: 12, paddingHorizontal: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e6e4de', borderTopWidth: 7, borderTopColor: '#E4F23A' },
  tabBar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e6e4de', paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 22 : 10 },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: '#6b6a66' },
  tabLabelOn: { color: '#0B38A9', fontWeight: '800' },
  tabBadge: { position: 'absolute', top: -4, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  stripe: { height: 7, backgroundColor: '#E4F23A' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardDot: { width: 10, height: 10, borderRadius: 5 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  headerMark: { width: 30, height: 26, marginRight: 6 },
  headerWord: { fontSize: 18, fontWeight: '900', color: '#0B38A9', letterSpacing: 0.3 },
  connChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f4f3ef', borderRadius: 16, paddingVertical: 5, paddingHorizontal: 10 },
  connText: { fontSize: 12, fontWeight: '700', color: C.ink },
  pageTitle: { fontSize: 26, fontWeight: '800', color: C.ink, marginBottom: 2 },
  openBanner: { backgroundColor: '#fdecec', borderColor: '#f2caca', borderWidth: 1, borderRadius: 10, padding: 12, marginTop: 12 },
  openBannerText: { color: C.bad, fontWeight: '700' },
  toggleWide: { flexDirection: 'row', backgroundColor: '#e4e2dc', borderRadius: 10, padding: 3 },
  togWide: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  ghostBtn: { borderWidth: 1.5, borderColor: '#d6d4ce', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 12, backgroundColor: '#fff' },
  ghostText: { fontWeight: '700', color: C.ink, fontSize: 15 },
  guideCard: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e6e4de', padding: 14, marginTop: 10 },
  guideTitle: { fontWeight: '800', fontSize: 16, color: C.ink },
  guideText: { color: C.sub, fontSize: 14, lineHeight: 20, marginTop: 4 },
  profileCard: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e6e4de', padding: 20, alignItems: 'center', marginTop: 12, marginBottom: 8 },
  avatarBig: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#eef2fb', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarBigText: { fontSize: 26, fontWeight: '900', color: '#0B38A9' },
  profileName: { fontSize: 20, fontWeight: '800', color: C.ink },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e6e4de' },
  infoVal: { fontWeight: '600', color: C.ink },
  confirm: { backgroundColor: '#fff', borderRadius: 18, padding: 22 },
  confirmTitle: { fontSize: 22, fontWeight: '800', color: C.ink, marginBottom: 6 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E4F23A', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '900', color: C.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: C.ink },
  setupLogo: { width: 190, height: 155, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 44, height: 38 },
  brandWord: { fontSize: 22, fontWeight: '900', color: '#0B38A9', letterSpacing: 0.3 },
  sub: { fontSize: 13, color: C.sub },
  input: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginTop: 12, fontSize: 16, borderWidth: 1, borderColor: '#ddd' },
  btn: { backgroundColor: '#E4F23A', borderRadius: 10, padding: 15, marginTop: 18, alignItems: 'center' },
  btnText: { color: '#0b0b0b', fontWeight: '700', fontSize: 16 },
  toggle: { flexDirection: 'row', backgroundColor: '#e4e2dc', borderRadius: 8, padding: 3 },
  tog: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6 },
  togOn: { backgroundColor: C.ink },
  togText: { fontWeight: '600', color: C.ink },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1.5, borderRadius: 20, paddingVertical: 5, paddingHorizontal: 10, marginTop: 14, backgroundColor: '#fff' },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  pillText: { fontWeight: '600', color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 14 },
  card: { width: '48.5%', backgroundColor: C.card, borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#e6e4de' },
  cardLabel: { fontSize: 12, color: C.sub },
  cardValue: { fontSize: 28, fontWeight: '800', color: C.ink, marginTop: 6 },
  cardUnit: { fontSize: 13, fontWeight: '500', color: C.sub },
  cardFlag: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  cardDetail: { fontSize: 11, color: C.sub, marginTop: 2 },
  sos: { backgroundColor: C.bad, borderRadius: 16, paddingVertical: 18, alignItems: 'center', marginTop: 8 },
  sosText: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: 2 },
  sosSub: { color: '#fff', opacity: 0.85 },
  demoGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 12, rowGap: 8 },
  locChip: { alignSelf: 'flex-start', backgroundColor: '#eef2fb', borderRadius: 14, paddingVertical: 5, paddingHorizontal: 10, marginTop: 8 },
  locChipOff: { backgroundColor: '#fdecec' },
  locText: { fontSize: 12, fontWeight: '600', color: '#0B38A9' },
  demoBtn: { width: '48.5%', backgroundColor: '#fff', borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 8 },
  demoText: { fontSize: 12, textAlign: 'center', color: C.ink },
  section: { fontSize: 16, fontWeight: '700', marginTop: 22, marginBottom: 6, color: C.ink },
  logRow: { backgroundColor: '#fff', borderRadius: 8, padding: 10, marginBottom: 6 },
  logType: { fontWeight: '700', color: C.ink },
  struck: { textDecorationLine: 'line-through', color: C.sub },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  modal: { backgroundColor: C.bad, borderRadius: 20, padding: 24, alignItems: 'center' },
  modalIcon: { fontSize: 48, color: '#fff' },
  modalTitle: { fontSize: 28, fontWeight: '900', color: '#fff', marginVertical: 8, textAlign: 'center' },
  okBtn: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 20, marginTop: 20 },
  okText: { color: C.bad, fontWeight: '800', fontSize: 16 },
  modalText: { color: '#fff', textAlign: 'center', fontSize: 15, lineHeight: 21 },
  advice: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 12, padding: 14, alignSelf: 'stretch', marginTop: 4 },
  adviceLabel: { color: '#fff', opacity: 0.8, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  adviceText: { color: '#fff', fontSize: 17, fontWeight: '700', marginTop: 4, lineHeight: 23 },
  ackRow: { marginTop: 12, alignSelf: 'stretch' },
  ackText: { color: '#fff', fontSize: 14, textAlign: 'center', fontWeight: '600' },
});
