// Same Firebase project as the app. Leave apiKey empty (or open with ?demo) for demo mode.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

export const OFFLINE_AFTER_MS = 60_000;

// Placeholder thresholds — keep in sync with the app and firmware
export const LIMITS = {
  hrLow: 50,
  hrHigh: 120,
  spo2Low: 92,
  skinHigh: 38,
  heatIndexCaution: 41,
  heatIndexDanger: 54,
  batteryLow: 20,
};
