import { AlertType, Link, LinkEvents, Reading } from './types';

const jitter = (v: number, d: number) => +(v + (Math.random() - 0.5) * 2 * d).toFixed(1);

export class DemoLink implements Link {
  private timer?: ReturnType<typeof setInterval>;
  private id = 0;
  private bat = 86;
  private stress?: { type: AlertType; until: number };

  constructor(private on: LinkEvents) {}

  start() {
    this.on.status('connected', 'Demo vest');
    this.tick();
    this.timer = setInterval(() => this.tick(), 3000);
  }

  stop() {
    clearInterval(this.timer);
    this.on.status('idle');
  }

  // Simulates the readings behind an alert: abnormal for a while, then back to normal
  fire(type: AlertType) {
    this.stress = { type, until: Date.now() + (type === 'FALL' ? 45_000 : 18_000) };
    this.on.alert({ id: ++this.id, type, t: Date.now() });
    this.tick();
  }

  // Worker pressed the vest's false-alarm button / is moving again
  calm() {
    this.stress = undefined;
  }

  private tick() {
    this.bat = Math.max(0, this.bat - 0.05);
    const air = jitter(35.5, 1);
    const hum = jitter(35, 4);
    const r: Reading = {
      t: Date.now(),
      hr: Math.round(jitter(92, 8)),
      spo2: Math.round(jitter(97, 1.5)),
      skin: jitter(35.4, 0.4),
      air,
      hum,
      hi: jitter(air + 3, 1),
      gas: Math.round(jitter(52000, 3000)),
      bat: Math.round(this.bat),
      sol: +jitter(2.4, 0.6).toFixed(2),
    };
    const st = this.stress && Date.now() < this.stress.until ? this.stress.type : undefined;
    r.mot = st === 'FALL' ? 0 : 1;
    if (st === 'HEAT') Object.assign(r, { hi: jitter(56, 1), skin: jitter(38.6, 0.2), hr: Math.round(jitter(128, 3)) });
    if (st === 'HR') r.hr = Math.round(jitter(138, 3));
    if (st === 'SPO2') r.spo2 = Math.round(jitter(88, 1));
    if (st === 'AIR') r.gas = Math.round(jitter(12000, 1500));
    this.on.reading(r);
  }
}
