# Tamizh Aruvi Control Center — System Architecture & Functionality Report

## 1. Executive Summary

**Tamizh Aruvi** is a real-time stage lighting, photo booth, oil lamp tree, and launch motor hardware control center.

The project consists of two core components:

1. **Frontend App (`Thamizh_Aruvi_App`)**: A cross-platform Mobile and Web application built with **React Native**, **Expo SDK 54**, **Expo Router v6**, **TypeScript**, and **Gluestack UI**.
2. **Backend Server (`server` / `tamizharuvi-server`)**: A lightweight Node.js/Express **REST-to-MQTT Proxy Server** hosted on **Vercel** (`https://tamizh-aruvi.vercel.app`) that bridges mobile UI actions to hardware microcontrollers over MQTT.

The system utilizes a **dual-sync architecture**:

- **Firebase Realtime Database**: For multi-user UI state synchronization across multiple client devices.
- **REST-to-MQTT Server**: For sending low-latency commands directly to physical IoT hardware nodes.

---

## 2. High-Level Architecture & Communication Flow

```js
                      +----------------------------------+
                      |       Tamizh Aruvi Client        |
                      |   React Native / Expo Router     |
                      +----------------+-----------------+
                                       |
                   +-------------------+-------------------+
                   |                                       |
                   v                                       v
    +------------------------------+       +------------------------------+
    |  Firebase Realtime Database  |       |   Backend REST-to-MQTT API   |
    |  (Multi-User Sync & DB)      |       | (https://tamizh-aruvi.vercel)|
    +--------------+---------------+       +--------------+---------------+
                   |                                       |
                   v                                       v
          Realtime State Updates                     MQTT Broker
          Across UI Clients                    (Physical Hardware Node)
```

---

## 3. Subsystem Breakdown & Functionalities

### 3.1 9-Lamp Pyramid Oil Lamp Tree (`/lamps`)

- **Control Interface**: Renders a vertical 9-lamp pyramid structure.
- **Functionality**: Individual lamp toggle (Lamp 1 to 9), master "All ON", and master "All OFF".
- **Hardware Integration**: Publishes `"ON"` / `"OFF"` commands to MQTT topics `kirus-108lights/lamps/{1..9}/power` and updates Firebase RTDB path `deviceStates/tamizhAruvi_lamps_lamp{1..9}`.

### 3.2 Launch Motor Subsystem (`/motor`)

- **Control Interface**: Directional motor control panel with speed selection.
- **Functionality**: Speed adjustment (0-100%) and Direction control (`UP / FORWARD`, `DOWN / REVERSE`, `STOP`).
- **Hardware Integration**: Publishes to `tamizhAruvi/motor/speed` and `tamizhAruvi/motor/direction`.

### 3.3 Photo Booth Subsystem (`/photobooth`)

- **Control Interface**: Power switch, brightness range slider, pattern selector.
- **Functionality**: Patterns include `Solid`, `Breathing`, `Wave`, `Pulse`, `Fade In`, `Fade Out`.
- **Hardware Integration**: Publishes to `kirus-108lights/photobooth/*`.

### 3.4 Backstage LED Subsystem (`/backstage`)

- **Control Interface**: Advanced matrix controls with Enable switch, dual Brightness/Speed sliders, Pattern selector, and Sequence presets (0–3).
- **Hardware Integration**: Publishes JSON payloads to topic `ta25stage/command`:

  ```json
  {
    "sequence": 0,
    "effect": 1,
    "brightness": 128,
    "speed": 50
  }
  ```

---

## 4. Backend Server Architecture (`server/`)

### 4.1 Technology Stack

- **Runtime**: Node.js v18+
- **Framework**: Express.js
- **Protocol**: MQTT (`mqtt` client library)
- **Deployment Target**: Vercel Serverless (`@vercel/node`)

### 4.2 API Endpoints

- **`GET /`**: Health check and endpoint index.
- **`POST /connect`**: Establishes connection to MQTT broker `mqtt://broker.emqx.io:1883`.
- **`POST /disconnect`**: Disconnects from MQTT broker.
- **`GET /status`**: Polls MQTT connection status (`connected`, `connecting`, `disconnected`).
- **`POST /publish`**: Accepts `{ topic, message }` in body and publishes to MQTT broker. Non-blocking error handling ensures client UI stability even if offline.

---

## 5. Directory & File Overview

```js
TamizhAruvi/
├── server/                         # Backend REST-to-MQTT Proxy Server
│   ├── index.js                    # Express endpoints & MQTT client logic
│   ├── firebaseConfig.js           # Firebase RTDB Web SDK configuration
│   ├── package.json                # Dependencies & scripts
│   ├── vercel.json                 # Vercel deployment route mapping
│   └── REPORT.md                   # Server-specific technical report
├── Thamizh_Aruvi_App/              # Frontend Expo / React Native App
│   ├── app/                        # Expo Router Pages & Navigation
│   ├── src/                        # Components, hooks, services, context
│   └── package.json                # App dependencies
└── REPORT.md                       # Overall system architecture report
```

---

## 6. Developer Onboarding & Guide for Team

### 6.1 Running the Server Locally

```bash
cd server
npm install
npm start
```

_Server runs at `http://localhost:8080`._

### 6.2 Running the Mobile/Web Client

```bash
cd Thamizh_Aruvi_App
npm install
npx expo start
```

_Press `w` for web browser preview, or scan QR code with Expo Go app._

### 6.3 Development & Fault Tolerance Practices

- **Development Mode**: Set `DEV_CONFIG.DEVELOPMENT_MODE = true` in `Thamizh_Aruvi_App/src/utils/devConfig.ts` to test UI features without requiring an active server connection.
- **Debounced Controls**: Slider controls use `useDebounce` hook to throttle continuous input before issuing API/Firebase calls.
- **Error Rollback**: Hardware button states rollback gracefully if network publish fails.

---

_Documentation compiled for the Tamizh Aruvi Development Team._
