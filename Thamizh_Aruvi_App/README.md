# Thamizh Aruvi Control Center App 🎭

Cross-platform mobile and web control center for the **Tamizh Aruvi** event stage automation system. Built with **React Native**, **Expo (SDK 54)**, **Expo Router (v6)**, **TypeScript**, and **Gluestack UI**.

The app provides real-time monitoring and control over stage lighting, the 9-lamp oil pyramid, photo booth illumination, stage effects, and launch motor mechanisms using a dual-sync architecture (**Firebase Realtime Database** for multi-client UI synchronization + **MQTT / EMQX** for low-latency hardware control).

---

## Features

- **Dashboard**: System health, active device overview, and global emergency controls.
- **9-Lamp Pyramid (`/lamps`)**: Individual lamp switching (Lamps 1–9), master All ON / All OFF controls.
- **Photo Booth (`/photobooth`)**: Power toggles, brightness sliders, and dynamic lighting patterns (Solid, Breathing, Wave, Pulse, etc.).
- **Backstage Control (`/backstage`)**: Multi-sequence stage commands, lighting effects, brightness, and execution speed.
- **Motor Control (`/motor`)**: Directional launch motor control (`OPEN`, `STOP`), status monitoring, and safety timeout.
- **Settings (`/settings`)**: Live MQTT connection status monitoring, custom broker URL configuration, and client device naming.

---

## 📱 Building Android APK

Whenever you make updates and want to generate a new standalone installable `.apk` for Android phones:

```powershell
cd Thamizh_Aruvi_App
eas build -p android --profile preview
```

See [APK_BUILD_GUIDE.md](./APK_BUILD_GUIDE.md) for full step-by-step instructions, version bumping, and troubleshooting tips.

---

## Setup Instructions

### 1. Prerequisites

- [Node.js](https://nodejs.org/) (v18 or later) & `npm`
- [Docker](https://www.docker.com/) (for running the local EMQX MQTT broker)
- [Expo Go](https://expo.dev/go) app on your mobile device (iOS / Android) or an emulator/simulator

---

### 2. Firebase Realtime Database Configuration

1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g., `tamizh-aruvi`).
2. Once created, navigate to **Build** > **Realtime Database** from the left sidebar.
3. Click **Create Database**, select your preferred location/region, and start in **Test mode** (or configure appropriate read/write security rules).
4. Go to **Project Settings** (gear icon next to Project Overview) > **General**.
5. Under **Your apps**, click the **Web** icon (`</>`) to register a new web app (e.g. `thamizh-aruvi-app`).
6. You will see a `firebaseConfig` object containing the following keys:
   - `apiKey`
   - `authDomain`
   - `databaseURL`
   - `projectId`
   - `storageBucket`
   - `messagingSenderId`
   - `appId`
   - `measurementId` (optional)

---

### 3. Environment Variables Setup

Copy the example environment configuration file:

```bash
cp .env.example .env
```

Open `.env` in your editor and paste the Firebase credentials obtained in the previous step:

```env
EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSy...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
EXPO_PUBLIC_FIREBASE_DATABASE_URL=https://your-project-id-default-rtdb.firebaseio.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
EXPO_PUBLIC_FIREBASE_STROAGE_BUCKET=your-project-id.firebasestorage.app
EXPO_PUBLIC_FIREBASE_SENDER_ID=123456789012
EXPO_PUBLIC_FIREBASE_APP_ID=1:123456789012:web:abcdef123456
EXPO_PUBLIC_FIREBASE_MEASUEREMENT_ID=G-XXXXXXXXXX
```

---

### 4. Setup Local EMQX MQTT Broker (Docker)

Run a local EMQX container using Docker:

```bash
docker run -d --name emqx \
  -p 1883:1883 \
  -p 8083:8083 \
  -p 8084:8084 \
  -p 8883:8883 \
  -p 18083:18083 \
  emqx/emqx-enterprise:latest
```

#### Port Reference:
- **`1883`**: MQTT TCP Port (used by physical microcontrollers/ESP32 hardware).
- **`8083`**: MQTT over WebSocket (used by this mobile/web app).
- **`18083`**: EMQX Web Dashboard (`http://localhost:18083` — default login: `admin` / `public`).

---

### 5. Install Dependencies & Run the App

1. Install project dependencies:

   ```bash
   npm install
   ```

2. Start the Expo development server:

   ```bash
   npx expo start
   ```
   *(Or run with `-c` flag to clear Metro bundler cache: `npx expo start -c`)*

3. Open the app:
   - **On Mobile**: Scan the QR code in your terminal using the **Expo Go** app (Android) or the Camera app (iOS). Ensure your phone and development computer are connected to the **same local Wi-Fi network**.
   - **On Web**: Press <kbd>w</kbd> in the terminal or run `npm run web`.
   - **On Android Emulator**: Press <kbd>a</kbd>.
   - **On iOS Simulator**: Press <kbd>i</kbd>.

---

### 6. Configure Broker URL in App Settings

Because mobile devices cannot reach `localhost` directly:

1. Find your development machine's private/local IP address:
   - **Linux / macOS**: Run `hostname -I` or `ipconfig getifaddr en0` (e.g. `192.168.1.50`).
   - **Windows**: Run `ipconfig` (IPv4 Address).
2. Open the **Thamizh Aruvi** app.
3. Tap the **Settings** icon (top right gear icon).
4. Update the **Broker URL** by replacing only the IP address with your machine's private IP:
   ```text
   ws://<YOUR_LOCAL_IP>:8083/mqtt
   ```
   *Example: `ws://192.168.1.50:8083/mqtt`*
5. (Optional) Set a friendly **Device Name** (e.g. `Stage_Director_Phone`).
6. Tap **Save & Reconnect**.
7. The connection indicator will turn **Connected (Green)** once the WebSocket connection to EMQX is established.

---

## Available Scripts

| Command | Description |
|---|---|
| `npm start` / `npx expo start` | Start the Expo Metro bundler |
| `npm run android` | Launch on Android device or emulator |
| `npm run ios` | Launch on iOS simulator |
| `npm run web` | Run as web application in browser |
| `npm run build:web` | Build static web export bundle |
| `npm run lint` | Run ESLint check |
