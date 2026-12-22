import type { BleManager, Device, Subscription } from 'react-native-ble-plx';
import { PermissionsAndroid, Platform } from 'react-native';
import { Buffer } from 'buffer';
import { ALERTS_UUID, DEVICE_PREFIX, READINGS_UUID, SERVICE_UUID } from './config';
import { Link, LinkEvents, VestCommand } from './types';

// Phone -> vest commands (start/stop the buzzer). Kept here so config.ts doesn't need changing.
export const COMMAND_UUID = '7a1e0004-3c4d-4b5e-9f60-a1b2c3d4e5f6';

let mgr: BleManager | null = null;
// Created lazily so the app still opens in Expo Go / web (no BLE there)
function manager() {
  if (!mgr) mgr = new (require('react-native-ble-plx').BleManager)() as BleManager;
  return mgr;
}

async function askPermissions() {
  if (Platform.OS !== 'android') return true;
  if (Number(Platform.Version) >= 31) {
    const r = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ]);
    return Object.values(r).every((v) => v === 'granted');
  }
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  return r === 'granted';
}

function decode(b64: string) {
  try {
    return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

const isVest = (d: Device) =>
  d.name?.startsWith(DEVICE_PREFIX) ||
  d.serviceUUIDs?.some((u) => u.toLowerCase() === SERVICE_UUID);

export class VestLink implements Link {
  private device?: Device;
  private subs: Subscription[] = [];
  private stopped = true;
  private retry?: ReturnType<typeof setTimeout>;

  constructor(private on: LinkEvents) {}

  async start() {
    this.stopped = false;
    let m: BleManager;
    try {
      m = manager();
    } catch {
      return this.on.error('Bluetooth needs the development build. Use Demo mode here.');
    }
    if (!(await askPermissions())) return this.on.error('Bluetooth permission denied');
    const sub = m.onStateChange((s) => {
      if (s === 'PoweredOn') {
        sub.remove();
        this.scan();
      } else if (s === 'PoweredOff') this.on.error('Turn Bluetooth on');
    }, true);
  }

  // Older firmware without the command characteristic just ignores this
  async send(cmd: VestCommand) {
    if (!this.device) return;
    const b64 = Buffer.from(JSON.stringify(cmd), 'utf8').toString('base64');
    try {
      await this.device.writeCharacteristicWithResponseForService(SERVICE_UUID, COMMAND_UUID, b64);
    } catch {}
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    mgr?.stopDeviceScan();
    this.clear();
    this.device?.cancelConnection().catch(() => {});
    this.device = undefined;
    this.on.status('idle');
  }

  private scan() {
    if (this.stopped) return;
    this.on.status('scanning');
    manager().startDeviceScan(null, null, (err, dev) => {
      if (err) return this.on.error(err.message);
      if (dev && isVest(dev)) {
        manager().stopDeviceScan();
        this.connect(dev);
      }
    });
  }

  private later() {
    if (!this.stopped) this.retry = setTimeout(() => this.scan(), 3000);
  }

  private clear() {
    this.subs.forEach((s) => s.remove());
    this.subs = [];
  }

  private async connect(dev: Device) {
    try {
      this.on.status('connecting', dev.name ?? dev.id);
      let d = await dev.connect();
      if (Platform.OS === 'android') d = await d.requestMTU(247);
      d = await d.discoverAllServicesAndCharacteristics();
      this.device = d;
      this.subs.push(
        d.onDisconnected(() => {
          this.clear();
          this.device = undefined;
          this.on.status('disconnected');
          this.later();
        }),
        d.monitorCharacteristicForService(SERVICE_UUID, READINGS_UUID, (e, c) => {
          const r = !e && c?.value ? decode(c.value) : null;
          if (r) this.on.reading(r);
        }),
        d.monitorCharacteristicForService(SERVICE_UUID, ALERTS_UUID, (e, c) => {
          const a = !e && c?.value ? decode(c.value) : null;
          if (a?.type) this.on.alert(a);
        }),
      );
      this.on.status('connected', d.name ?? d.id);
    } catch (e: any) {
      this.on.error(e?.message ?? 'Connection failed');
      this.later();
    }
  }
}
