import { AlertType, Link, LinkEvents, Reading } from './types';

const jitter = (v: number, d: number) => +(v + (Math.random() - 0.5) * 2 * d).toFixed(1);

export class DemoLink implements Link {
  private timer?: ReturnType<typeof setInterval>;
  private id = 0;
  private bat = 86;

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

  fire(type: AlertType) {
    this.on.alert({ id: ++this.id, type, t: Date.now() });
  }

  private tick() {
    this.bat = Math.max(0, this.bat - 0.05);
    const air = jitter(39, 1.5);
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
      teg: +jitter(0.1, 0.03).toFixed(2),
      sol: +jitter(2.4, 0.6).toFixed(2),
    };
    this.on.reading(r);
  }
}
