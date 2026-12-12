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
};
export const LOCATION_UPLOAD_MS = 15_000;
export const ZONE_EXIT_MARGIN_M = 5;
export const ZONE_MAX_ACCURACY_M = 60;
export const DEMO_SITE = { lat: 29.3759, lng: 47.9774 };
export const DEMO_ZONES = [
  { id: 'demo-crane', name: 'Crane lift area', lat: 29.3763, lng: 47.9779, radius: 25 },
  { id: 'demo-pit', name: 'Excavation pit', lat: 29.3755, lng: 47.9768, radius: 20 },
];