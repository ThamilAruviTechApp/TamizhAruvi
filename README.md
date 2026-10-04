# 🎭 Tamizh Aruvi (தமிழருவி) — IoT Stage Automation & Control Center

[![React Native](https://img.shields.io/badge/React%20Native-Expo%20SDK%2054-blue?style=flat-square&logo=react)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![ESP32](https://img.shields.io/badge/Hardware-ESP32%20IoT-red?style=flat-square&logo=espressif)](https://www.espressif.com/en/products/socs/esp32)
[![MQTT](https://img.shields.io/badge/Protocol-MQTT%20%7C%20EMQX-orange?style=flat-square&logo=eclipsemosquitto)](https://www.emqx.com/)
[![Firebase](https://img.shields.io/badge/Database-Firebase%20RTDB-yellow?style=flat-square&logo=firebase)](https://firebase.google.com/)

An integrated IoT and event automation ecosystem built for the **Tamizh Aruvi** grand celebration. The system provides real-time control over theatrical stage effects, an automated curtain launch mechanism, smoke/fog generation, stage lighting, a 9-lamp pyramid oil lamp tree, photo booth illumination, and choreographed multi-channel king/crown LED fixtures.

---

## 📑 Table of Contents

- [System Architecture](#-system-architecture)
- [Subsystems & Hardware Pinouts](#-subsystems--hardware-pinouts)
  - [1. Launch Motor, Smoke & Stage Lights](#1-launch-motor-smoke--stage-spotlights)
  - [2. 9-Lamp Pyramid Oil Lamp Tree](#2-9-lamp-pyramid-oil-lamp-tree)
  - [3. King / Crown Multi-Channel Controller](#3-king--crown-multi-channel-controller)
  - [4. Photo Booth & Backstage Lighting](#4-photo-booth--backstage-lighting)
- [EMQX MQTT Broker Setup](#-emqx-mqtt-broker-setup)
- [MQTT Topic Directory](#-mqtt-topic-directory)
- [Mobile App Setup (`Thamizh_Aruvi_App`)](#-mobile-app-setup-thamizh_aruvi_app)
- [Building the Android APK](#-building-the-android-apk)
- [ESP32 Firmware Flashing Guide](#-esp32-firmware-flashing-guide)
- [PCB Project TLA](#-pcb-project-tla)
- [Repository Structure](#-repository-structure)

---

## 🏛 System Architecture

The ecosystem relies on a **Dual-Sync Architecture**:
1. **EMQX MQTT Broker**: Sub-millisecond latency channel connecting mobile devices directly to physical ESP32 microcontroller nodes.
2. **Firebase Realtime Database**: Synchronizes real-time UI state across multiple mobile controllers simultaneously.

```mermaid
flowchart TD
    subgraph UI_Layer ["📱 Operator Control Layer"]
        App["Thamizh Aruvi Mobile App\n(React Native / Expo Router)"]
        Dashboard["EMQX Dashboard\n(Monitoring & Metrics)"]
    end

    subgraph Sync_Layer ["☁️ Cloud & Broker Infrastructure"]
        EMQX["EMQX MQTT Broker\nTCP :1883 | WS :8083"]
        Firebase["Firebase Realtime Database\n(UI Multi-Client State Sync)"]
    end

    subgraph HW_Layer ["⚡ Physical ESP32 Hardware Nodes"]
        ESP_Motor["ESP32 #1: Launch & Stage Controller\n- Curtain Motor (L298N)\n- Fog Machine (Pulse Relay)\n- 3x Stage Spotlights"]
        ESP_Lamps["ESP32 #2: Oil Lamps Controller\n- 9-Channel PWM Dimming\n- Pyramid Tree Relays/MOSFETs"]
        ESP_King["ESP32 #3–#8: King/Crown Controllers\n- Multi-Channel Choreographed LEDs\n- 6 Dynamic Light Patterns"]
    end

    App -->|WebSocket :8083/mqtt| EMQX
    App <-->|REST / Live DB Sync| Firebase
    EMQX -->|MQTT TCP :1883| ESP_Motor
    EMQX -->|MQTT TCP :1883| ESP_Lamps
    EMQX -->|MQTT TCP :1883| ESP_King
    Dashboard -.->|Admin Monitor :18083| EMQX
```

---

## 🔌 Subsystems & Hardware Pinouts

### 1. Launch Motor, Smoke & Stage Spotlights
*Firmware:* `esp32_firmware/launch_motor/launch_motor.ino`

Controls the main book/stage reveal curtain motor, timed fog/smoke release, and stage spotlights.

| Channel / Peripheral | ESP32 GPIO | Description / Mode |
| :--- | :--- | :--- |
| **Curtain Motor FWD** | `GPIO 26` | L298N IN / Relay (Forward curtain launch) |
| **Smoke Machine Power** | `GPIO 14` | Continuous power line (always energized) |
| **Smoke Pulse Trigger** | `GPIO 25` | 0.5s active-LOW trigger pulse to fire fog |
| **Stage Spotlight 1** | `GPIO 27` | High-power LED / Relay Spotlight 1 |
| **Stage Spotlight 2** | `GPIO 18` | High-power LED / Relay Spotlight 2 |
| **Stage Spotlight 3** | `GPIO 4` | High-power LED / Relay Spotlight 3 |

*Safety Features:* Motor features an auto-stop watchdog timer (default 5000ms, configurable over MQTT) to prevent mechanical strain.

---

### 2. 9-Lamp Pyramid Oil Lamp Tree
*Firmware:* `esp32_firmware/oil_lamps/oil_lamps.ino`

Drives 9 individual brass lamps forming the traditional pyramid ceremony lighting tree with 0–100% PWM brightness control.

| Lamp # | ESP32 GPIO | Board Header Reference |
| :---: | :---: | :--- |
| **Lamp 1** | `GPIO 14` | `J1_U_24` |
| **Lamp 2** | `GPIO 15` | `J1_U_23` |
| **Lamp 3** | `GPIO 26` | `J1_U_26` |
| **Lamp 4** | `GPIO 13` | `J1_U_21` |
| **Lamp 5** | `GPIO 22` | `J1_U_22` |
| **Lamp 6** | `GPIO 27` | `J1_U_25` |
| **Lamp 7** | `GPIO 25` | `J1_U_27` |
| **Lamp 8** | `GPIO 32` | `J1_U_28` |
| **Lamp 9** | `GPIO 33` | `J1_U_29` |

*Supports both Active-LOW relay boards and direct MOSFET/PWM drivers via `ACTIVE_LOW_RELAY` flag.*

---

### 3. King / Crown Multi-Channel Controller
*Firmware:* `esp32_firmware/king_control/king_control.ino`

Drives up to 6 synchronized crown nodes supporting individual channel patterns and 4 choreographed multi-stage loop sequences:

* **Dynamic Patterns**: `Solid`, `Breathing` (sine wave fade), `Wave` (channel chase), `Pulse` (strobe), `Fade In`, `Fade Out`.
* **Pre-Programmed Sequences (10s per stage)**:
  1. *Royal Entry*: Static Solid → Fade In → Wave Chase → Breathing.
  2. *Dramatic Build*: Breathing → Fade In → Wave → Strobe Pulse.
  3. *Wave & Pulse*: Wave Chase → Strobe Pulse → Fade Out → Solid.
  4. *Slow Grandeur*: Gentle Breathing & Cross-fades.

---

### 4. Photo Booth & Backstage Lighting
* **Photo Booth**: Dynamic RGB/warm LED patterns for guest photo capture (`kirus-108lights/photobooth/*`).
* **Backstage Lighting**: Synchronized background matrix illumination with speed and brightness tuning via `ta25stage/command`.
* **ESP-NOW Backdrop System**: The `esp32_firmware/Backdrop/ta25(ESP-NOW based)/` folder implements the wireless LED stage network. It follows a master-panel architecture where `src/master/main.cpp` handles Wi-Fi/MQTT and broadcasts commands, while `src/panel/main.cpp` receives those messages over ESP-NOW and drives the LED regions. Shared settings such as the Wi-Fi channel and common config values live in the `include/` and `src/` configuration files.

---

## 📡 EMQX MQTT Broker Setup

The system uses [EMQX](https://www.emqx.com/) as its central high-performance message broker.

### Run with Docker (Fastest)

```bash
docker run -d --name emqx \
  -p 1883:1883 \
  -p 8083:8083 \
  -p 8084:8084 \
  -p 8883:8883 \
  -p 18083:18083 \
  emqx/emqx:latest
```

### Port Mapping Summary

| Port | Protocol | Usage |
| :--- | :--- | :--- |
| **`1883`** | MQTT TCP | Used by all physical **ESP32 microcontrollers** |
| **`8083`** | MQTT WebSocket | Used by the **React Native / Expo mobile app** (`ws://<IP>:8083/mqtt`) |
| **`8084`** | MQTT Secure WebSocket | Used for WSS encrypted connections (`wss://<HOST>:8084/mqtt`) |
| **`18083`** | HTTP Dashboard | EMQX Web Console: `http://localhost:18083` *(Default: `admin` / `public`)* |

---

## 📬 MQTT Topic Directory

### Launch Motor & Stage Effects
| Topic | Payload Example | Function |
| :--- | :--- | :--- |
| `tamizhAruvi/motor/command` | `"OPEN"`, `"FORWARD"`, `"STOP"` | Curtain motor movement trigger |
| `tamizhAruvi/motor/speed` | `"0"` to `"100"` | Motor PWM percentage |
| `tamizhAruvi/motor/timeout` | `"5000"` (milliseconds) | Auto-stop duration |
| `tamizhAruvi/motor/smoke` | `"ON"`, `"OFF"` | Trigger 0.5s fog blast |
| `tamizhAruvi/motor/lights/all` | `"ON"`, `"OFF"` | Toggle all 3 stage spotlights |
| `tamizhAruvi/motor/lights/1` | `"ON"`, `"OFF"` | Toggle stage spotlight 1 (GPIO 27) |
| `tamizhAruvi/motor/lights/2` | `"ON"`, `"OFF"` | Toggle stage spotlight 2 (GPIO 18) |
| `tamizhAruvi/motor/lights/3` | `"ON"`, `"OFF"` | Toggle stage spotlight 3 (GPIO 4) |
| `tamizhAruvi/motor/status` | `RUNNING`, `STOPPED`, `ONLINE` | Telemetry from ESP32 |

### 9-Lamp Pyramid
| Topic | Payload Example | Function |
| :--- | :--- | :--- |
| `tamizhAruvi/lamps/all` | `"ON"`, `"OFF"` | Turn all 9 lamps ON / OFF |
| `tamizhAruvi/lamps/1` to `.../9` | `"ON"`, `"OFF"` | Individual lamp control |
| `tamizhAruvi/lamps/brightness`| `"0"` to `"100"` | Master PWM brightness slider |
| `tamizhAruvi/lamps/status` | Telemetry status | Device health status |

### King / Crown Control
| Topic | Payload Example | Function |
| :--- | :--- | :--- |
| `tamizhAruvi/kingcontrol/all` | `"ON"`, `"OFF"` | Master power switch |
| `tamizhAruvi/kingcontrol/pattern`| `"0"` to `"5"` | Select flash pattern (Solid, Wave, etc.) |
| `tamizhAruvi/kingcontrol/sequence`| `"0"` to `"3"` | Trigger 4-stage choreographed sequence |

---

## 📱 Mobile App Setup (`Thamizh_Aruvi_App`)

### 1. Prerequisites
- **Node.js** v18+ and `npm`
- **Expo Go** app installed on iOS / Android device

### 2. Install & Configure

```bash
# Navigate to the app directory
cd Thamizh_Aruvi_App

# Install all dependencies
npm install

# Setup environment variables
cp .env.example .env
```

Configure `.env` with your Firebase Realtime Database parameters:
```env
EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSy...
EXPO_PUBLIC_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
```

### 3. Start Development Server

```bash
npx expo start
```
* Press `w` to open web preview in browser.
* Scan the displayed terminal QR code using **Expo Go** on Android or Camera app on iOS.
* In the app **Settings** screen, configure your EMQX WebSocket Broker URL (e.g. `ws://192.168.1.100:8083/mqtt`).

---

## 📦 Building the Android APK

To build a standalone production or preview `.apk` file:

```bash
cd Thamizh_Aruvi_App

# Log in to your Expo account
npx eas login

# Run Android build
eas build -p android --profile preview
```

Detailed APK configuration, EAS credentials, and local build steps are documented in [APK_BUILD_GUIDE.md](./APK_BUILD_GUIDE.md).

---

## 💻 ESP32 Firmware Flashing Guide

1. Open **Arduino IDE** (or VSCode + PlatformIO).
2. Install the ESP32 board package:
   * **Board Manager URL**: `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   * Select board: **ESP32 Dev Module**.
3. Install required library:
   * **`PubSubClient`** by Nick O'Leary (via Arduino Library Manager).
4. Configure Wi-Fi & Broker IP in each `.ino` file:
   ```cpp
   const char* WIFI_SSID     = "Your_WiFi_Name";
   const char* WIFI_PASSWORD = "Your_WiFi_Password";
   const char* MQTT_HOST     = "192.168.1.X"; // IP of your EMQX Broker
   const uint16_t MQTT_PORT  = 1883;
   ```
5. Select the COM port and click **Upload**.

---

## 📂 Repository Structure

```
TamizhAruvi/
├── Thamizh_Aruvi_App/          # Cross-platform Mobile & Web App
│   ├── app/                    # Expo Router screens (tabs, lamps, motor, backstage, settings)
│   ├── src/                    # Services (MQTT, Firebase, WebSocket, Settings), UI components
│   ├── assets/                 # App icons, splash screens, and images
│   ├── app.json                # Expo configuration & permissions
│   └── package.json            # React Native dependencies & scripts
│
├── esp32_firmware/             # ESP32 C++ / Arduino Firmware
│   ├── Backdrop/               # Wireless LED stage lighting system
│   ├── launch_motor/           # Curtain Motor, Fog Machine pulse, 3 Stage Spotlights
│   ├── oil_lamps/              # 9-Lamp Pyramid with individual PWM dimming
│   └── Photo_booth/            # Photo booth lighting effects
│   
├── PCB_Project_TLA/            # PCB design documentation and board files
│   ├── README.md               # PCB project overview and file map
│   ├── PCB_Images/             # Board renderings for review
│   ├── Schematics.pdf          # Schematic export
│   └── Project Outputs for PCB_Project_TLA/
│
├── server/                     # Lightweight Node.js REST-to-MQTT proxy server
├── APK_BUILD_GUIDE.md          # Step-by-step Android APK build guide (EAS CLI)
├── REPORT.md                   # Full system architecture report
└── README.md                   # This documentation file
```

## 🧩 PCB Project TLA

 The board package includes the schematic, PCB layout, BOM data, constraints, and generated manufacturing outputs used to review and produce the hardware design.

---

