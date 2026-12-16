// Must match the vest firmware
export const DEVICE_PREFIX = 'VitaGuard';
export const SERVICE_UUID = '7a1e0001-3c4d-4b5e-9f60-a1b2c3d4e5f6';
export const READINGS_UUID = '7a1e0002-3c4d-4b5e-9f60-a1b2c3d4e5f6';
export const ALERTS_UUID = '7a1e0003-3c4d-4b5e-9f60-a1b2c3d4e5f6';

// Paste from Firebase console > Project settings > Your apps. Leave apiKey empty to run without cloud.
export const firebaseConfig = {
  apiKey: 'AIzaSyDezLKNm_myITWj14kNumrdn0EW3iD00mw',
  authDomain: 'vitaguard-ce114.firebaseapp.com',
  projectId: 'vitaguard-ce114',
  storageBucket: 'vitaguard-ce114.firebasestorage.app',
  messagingSenderId: '751171642287',
  appId: '1:751171642287:web:cfc6d6b0876f346ceac55a',
};

export const LATEST_UPLOAD_MS = 10_000;
export const HISTORY_UPLOAD_MS = 60_000;

// Placeholder thresholds for card colours — agree on real values as a team
export const LIMITS = {
  hrLow: 50,
  hrHigh: 120,
  spo2Low: 92,
  skinHigh: 38,
  heatIndexCaution: 41,
  heatIndexDanger: 54,
  batteryLow: 20,
  gasLowK: 20, // kΩ — lower gas resistance means worse air
  // Earlier "caution" (yellow) steps shown on the worker's cards
  hrRaised: 105,
  spo2Caution: 95,
  skinDanger: 39,
  batteryCritical: 10,
  gasModerateK: 35,
};

// Readings must stay normal this long before "OK to return to work"
export const RECOVERY_MS = 120_000;
// A fall with no movement for this long is escalated
export const NO_MOTION_MS = 30_000;
// Shorter timings in Demo mode so the flow can be shown quickly
export const DEMO_RECOVERY_MS = 12_000;
export const DEMO_NO_MOTION_MS = 15_000;
export const DEMO_ACK_MS = 6_000;

// Location: how often the worker's position is saved, and how far past a zone's edge counts as "left"
export const LOCATION_UPLOAD_MS = 15_000;
export const ZONE_EXIT_MARGIN_M = 5;
export const ZONE_MAX_ACCURACY_M = 60; // ignore very rough GPS fixes when checking zones

// Demo site (used without Firebase, or when the phone has no GPS): Kuwait City
export const DEMO_SITE = { lat: 29.3759, lng: 47.9774 };
export const DEMO_ZONES = [
  { id: 'demo-crane', name: 'Crane lift area', lat: 29.3763, lng: 47.9779, radius: 25 },
  { id: 'demo-pit', name: 'Excavation pit', lat: 29.3755, lng: 47.9768, radius: 20 },
];
