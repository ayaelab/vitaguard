import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ago } from './status';
import { ALERT_LABEL, type AlertDoc, type Status, type WorkerDoc, type Zone } from './types';

type Row = { w: WorkerDoc; st: Status };
type Draft = { lat: number; lng: number; radius: number; name: string };

const DOT: Record<Status, string> = { critical: '#d03b3b', alert: '#d03b3b', caution: '#c98500', ok: '#0ca30c', offline: '#87857f' };
const DEFAULT_CENTER: L.LatLngTuple = [29.3759, 47.9774]; // Kuwait City, used until there's data
const initials = (n: string) => n.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Free map backgrounds: Esri satellite imagery and OpenStreetMap streets
const SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const STREETS = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

// Can this page load map images? (The demo page on claude.ai can't, so it keeps the grid plan.)
export function useTilesAvailable() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const img = new Image();
    const t = setTimeout(() => setOk(false), 5000);
    img.onload = () => { clearTimeout(t); setOk(true); };
    img.onerror = () => { clearTimeout(t); setOk(false); };
    img.src = 'https://tile.openstreetmap.org/0/0/0.png';
    return () => clearTimeout(t);
  }, []);
  return ok;
}

export default function RealMap({ rows, zones, alerts, now, onSelect, drawing, onDrawEnd, onSaveZone }: {
  rows: Row[]; zones: Zone[]; alerts: AlertDoc[]; now: number; onSelect: (id: string) => void;
  drawing: boolean; onDrawEnd: () => void; onSaveZone: (z: Omit<Zone, 'id'>) => Promise<void>;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ zones: L.LayerGroup; workers: L.LayerGroup; pins: L.LayerGroup; draft: L.LayerGroup } | null>(null);
  const fitted = useRef(false);
  const drawingRef = useRef(drawing);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  drawingRef.current = drawing;

  // Create the map once
  useEffect(() => {
    if (!el.current || map.current) return;
    // On phones one finger scrolls the page; two fingers move and zoom the map
    const touch = matchMedia('(pointer: coarse)').matches;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true, dragging: !touch, scrollWheelZoom: false }).setView(DEFAULT_CENTER, 17);
    // The mouse wheel scrolls the page; it only zooms the map after a click on the map (or with Ctrl / pinch)
    const wheelOn = () => { m.scrollWheelZoom.enable(); el.current?.classList.add('lm-zoom-on'); };
    const wheelOff = () => { m.scrollWheelZoom.disable(); el.current?.classList.remove('lm-zoom-on'); };
    m.on('click', wheelOn);
    m.on('mouseout', wheelOff);
    if (touch) {
      let t: ReturnType<typeof setTimeout>;
      el.current.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || drawingRef.current) return;
        el.current?.classList.add('lm-hint-on');
        clearTimeout(t);
        t = setTimeout(() => el.current?.classList.remove('lm-hint-on'), 1400);
      }, { passive: true });
    }
    const sat = L.tileLayer(SATELLITE, { maxZoom: 20, maxNativeZoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
    const street = L.tileLayer(STREETS, { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap contributors' });
    sat.addTo(m);
    L.control.layers({ Satellite: sat, Streets: street }, undefined, { position: 'topright' }).addTo(m);
    L.control.scale({ metric: true, imperial: false }).addTo(m);
    layers.current = {
      zones: L.layerGroup().addTo(m),
      pins: L.layerGroup().addTo(m),
      workers: L.layerGroup().addTo(m),
      draft: L.layerGroup().addTo(m),
    };
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (!drawingRef.current) return;
      setErr('');
      setDraft((d) => ({ name: d?.name ?? '', radius: d?.radius ?? 20, lat: e.latlng.lat, lng: e.latlng.lng }));
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // Danger zones
  useEffect(() => {
    const g = layers.current?.zones;
    if (!g) return;
    g.clearLayers();
    for (const z of zones) {
      L.circle([z.lat, z.lng], { radius: z.radius, color: '#d03b3b', weight: 2, dashArray: '6 5', fillColor: '#d03b3b', fillOpacity: 0.15 })
        .bindTooltip(`⚠ ${esc(z.name)} · ${z.radius} m`, { permanent: true, direction: 'top', className: 'lm-zone-tip', offset: [0, -4] })
        .addTo(g);
    }
  }, [zones]);

  // Workers
  useEffect(() => {
    const g = layers.current?.workers;
    if (!g) return;
    g.clearLayers();
    for (const { w, st } of rows) {
      if (!w.loc) continue;
      const icon = L.divIcon({
        className: '',
        html: `<div class="lm-worker" style="background:${DOT[st]}">${esc(initials(w.name))}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      L.marker([w.loc.lat, w.loc.lng], { icon, riseOnHover: true })
        .bindTooltip(`<strong>${esc(w.name)}</strong> (${esc(w.id)})<br>${st} · ±${w.loc.acc} m · ${ago(w.loc.ts, now)}`, { direction: 'top', offset: [0, -16] })
        .on('click', () => onSelect(w.id))
        .addTo(g);
    }
  }, [rows, now]);

  // Where open alerts happened
  useEffect(() => {
    const g = layers.current?.pins;
    if (!g) return;
    g.clearLayers();
    for (const a of alerts) {
      if (!a.location || !(a.status === 'active' || a.status === 'acknowledged')) continue;
      const icon = L.divIcon({ className: '', html: '<div class="lm-pin"><span></span></div>', iconSize: [48, 48], iconAnchor: [24, 24] });
      const label = a.escalated ? a.escalation : a.type === 'ZONE' && a.zoneName ? `Entered ${a.zoneName}` : ALERT_LABEL[a.type];
      L.marker([a.location.lat, a.location.lng], { icon, interactive: true, zIndexOffset: -100 })
        .bindTooltip(`<strong>${esc(label ?? '')}</strong><br>${esc(a.workerName)} · ${ago(a.ts, now)} · ±${a.location.acc} m`, { direction: 'top', offset: [0, -14] })
        .addTo(g);
    }
  }, [alerts, now]);

  // Zoom to fit everything the first time there's something to show
  useEffect(() => {
    const m = map.current;
    if (!m || fitted.current) return;
    const pts: L.LatLngExpression[] = [
      ...zones.map((z) => [z.lat, z.lng] as L.LatLngTuple),
      ...rows.filter((r) => r.w.loc).map((r) => [r.w.loc!.lat, r.w.loc!.lng] as L.LatLngTuple),
    ];
    if (!pts.length) return;
    m.fitBounds(L.latLngBounds(pts).pad(0.35), { maxZoom: 18 });
    fitted.current = true;
  }, [zones, rows]);

  // The zone being drawn
  useEffect(() => {
    const g = layers.current?.draft;
    if (!g) return;
    g.clearLayers();
    if (draft) L.circle([draft.lat, draft.lng], { radius: draft.radius, color: '#0B38A9', weight: 2, fillColor: '#0B38A9', fillOpacity: 0.18 }).addTo(g);
  }, [draft]);

  useEffect(() => {
    if (!drawing) setDraft(null);
    el.current?.classList.toggle('lm-drawing', drawing);
  }, [drawing]);

  const fitAll = () => {
    const pts: L.LatLngTuple[] = [
      ...zones.map((z) => [z.lat, z.lng] as L.LatLngTuple),
      ...rows.filter((r) => r.w.loc).map((r) => [r.w.loc!.lat, r.w.loc!.lng] as L.LatLngTuple),
    ];
    if (pts.length) map.current?.fitBounds(L.latLngBounds(pts).pad(0.35), { maxZoom: 18 });
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return setErr('Give the zone a name.');
    setSaving(true);
    try {
      await onSaveZone({ name: draft.name.trim(), lat: draft.lat, lng: draft.lng, radius: draft.radius });
      setDraft(null);
      onDrawEnd();
    } catch {
      setErr('Could not save. Check the connection and try again.');
    }
    setSaving(false);
  };

  return (
    <div className="map-wrap lm-wrap">
      <div ref={el} className="lm-map" data-hint="Use two fingers to move the map" />
      <button type="button" className="lm-fit" onClick={fitAll} title="Zoom to show all workers and zones">Fit all</button>
      {drawing && (
        <div className="lm-panel">
          {!draft ? (
            <>
              <strong>Click the map</strong> where the centre of the danger zone should be.
              <div className="lm-panel-btns"><button type="button" className="ghost" onClick={onDrawEnd}>Cancel</button></div>
            </>
          ) : (
            <>
              <label className="field"><span>Zone name</span>
                <input autoFocus value={draft.name} placeholder="e.g. Crane lift area" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label className="field"><span>Size: {draft.radius} m radius</span>
                <input type="range" min={5} max={200} step={1} value={draft.radius} onChange={(e) => setDraft({ ...draft, radius: Number(e.target.value) })} />
              </label>
              <p className="small muted" style={{ margin: 0 }}>Click the map again to move it.</p>
              {err && <p className="err" style={{ margin: 0 }}>{err}</p>}
              <div className="lm-panel-btns">
                <button type="button" className="ghost" onClick={onDrawEnd}>Cancel</button>
                <button type="button" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save zone'}</button>
              </div>
            </>
          )}
        </div>
      )}
      <div className="map-legend">
        <span><i className="lg-dot" style={{ background: DOT.ok }} /> OK</span>
        <span><i className="lg-dot" style={{ background: DOT.caution }} /> Caution</span>
        <span><i className="lg-dot" style={{ background: DOT.alert }} /> Alert</span>
        <span><i className="lg-dot" style={{ background: DOT.offline }} /> Offline</span>
        <span><i className="lg-zone" /> Danger zone</span>
        <span><i className="lg-pin" /> Open alert location</span>
        <span className="muted">Scroll or pinch to zoom, drag to move. Switch Satellite / Streets at the top right.</span>
      </div>
    </div>
  );
}
