# Tamizh Aruvi Control Center — System Documentation & Onboarding Guide

## 1. Executive Summary

**Tamizh Aruvi (Thamizh_Aruvi_App)** is a cross-platform Mobile and Web application built with **React Native**, **Expo SDK 54**, **Expo Router v6**, **TypeScript**, and **Gluestack UI**.

The app functions as a real-time control center for stage lighting, photo booth lighting, oil lamps, and a main launch motor. It employs a **hybrid architecture** combining **Firebase Realtime Database** for multi-user state synchronization and a **Vercel-hosted REST-to-MQTT backend API** (`https://tamizh-aruvi.vercel.app`) to send commands directly to IoT hardware.

---

## 2. High-Level Architecture & Communication System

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

### 2.1 Dual-Sync Architecture

1. **Firebase Realtime Database (`src/services/firebase.ts`)**:
   - Primary data store for real-time state persistence and UI synchronization across multiple connected client devices.
   - Real-time listeners (`onValue`) automatically synchronize UI controls when another operator alters a state.
2. **REST / MQTT API Bridge (`src/services/api.ts`)**:
   - Communicates with physical IoT devices via backend endpoints (`/connect`, `/disconnect`, `/status`, `/publish`).
   - Translates app actions into MQTT payloads target topics (`ta25stage/command`, `kirus-108lights/*`).

### 2.2 Fault Tolerance & Development Mode (`src/utils/devConfig.ts`)

- **Development Fallback**: `DEV_CONFIG.DEVELOPMENT_MODE = true` and `SKIP_CONNECTION_CHECKS = true` allow full UI interaction and testing even if the MQTT broker/backend is offline.
- **Graceful Degradation**: If an MQTT publish attempt fails or times out, the app logs the issue safely without crashing and continues operating via Firebase sync.

---

## 3. Directory & File Structure Overview

```js
Thamizh_Aruvi_App/
├── app/                        # Expo Router Pages & Navigation (File-based Routing)
│   ├── (tabs)/                 # Tab Navigation Group
│   │   ├── _layout.tsx         # Bottom Tab Bar Navigation & Header Config
│   │   ├── index.tsx           # Home Dashboard & MQTT Connection Management
│   │   ├── lamps.tsx           # 9-Lamp Tree Controller Screen
│   │   ├── motor.tsx           # Launch Motor Speed & Direction Screen
│   │   ├── photobooth.tsx      # Photo Booth Lighting & Pattern Screen
│   │   └── backstage.tsx      # Backstage LED Sequence & Effect Screen
│   ├── +html.tsx               # Web Root HTML Container & Dark Mode Fallback
│   └── _layout.tsx             # Root Application Layout, Fonts & Splash Screen
├── src/                        # Core Application Source Code
│   ├── components/             # Reusable Visual UI Components
│   │   ├── BrightnessSlider.tsx  # Gluestack Range Slider Component
│   │   ├── ConnectionChip.tsx  # Dynamic Connection Status Pill Badge
│   │   ├── LampButton.tsx        # Animated Glowing Lamp Button
│   │   ├── MotorControls.tsx     # Directional Motor Control Panel (UP/DOWN/STOP)
│   │   ├── PatternPicker.tsx     # Horizontal Light Pattern Selector
│   │   ├── SequenceButton.tsx    # Single Sequence Preset Button
│   │   └── SequenceButtons.tsx   # Row Component for Sequences (0-3)
│   ├── context/
│   │   └── ConnectionContext.tsx # MQTT Connection Status State & Polling Provider
│   ├── hooks/
│   │   └── useDebounce.ts       # Custom Debouncing Hook for High-Frequency Inputs
│   ├── providers/
│   │   └── GluestackUIProvider.tsx # UI Component Library Theme Provider
│   ├── services/
│   │   ├── api.ts              # REST API Client for MQTT Bridge Service
│   │   └── firebase.ts         # Firebase Realtime DB SDK Setup & Methods
│   └── utils/
│       ├── colors.ts           # Modern Design System Color Palette (Indigo/Emerald)
│       ├── devConfig.ts        # Development Environment & Feature Flags
│       ├── fonts.ts            # Typography Hierarchy & Weights
│       ├── theme.ts            # Complete Design System Tokens (Spacing, Shadows)
│       └── topics.ts           # MQTT Topic Dictionary Constants
├── constants/
│   └── Colors.ts               # Standard Expo Default Theme Colors
├── assets/                     # Project Fonts and Static Media Assets
├── app.json                    # Expo Application Configuration
├── package.json                # Project Dependencies & npm Scripts
├── tsconfig.json               # TypeScript Compiler Configuration
└── eslint.config.js            # Linter Rules Configuration
```

---

## 4. File Responsibilities & Key Components

### 4.1 Routing & Navigation (`app/`)

| File Path                   | Role & Responsibilities                                                                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/_layout.tsx`           | Root application entry point. Handles font loading (`SpaceMono`), hides splash screen, initializes `SafeAreaProvider`, `StatusBar`, `GestureHandlerRootView`, and sets up the root stack navigator. |
| `app/(tabs)/_layout.tsx`    | Bottom tab bar layout. Renders bottom tabs (Home, Photobooth, Lamps, Motor, Backstage), wraps tabs with `ConnectionProvider`, and displays `ConnectionChip` in the header.                          |
| `app/+html.tsx`             | Web-only root HTML document for static rendering, meta tags, and body background color resets.                                                                                                      |
| `app/(tabs)/index.tsx`      | **Home Dashboard**: Displays system connection status (`CONNECTED`, `DISCONNECTED`, `CONNECTING`), Connect/Disconnect control buttons, and quick navigation cards to sub-systems.                   |
| `app/(tabs)/lamps.tsx`      | **Oil Lamps Screen**: Controls 9 individual oil lamps arranged in a vertical pyramid tree structure. Supports single-lamp toggling, "All ON", "All OFF", optimistic UI updates, and error rollback. |
| `app/(tabs)/motor.tsx`      | **Launch Motor Screen**: Controls main stage motor direction (UP/FORWARD, DOWN/REVERSE, STOP) and debounced speed adjustments.                                                                      |
| `app/(tabs)/photobooth.tsx` | **Photo Booth Screen**: Power switch, brightness control (0–100%), pattern selector (Solid, Breathing, Wave, Pulse, Fade In, Fade Out), and settings reset.                                         |
| `app/(tabs)/backstage.tsx`  | **Backstage LEDs Screen**: Advanced stage LED controller with Enable switch, dual Brightness/Speed sliders, Pattern selector, and Sequence presets (0–3).                                           |

### 4.2 Application Services & Context (`src/services/`, `src/context/`)

| File Path                           | Role & Responsibilities                                                                                                                                                                                                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/services/api.ts`               | REST API service targeting backend URL `https://tamizh-aruvi.vercel.app`. Contains endpoints: `connect()`, `disconnect()`, `getStatus()`, `publish(topic, message)`, and `publishStageCommand(command)`. Features rate-limited error logging to keep console clean.               |
| `src/services/firebase.ts`          | Firebase Realtime DB SDK initializer (`thamizh-aruvi-default-rtdb.firebaseio.com`). Encapsulates data access for `stageState` and `deviceStates/*` with helper objects for `lamps`, `photobooth`, `backstage`, and `motor`. Detects value changes to prevent redundant DB writes. |
| `src/context/ConnectionContext.tsx` | React Context providing `connectionStatus` and `isConnected` globally. Polls `/status` endpoint every 3 seconds to maintain accurate server connectivity state.                                                                                                                   |

### 4.3 UI Components (`src/components/`)

| File Path              | Role & Responsibilities                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BrightnessSlider.tsx` | Custom range slider powered by Gluestack UI. Displays label, percentage feedback, and an icon thumb.                                                   |
| `ConnectionChip.tsx`   | Compact status badge component showing connection state with distinct color coding (Green=Connected, Yellow=Connecting, Gray=Disconnected, Red=Error). |
| `LampButton.tsx`       | Circular lamp button with pulsing glow animations (native), state indicators (ON/OFF/WAIT), and scale press animations.                                |
| `MotorControls.tsx`    | Directional motor control panel featuring large UP, DOWN, and STOP touch targets with state indicators.                                                |
| `PatternPicker.tsx`    | Horizontal scrollable list for choosing lighting patterns with custom icons and labels.                                                                |
| `SequenceButton.tsx`   | Square numeric button for selecting stage animation sequence steps (0–3).                                                                              |
| `SequenceButtons.tsx`  | Row wrapper that renders sequence selection buttons.                                                                                                   |

### 4.4 Custom Hooks & Utilities (`src/hooks/`, `src/utils/`)

| File Path                  | Role & Responsibilities                                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/hooks/useDebounce.ts` | Custom React hook that throttles rapid value changes (e.g. slider inputs) by a configurable delay (default 250ms) before triggering network writes. |
| `src/utils/colors.ts`      | Modern Material 3 inspired color palette (Indigo primary `#6366F1`, Emerald success `#10B981`, Amber accent `#F59E0B`).                             |
| `src/utils/fonts.ts`       | Typography scale, weight mapping, and font family definitions.                                                                                      |
| `src/utils/theme.ts`       | Comprehensive design tokens including spacing scale (4px grid), border radii, elevation shadows, touch target guidelines, button, and card styles.  |
| `src/utils/devConfig.ts`   | Configuration flag controller (`DEVELOPMENT_MODE`, `MOCK_DATA_MODE`, `SKIP_CONNECTION_CHECKS`).                                                     |
| `src/utils/topics.ts`      | Centralized MQTT topic dictionary constants under `kirus-108lights/` namespace.                                                                     |

---

## 5. Hardware Payload & Topic Schema

### 5.1 Stage Command Payload Format

Used by Backstage LED controller sent to topic `ta25stage/command`:

```json
{
  "sequence": 0, // Sequence index (0, 1, 2, 3)
  "effect": 0, // Pattern number (0: Solid, 1: Breathing, 2: Wave, etc.)
  "brightness": 50, // Brightness level (0 - 255)
  "speed": 50 // Animation speed (0 - 100)
}
```

### 5.2 Device State Paths & Topics

- **Oil Lamps**:
  - Firebase DB path: `deviceStates/tamizhAruvi_lamps_lamp{1..9}`
  - MQTT Topic: `kirus-108lights/lamps/{1..9}/power` (`"ON"` / `"OFF"`)
- **Launch Motor**:
  - Speed DB path: `deviceStates/tamizhAruvi_motor_speed` -> Topic: `tamizhAruvi/motor/speed`
  - Direction DB path: `deviceStates/tamizhAruvi_motor_direction` -> Topic: `tamizhAruvi/motor/direction` (`"forward"`, `"reverse"`, `"stop"`)
- **Photo Booth**:
  - Power DB path: `deviceStates/tamizhAruvi_photobooth_power`
  - Brightness DB path: `deviceStates/tamizhAruvi_photobooth_brightness`
  - Pattern DB path: `deviceStates/tamizhAruvi_photobooth_pattern`

---

## 6. Onboarding & Developer Guide for New Team

### 6.1 Prerequisites

- **Node.js**: v18.x or higher
- **Package Manager**: `npm` (v9+)
- **Mobile Development Tools** (optional for native testing):
  - **Android**: Android Studio & Android Emulator or physical device with **Expo Go** app.
  - **iOS**: macOS with Xcode & iOS Simulator or physical iPhone with **Expo Go** app.

### 6.2 Step-by-Step Environment Setup

1. **Clone the Repository**:

   ```bash
   git clone <repository-url>
   cd Thamizh_Aruvi_App
   ```

2. **Install Dependencies**:

   ```bash
   npm install
   ```

3. **Start the Development Server**:

   ```bash
   npx expo start
   ```

4. **Run on Desired Target Platform**:
   - Press `w` in terminal for **Web**.
   - Press `a` in terminal for **Android Emulator**.
   - Press `i` in terminal for **iOS Simulator**.
   - Scan the terminal QR code using **Expo Go** app on a physical mobile device.

### 6.3 Code Conventions & Development Practices

- **UI Modifications**: Always utilize design tokens from `Theme` in `@/src/utils/theme` (colors, spacing, typography) to preserve visual consistency.
- **State Updates**: When adding a new hardware control feature, remember to update **both**:
  1. Firebase state via `FirebaseService` (enables instant multi-device sync).
  2. MQTT command via `publish()` or `publishStageCommand()` in `api.ts` (enables physical hardware trigger).
- **Throttling Inputs**: Use `useDebounce` hook for any continuous input controls (sliders, color pickers) to prevent flooding Firebase DB and MQTT broker.
- **Offline / Isolated Testing**: Set `DEV_CONFIG.DEVELOPMENT_MODE = true` in `src/utils/devConfig.ts` to test UI features without requiring a connected backend MQTT server.

---

_Documentation compiled for the Tamizh Aruvi Engineering Team._
