export type Reading = {
  hr: number;
  spo2: number;
  skin: number;
  air: number;
  hum: number;
  hi: number;
  gas: number;
  bat: number;
  sol?: number;
};

export type HistoryPoint = Reading & { ts: number };

export type Fix = { lat: number; lng: number; acc: number; ts: number };

export type WorkerDoc = { id: string; name: string; latest?: Reading; lastSeen?: number; loc?: Fix };

export type Zone = { id: string; name: string; lat: number; lng: number; radius: number };

export type AlertType = 'FALL' | 'HEAT' | 'HR' | 'SPO2' | 'AIR' | 'SOS' | 'LOW_BAT' | 'ZONE';

export type AlertDoc = {
  id: string;
  workerId: string;
  workerName: string;
  type: AlertType;
  source: 'vest' | 'phone';
  ts: number;
  status: 'active' | 'acknowledged' | 'cancelled' | 'resolved';
  cancelledAt?: number;
  resolvedAt?: number;
  resolvedBy?: string; // supervisor name, or 'auto' when readings returned to normal
  recoveredAt?: number;
  ackBy?: string;
  ackAt?: number;
  escalated?: boolean;
  escalation?: string; // e.g. 'No movement after fall'
  escalatedAt?: number;
  location?: Fix; // where the worker's phone was when the alert happened
  zoneName?: string;
  leftZoneAt?: number;
};

export const isOpen = (a: AlertDoc) => a.status === 'active' || a.status === 'acknowledged';

// What the supervisor should do for each open alert
export const SUPERVISOR_ACTION: Record<AlertType, string> = {
  FALL: 'Check on the worker now. Do not move them if they may be injured.',
  HEAT: 'Get the worker into shade with water. Stop their work until cleared.',
  HR: 'Check on the worker and have them rest.',
  SPO2: 'Move the worker to fresh air and check on them.',
  AIR: 'Clear the area and check ventilation before work resumes.',
  SOS: 'Contact the worker immediately.',
  LOW_BAT: 'Arrange a charged vest or charge this one after the shift.',
  ZONE: 'Contact the worker and make sure they leave the area.',
};
export const CRITICAL_ACTION = 'Go to the worker immediately. Call emergency services if they are unresponsive.';

export type Status = 'critical' | 'alert' | 'caution' | 'ok' | 'offline';

export const ALERT_LABEL: Record<AlertType, string> = {
  FALL: 'Fall detected',
  HEAT: 'Heat stress',
  HR: 'Abnormal heart rate',
  SPO2: 'Low blood oxygen',
  AIR: 'Poor air quality',
  SOS: 'SOS',
  LOW_BAT: 'Low battery',
  ZONE: 'Entered danger zone',
};

export type ReportData = { alerts: AlertDoc[]; online: Record<string, number[]> }; // online = reading times per worker
export type SavedSummary = { text: string; at: number; by: string };

export type Fact = { label: string; value: string | number };
export type Facts = Record<string, Fact>;

export interface Source {
  demo: boolean;
  workers(cb: (w: WorkerDoc[]) => void): () => void;
  alerts(cb: (a: AlertDoc[]) => void): () => void;
  history(workerId: string, cb: (h: HistoryPoint[]) => void): () => void;
  resolve(alertId: string, by: string): Promise<void>;
  acknowledge(alertId: string, by: string): Promise<void>;
  addWorker(id: string, name: string, pin: string): Promise<void>;
  zones(cb: (z: Zone[]) => void): () => void;
  addZone(z: Omit<Zone, 'id'>, by: string): Promise<void>;
  deleteZone(id: string): Promise<void>;
  reportData(from: number, workerIds: string[]): Promise<ReportData>;
  getSummary(key: string): Promise<SavedSummary | null>;
  saveSummary(key: string, s: SavedSummary): Promise<void>;
  aiSummary(prompt: string): Promise<string>;
  aiChat(prompt: string, facts: Facts, question: string): Promise<string>;
  aiAbout(prompt: string, question: string): Promise<string>;
}
