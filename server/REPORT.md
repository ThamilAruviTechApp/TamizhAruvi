# Tamizh Aruvi Backend Server & System Architecture — Comprehensive Project Report

## 1. Executive Summary

**Tamizh Aruvi (`tamizharuvi-server`)** is a lightweight, high-performance Node.js & Express REST-to-MQTT Proxy Server designed for the **Tamizh Aruvi Stage & Hardware Control System**.

The server serves as an intermediary bridge between client applications (specifically **Thamizh_Aruvi_App**, built with Expo/React Native) and physical IoT hardware devices (oil lamps, stage launch motor, photo booth lighting, and backstage LED sequences) deployed on stage.

### Key Objectives

- **Protocol Translation**: Translates standard HTTP/REST requests from web/mobile clients into low-latency MQTT messages targeted at microcontrollers (ESP32/ESP8266/Arduino).
- **Centralized Connection Management**: Manages persistent TCP/MQTT socket connections to the public EMQX MQTT broker (`broker.emqx.io`), alleviating client devices from handling raw socket lifecycle logic.
- **Resilient Fault Tolerance**: Provides non-blocking API endpoints with graceful fallbacks so mobile UI clients remain responsive even during broker disconnects or network latency.
- **Vercel Serverless Readiness**: Structured for deployment on Vercel Serverless Functions with native `@vercel/node` execution.

---

## 2. System Architecture & Component Interaction

```ts
+-------------------------------------------------------------------------+
|                      Tamizh Aruvi Client App                            |
|             (React Native / Expo / Web Browser UI)                      |
+-------------------+---------------------------------+-------------------+
                    |                                 |
     HTTP/REST      |                                 | Realtime Sync
 (Commands & Poll)  |                                 | (onValue listeners)
                    v                                 v
+-----------------------------------+   +---------------------------------+
|   Tamizh Aruvi Proxy Server       |   |   Firebase Realtime Database    |
|   (Express / Node.js on Vercel)   |   |   (State Persistence & UI Sync) |
+-----------------+-----------------+   +---------------------------------+
                  |
    MQTT Broker   | (TCP port 1883)
  (broker.emqx.io)|
                  v
+-------------------------------------------------------------------------+
|                        Physical Hardware Nodes                          |
|  - 9-Lamp Pyramid Oil Lamp Tree                                         |
|  - Stage Launch Motor (Up / Down / Speed)                               |
|  - Photo Booth Lighting Controls                                        |
|  - Backstage Stage LED Matrix (Sequences & Animations)                  |
+-------------------------------------------------------------------------+
```

### Dual-Sync System Strategy

1. **MQTT Command Bus (Hardware Control)**: Initiated via REST API calls from the client to `tamizharuvi-server`, which publishes payload topics directly to physical hardware nodes.
2. **Firebase Realtime Database (Multi-Client UI Sync)**: Updates real-time JSON trees (`deviceStates/*` and `stageState`) so all concurrent operators see synchronized UI states across their devices.

---

## 3. Server Codebase & File Responsibilities

The `server` codebase is minimalist, modular, and optimized for speed.

```js
server/
├── index.js             # Main application entry point, Express server & MQTT client logic
├── firebaseConfig.js    # Firebase Web SDK initialization configuration
├── package.json         # Dependencies, scripts, and TypeScript dev types
├── package-lock.json    # Dependency lockfile
└── vercel.json          # Vercel serverless deployment routing config
```

### File Details

| File Name | Description & Primary Functionality |
| :--- | :--- |
| **`index.js`** | Core Express application setup. Establishes CORS middleware, JSON parsing, MQTT connection listeners (`mqtt.connect`), publish handlers, connection status trackers, and server startup on port `8080` (or `process.env.PORT`). |
| **`firebaseConfig.js`** | Firebase Web v9 SDK configuration. Initializes Firebase app pointing to project `thamizh-aruvi` and Realtime Database `https://thamizh-aruvi-default-rtdb.firebaseio.com`. |
| **`vercel.json`** | Serverless function router. Maps all incoming HTTP requests `/(.*)` to `index.js` using `@vercel/node`. |
| **`package.json`** | Defines server metadata (`tamizharuvi-server`), start scripts (`node index.js`), and primary dependencies (`express`, `mqtt`, `cors`). |

---

## 4. API Endpoints Specification

All endpoints support cross-origin requests (`cors()`) and parse JSON request bodies (`express.json()`).

### 4.1 Health Check

- **Endpoint**: `GET /`
- **Description**: Returns operational status of the server and listed endpoints.
- **Response Format**:

  ```json
  {
    "status": "Server is running",
    "message": "TamizhAruvi MQTT proxy server is operational",
    "endpoints": ["/connect", "/disconnect", "/publish", "/status"]
  }
  ```

### 4.2 Connect to MQTT Broker

- **Endpoint**: `POST /connect`
- **Description**: Initiates a client connection to `mqtt://broker.emqx.io:1883`.
- **Success Response (Already Connected)**:

  ```json
  { "message": "Already connected to MQTT broker" }
  ```

- **Success Response (Newly Connected)**:

  ```json
  { "message": "Successfully connected to MQTT broker" }
  ```

- **Error Response (Connection Failure)**:

  ```json
  {
    "message": "Failed to connect to MQTT broker, using Firebase sync only",
    "error": "<error-details>"
  }
  ```

### 4.3 Disconnect from MQTT Broker

- **Endpoint**: `POST /disconnect`
- **Description**: Gracefully closes the active MQTT broker connection.
- **Success Response**:

  ```json
  { "message": "Successfully disconnected from MQTT broker" }
  ```

- **Response (Already Disconnected)**:

  ```json
  { "message": "Already disconnected" }
  ```

### 4.4 Connection Status Polling

- **Endpoint**: `GET /status`
- **Description**: Evaluates current MQTT client status. Used by client apps to render connection badges.
- **Response Formats**:
  - Connected: `{ "status": "connected" }`
  - Connecting / Reconnecting: `{ "status": "connecting" }`
  - Disconnected: `{ "status": "disconnected" }`

### 4.5 Publish Command

- **Endpoint**: `POST /publish`
- **Description**: Publishes a payload string to a designated MQTT topic.
- **Request Body**:

  ```json
  {
    "topic": "kirus-108lights/lamps/1/power",
    "message": "ON"
  }
  ```

- **Validation**: If `topic` or `message` is omitted, returns HTTP `400 Bad Request`.
- **Client Disconnected Handling**: If client is offline, returns HTTP `200` with `{ "message": "MQTT client is not connected, message not sent" }`. This prevents mobile UI runtime crashes.
- **Priority Logging**: Automatically filters and logs critical system commands containing `power`, `emergency`, `"ON"`, or `"OFF"`.
- **Success Response**:

  ```json
  { "message": "Successfully published to kirus-108lights/lamps/1/power" }
  ```

- **Error Response**: HTTP `500` with error payload if message publishing fails.

---

## 5. MQTT Topic & Hardware Schema

The proxy server routes messages for four distinct hardware subsystems:

### 5.1 Oil Lamps Subsystem (9-Lamp Pyramid)

- **Topics**: `kirus-108lights/lamps/{1..9}/power`
- **Payloads**: `"ON"` | `"OFF"`
- **Functionality**: Toggles individual lamps or bulk all-ON / all-OFF stage lighting setups.

### 5.2 Stage Launch Motor Subsystem

- **Speed Topic**: `tamizhAruvi/motor/speed`
  - **Payload**: Integer percentage (`"0"` to `"100"`)
- **Direction Topic**: `tamizhAruvi/motor/direction`
  - **Payload**: `"forward"` | `"reverse"` | `"stop"`

### 5.3 Photo Booth Subsystem

- **Power Topic**: `kirus-108lights/photobooth/power` -> `"ON"` | `"OFF"`
- **Brightness Topic**: `kirus-108lights/photobooth/brightness` -> `"0"` to `"100"`
- **Pattern Topic**: `kirus-108lights/photobooth/pattern` -> `"solid"`, `"breathing"`, `"wave"`, `"pulse"`, `"fade_in"`, `"fade_out"`

### 5.4 Backstage LED Matrix Subsystem

- **Topic**: `ta25stage/command`
- **Payload Format**: Stringified JSON object

  ```json
  {
    "sequence": 0,
    "effect": 1,
    "brightness": 128,
    "speed": 50
  }
  ```

---

## 6. Onboarding & Developer Guide

### 6.1 Prerequisites

- **Node.js**: v18.x or higher
- **npm**: v9.x or higher
- **Vercel CLI** (Optional, for serverless deployment testing): `npm install -g vercel`

### 6.2 Local Development Setup

1. **Navigate to the server directory**:

   ```bash
   cd /home/pratheep/Desktop/projects/TamizhAruvi/server
   ```

2. **Install dependencies**:

   ```bash
   npm install
   ```

3. **Start the local server**:

   ```bash
   npm start
   ```

   *The server will start on `http://localhost:8080`.*

4. **Verify Health Check**:

   ```bash
   curl http://localhost:8080/
   ```

5. **Test Connecting to MQTT Broker**:

   ```bash
   curl -X POST http://localhost:8080/connect
   ```

6. **Test Publishing a Message**:

   ```bash
   curl -X POST http://localhost:8080/publish \
     -H "Content-Type: application/json" \
     -d '{"topic": "kirus-108lights/lamps/1/power", "message": "ON"}'
   ```

### 6.3 Deployment to Vercel

To deploy or update the production backend API:

```bash
vercel --prod
```

*Vercel reads `vercel.json` and exposes `index.js` as an auto-scaling serverless HTTP endpoint.*

---

## 7. Security, Resiliency & Production Recommendations

1. **MQTT Broker Security**:
   - *Current*: Uses public broker `mqtt://broker.emqx.io:1883`.
   - *Recommendation*: Transition to a private MQTT broker (e.g. HiveMQ, AWS IoT Core, or self-hosted EMQX cluster) configured with SSL/TLS (`mqtts://`) and username/password authentication.
2. **Environment Variables**:
   - *Current*: Broker URL is hardcoded in `index.js`.
   - *Recommendation*: Extract `MQTT_BROKER_URL`, ports, and Firebase secret keys into `.env` file and load them via `process.env`.
3. **API Rate Limiting & Auth**:
   - *Current*: Endpoints are open with `cors()`.
   - *Recommendation*: Introduce express rate-limiting (`express-rate-limit`) and header API keys or Firebase Bearer Tokens for production deployments to prevent unauthorized stage control access.
4. **Connection Pooling**:
   - *Current*: Single global `client` reference.
   - *Recommendation*: In serverless mode, ensure connection persistence or auto-reconnect handles lambda cold starts gracefully.

---

*Report prepared for the Tamizh Aruvi Engineering Team.*
