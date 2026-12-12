# VitaGuard — app + dashboard

```
Vest (ESP32-S3) --BLE--> Phone app (Expo / React Native) --> Firebase Firestore --> Web dashboard (React)
```

| Folder | What it is |
|---|---|
| `app/` | Worker phone app: connects to the vest, shows live readings, raises alerts, SOS, uploads to Firebase |
| `web/` | Supervisor dashboard: worker status, live alert feed, charts per worker |
| `firmware/vitaguard_ble_test/` | Fake vest sketch for testing the app before the real firmware is ready |
| `firestore.rules` | Database security rules |

Both the app and the dashboard have a **demo mode**, so they run before Firebase or the vest are set up.

---

## 1. Run the dashboard (2 minutes)

```bash
cd web
npm install
npm run dev
```

Open the link it prints. You land on the public home page; click **Sign in** (top right). With no Firebase config it runs in demo mode: sign in as the example supervisor **Amro** with `amro@vitaguard.com` / `vitaguard123` (the sign-in box has a button that fills these in).

## 2. Preview the app (no build needed, Demo mode only)

**On your phone with Expo Go:** install **Expo Go** from the Play Store / App Store, then:

```bash
cd app
npm install
npx expo start --go
```

Scan the QR code (Android: in Expo Go; iPhone: with the Camera app). Phone and laptop must be on the same Wi-Fi; if the uni Wi-Fi blocks it, run `npx expo start --go --tunnel`. The app opens in **Demo mode** because Expo Go has no Bluetooth.

**In a browser:** `npx expo start --web`, then open the link it prints.

## 3. Run the app on an Android phone with Bluetooth

BLE doesn't work in Expo Go, so you need a development build.

```bash
cd app
npm install
npx expo run:android      # phone plugged in with USB debugging on (needs Android Studio)
```

No Android Studio? Use EAS to build in the cloud:

```bash
npm install -g eas-cli
eas login
eas build --profile development --platform android
```

Install the APK it gives you, then run `npx expo start` and open the app.

On first launch, enter a worker ID and name. Long-press the name to change worker. Use the **Demo** toggle to test without a vest.

## 4. Connect to the vest

The app looks for a device whose name starts with `VitaGuard` or that advertises the service UUID. Your firmware needs these values (also in `app/src/config.ts`):

| | UUID | Mode |
|---|---|---|
| Service | `7a1e0001-3c4d-4b5e-9f60-a1b2c3d4e5f6` | |
| Readings | `7a1e0002-3c4d-4b5e-9f60-a1b2c3d4e5f6` | Notify |
| Alerts | `7a1e0003-3c4d-4b5e-9f60-a1b2c3d4e5f6` | Indicate |

Packet formats (JSON strings):

```json
{"hr":88,"spo2":97,"skin":35.4,"air":41.2,"hum":38,"hi":44.1,"gas":52300,"bat":76,"teg":0.10,"sol":2.4}
{"id":17,"type":"FALL"}
{"id":18,"type":"CANCEL","ref":17}
```

Alert types: `FALL`, `HEAT`, `HR`, `SPO2`, `AIR`, `SOS`, `CANCEL`, `LOW_BAT`. `teg` and `sol` are optional.

To test the connection, flash `firmware/vitaguard_ble_test` to the ESP32-S3. In the Serial Monitor, type `f` to send a fall alert. The BOOT button sends SOS, and grounding GPIO14 sends the false alarm.

## 5. Turn on Firebase (shared by the app and dashboard)

1. Create a project at console.firebase.google.com.
2. **Authentication → Sign-in method**: enable **Anonymous** (for phones) and **Email/Password** (for supervisors).
3. **Authentication → Users → Add user**: create a supervisor login, e.g. `amro@vitaguard.com`. The dashboard shows the name from the part before the @ ("Amro").
4. **Firestore Database → Create database**, then paste `firestore.rules` into the **Rules** tab and publish.
5. **Project settings → Your apps → Web app**: copy the config.
   - App: paste it into `app/src/config.ts`.
   - Dashboard: copy `web/.env.example` to `web/.env` and fill it in.
6. Restart both. Sign in now uses real Firebase accounts. Add `?demo` to the URL to use demo data and the Amro demo login again.

Deploy the dashboard with `npm run build` and upload `web/dist` to Firebase Hosting or Vercel.

## Data in Firestore

```
workers/{workerId}            name, latest (reading), lastSeen
workers/{workerId}/readings   one point per minute (history for charts)
alerts/{auto}                 workerId, workerName, type, source, ts, status: active | cancelled | resolved
```

Upload rates are set in `app/src/config.ts`: latest every 10 s, history every 60 s. This keeps a few vests within the free tier.

## Thresholds

`LIMITS` in `app/src/config.ts` and `web/src/config.ts` only control card colours and chart reference lines. They're placeholders, so agree on the real values as a team. Alerts themselves come from the vest firmware.
