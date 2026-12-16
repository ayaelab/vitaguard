import { LIMITS } from './config';

export type Level = 'ok' | 'warn' | 'bad';
export type CardStatus = { level: Level; note: string };

// Plain-language status for each reading on the worker's Home screen (green / yellow / red)
export function heartStatus(hr: number): CardStatus {
  if (hr < LIMITS.hrLow) return { level: 'bad', note: 'Too low — sit down' };
  if (hr > LIMITS.hrHigh) return { level: 'bad', note: 'Too high — stop and rest' };
  if (hr > LIMITS.hrRaised) return { level: 'warn', note: 'Raised — slow down' };
  return { level: 'ok', note: 'Normal' };
}

export function oxygenStatus(spo2: number): CardStatus {
  if (spo2 < LIMITS.spo2Low) return { level: 'bad', note: 'Low — rest in fresh air' };
  if (spo2 < LIMITS.spo2Caution) return { level: 'warn', note: 'Slightly low' };
  return { level: 'ok', note: 'Normal' };
}

export function skinStatus(t: number): CardStatus {
  if (t >= LIMITS.skinDanger) return { level: 'bad', note: 'Very hot — cool down now' };
  if (t >= LIMITS.skinHigh) return { level: 'warn', note: 'Warm — take a break' };
  return { level: 'ok', note: 'Normal' };
}

// Heat index = how hot it feels with the humidity, so it's shown as "Feels like"
export function feelsLikeStatus(hi: number): CardStatus {
  if (hi >= LIMITS.heatIndexDanger) return { level: 'bad', note: 'Dangerous heat — stop work' };
  if (hi >= LIMITS.heatIndexCaution) return { level: 'warn', note: 'Very hot — rest in the shade' };
  if (hi >= 32) return { level: 'ok', note: 'Hot — drink water often' };
  if (hi >= 27) return { level: 'ok', note: 'Warm' };
  return { level: 'ok', note: 'Comfortable' };
}

export function airStatus(gasK: number): CardStatus & { word: string } {
  if (gasK < LIMITS.gasLowK) return { level: 'bad', word: 'Poor', note: 'Move to fresh air' };
  if (gasK < LIMITS.gasModerateK) return { level: 'warn', word: 'Moderate', note: 'Air getting worse' };
  return { level: 'ok', word: 'Good', note: 'No problems detected' };
}

export function batteryStatus(b: number): CardStatus {
  if (b < LIMITS.batteryCritical) return { level: 'bad', note: 'Charge now' };
  if (b < LIMITS.batteryLow) return { level: 'warn', note: 'Low — charge after shift' };
  return { level: 'ok', note: 'OK' };
}
