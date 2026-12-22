export type Reading = {
  t?: number;
  hr: number;
  spo2: number;
  skin: number;
  air: number;
  hum: number;
  hi: number;
  gas: number;
  bat: number;
  sol?: number;
  mot?: number; // 1 = moving, 0 = still (from the vest accelerometer)
};

export type AlertType = 'FALL' | 'HEAT' | 'HR' | 'SPO2' | 'AIR' | 'SOS' | 'CANCEL' | 'LOW_BAT' | 'ZONE';

export type Fix = { lat: number; lng: number; acc: number; ts: number };
export type Zone = { id: string; name: string; lat: number; lng: number; radius: number };

export type VestAlert = { id: number; type: AlertType; t?: number; ref?: number };

// BUZZ: sound the vest alarm (e.g. SOS pressed in the app). STOP: silence it.
// ref links the vest alarm to an alert, so the vest's cancel button cancels the right one.
export type VestCommand = { cmd: 'BUZZ' | 'STOP'; type?: AlertType; ref?: number; keep?: boolean };

export type Worker = { id: string; name: string };

export type AlertStatus = 'active' | 'acknowledged' | 'cancelled' | 'resolved';

export type LoggedAlert = {
  docId: string;
  type: AlertType;
  at: number;
  source: 'vest' | 'phone';
  status: AlertStatus;
  ackBy?: string;
  escalated?: boolean;
  recovered?: boolean;
  zoneName?: string;
  location?: Fix;
  left?: boolean; // danger zone alert that cleared because the worker walked out
};

export type LinkStatus = 'idle' | 'scanning' | 'connecting' | 'connected' | 'disconnected';

export type LinkEvents = {
  status: (s: LinkStatus, name?: string) => void;
  reading: (r: Reading) => void;
  alert: (a: VestAlert) => void;
  error: (msg: string) => void;
};

export interface Link {
  start(): void;
  stop(): void;
  send?(cmd: VestCommand): void;
}

export const ALERT_LABEL: Record<AlertType, string> = {
  FALL: 'Fall detected',
  HEAT: 'Heat stress',
  HR: 'Abnormal heart rate',
  SPO2: 'Low blood oxygen',
  AIR: 'Poor air quality',
  SOS: 'SOS',
  CANCEL: 'Cancelled',
  LOW_BAT: 'Low battery',
  ZONE: 'Danger zone',
};

// What the worker should do while an alert is open
export const ADVICE: Partial<Record<AlertType, string>> = {
  FALL: 'Stay still if you are hurt. Help is being sent.',
  HEAT: 'Stop work, move to shade, drink water and loosen your PPE.',
  HR: 'Stop and sit down. Breathe slowly and rest.',
  SPO2: 'Stop work, move to fresh air and rest.',
  AIR: 'Leave this area now and move to fresh air.',
  SOS: 'Stay where you are if it is safe. Help is being sent.',
  LOW_BAT: 'Tell your supervisor. Charge the vest at the end of your shift.',
  ZONE: 'Leave this area now unless you are authorised to be here.',
};

// Alerts that clear by themselves once readings are back to normal
export const RECOVERABLE: AlertType[] = ['HEAT', 'HR', 'SPO2', 'AIR'];
