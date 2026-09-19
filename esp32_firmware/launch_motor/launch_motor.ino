#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>

// =====================================================
//                 WIFI + MQTT CONFIGURATION
// =====================================================
const char* WIFI_SSID     = "Rajin";
const char* WIFI_PASSWORD = "12345678";

const char* MQTT_HOST     = "10.201.101.117";
const uint16_t MQTT_PORT  = 1883;

const char* MQTT_CLIENT_ID = "esp32_launch_motor_01";

// =====================================================
//              HARDWARE PINS (CUSTOM BOARD)
// =====================================================
// 1. Motor Forward Only:
#define PIN_MOTOR_FWD  26   // GPIO 26 -> L298N IN (Forward Curtain Launch)

// 2. Smoke / Fog Machine:
#define PIN_SMOKE      14   // GPIO 14 -> Smoke Machine Relay / Trigger

// 3. Stage Lights (3 independent channels):
#define PIN_LIGHT_1    27   // GPIO 27 -> Stage Spotlight 1
#define PIN_LIGHT_2    18   // GPIO 18 -> Stage Spotlight 2
#define PIN_LIGHT_3     4   // GPIO 4  -> Stage Spotlight 3

const int lightPins[3] = { PIN_LIGHT_1, PIN_LIGHT_2, PIN_LIGHT_3 };
bool lightStates[3]   = { false, false, false };

// =====================================================
//                     MQTT TOPICS
// =====================================================
const char* TOPIC_COMMAND        = "tamizhAruvi/motor/command";        // "OPEN", "FORWARD", "STOP"
const char* TOPIC_DIRECTION      = "tamizhAruvi/motor/direction";      // "open", "stop"
const char* TOPIC_POWER          = "tamizhAruvi/motor/power";          // "ON", "OFF"
const char* TOPIC_SPEED          = "tamizhAruvi/motor/speed";          // "0" - "100" (Percent)
const char* TOPIC_STATUS         = "tamizhAruvi/motor/status";         // "ONLINE", "RUNNING", "STOPPED"
const char* TOPIC_TIMEOUT        = "tamizhAruvi/motor/timeout";        // Auto-stop run duration in ms
const char* TOPIC_ONLINE         = "tamizhAruvi/motor/online";         // "ONLINE", "OFFLINE"
const char* TOPIC_HEARTBEAT      = "tamizhAruvi/motor/heartbeat";      // Pulse every 3s

const char* TOPIC_SMOKE          = "tamizhAruvi/motor/smoke";          // "BURST", "ON", "OFF"
const char* TOPIC_SMOKE_STATUS   = "tamizhAruvi/motor/smoke/status";   // "ON", "OFF"

const char* TOPIC_LIGHTS_ALL     = "tamizhAruvi/motor/lights/all";     // "ON", "OFF"
const char* TOPIC_LIGHT_1        = "tamizhAruvi/motor/lights/1";       // "ON", "OFF"
const char* TOPIC_LIGHT_2        = "tamizhAruvi/motor/lights/2";       // "ON", "OFF"
const char* TOPIC_LIGHT_3        = "tamizhAruvi/motor/lights/3";       // "ON", "OFF"

// =====================================================
//                 TIMING & STATE CONFIG
// =====================================================
unsigned long motorRunDuration = 5000; // Default 5 seconds auto-stop
bool motorRunning = false;
unsigned long motorStartTime = 0;
int motorSpeed = 75; // Default speed percentage (0 - 100)

// Smoke timer state
bool smokeActive = false;
unsigned long smokeStartTime = 0;
unsigned long smokeDuration = 10000; // 10 seconds burst

unsigned long lastMqttAttempt = 0;
unsigned long lastHeartbeat = 0;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// =====================================================
//                  MOTOR CONTROL
// =====================================================
void applyMotorHardware(bool running, int speedPercent) {
  int pwm = map(constrain(speedPercent, 0, 100), 0, 100, 0, 255);

  if (!running || pwm == 0) {
    analogWrite(PIN_MOTOR_FWD, 0);
    digitalWrite(PIN_MOTOR_FWD, LOW);
  } else {
    analogWrite(PIN_MOTOR_FWD, pwm);
  }
}

void openMotor() {
  motorRunning = true;
  motorStartTime = millis();

  applyMotorHardware(true, motorSpeed);
  Serial.printf("[MOTOR] FORWARD / OPEN at %d%% speed\n", motorSpeed);

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "RUNNING", true);
    mqtt.publish(TOPIC_POWER, "ON", true);
    mqtt.publish(TOPIC_DIRECTION, "open", true);
  }
}

void stopMotor() {
  motorRunning = false;
  applyMotorHardware(false, 0);
  Serial.println("[MOTOR] HALTED / STOPPED");

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "STOPPED", true);
    mqtt.publish(TOPIC_POWER, "OFF", true);
    mqtt.publish(TOPIC_DIRECTION, "stop", true);
  }
}

void setMotorSpeed(int newSpeed) {
  motorSpeed = constrain(newSpeed, 0, 100);
  Serial.printf("[MOTOR] Speed updated to: %d%%\n", motorSpeed);

  if (motorRunning) {
    if (motorSpeed == 0) {
      stopMotor();
    } else {
      applyMotorHardware(true, motorSpeed);
    }
  }
}

void updateMotorTimeout() {
  if (!motorRunning) return;

  if (motorRunDuration > 0) {
    unsigned long elapsed = millis() - motorStartTime;
    if (elapsed >= motorRunDuration) {
      Serial.printf("[MOTOR] Auto-stop reached (%lu ms >= %lu ms). Halting safely!\n",
                    elapsed, motorRunDuration);
      stopMotor();
    }
  }
}

// =====================================================
//                  SMOKE CONTROL (GPIO 14)
// =====================================================
void setSmoke(bool on, unsigned long durationMs = 0) {
  smokeActive = on;
  smokeDuration = durationMs;
  smokeStartTime = millis();

  digitalWrite(PIN_SMOKE, on ? HIGH : LOW);
  Serial.printf("[SMOKE] GPIO 14 -> %s (Duration: %lu ms)\n", on ? "ON" : "OFF", durationMs);

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_SMOKE_STATUS, on ? "ON" : "OFF", true);
  }
}

void updateSmokeTimeout() {
  if (!smokeActive || smokeDuration == 0) return;

  if (millis() - smokeStartTime >= smokeDuration) {
    Serial.println("[SMOKE] Burst timer completed. Turning off.");
    setSmoke(false, 0);
  }
}

// =====================================================
//             STAGE LIGHTS CONTROL (27, 18, 4)
// =====================================================
void setLight(int index, bool on) {
  if (index < 0 || index > 2) return;

  lightStates[index] = on;
  digitalWrite(lightPins[index], on ? HIGH : LOW);
  Serial.printf("[LIGHT %d] GPIO %d -> %s\n", index + 1, lightPins[index], on ? "ON" : "OFF");

  if (mqtt.connected()) {
    String topic = "tamizhAruvi/motor/lights/" + String(index + 1) + "/status";
    mqtt.publish(topic.c_str(), on ? "ON" : "OFF", true);
  }
}

void setAllLights(bool on) {
  for (int i = 0; i < 3; i++) {
    lightStates[i] = on;
    digitalWrite(lightPins[i], on ? HIGH : LOW);
  }
  Serial.printf("[ALL LIGHTS] All 3 stage lights -> %s\n", on ? "ON" : "OFF");

  if (mqtt.connected()) {
    mqtt.publish("tamizhAruvi/motor/lights/all/status", on ? "ON" : "OFF", true);
    for (int i = 0; i < 3; i++) {
      String topic = "tamizhAruvi/motor/lights/" + String(i + 1) + "/status";
      mqtt.publish(topic.c_str(), on ? "ON" : "OFF", true);
    }
  }
}

// =====================================================
//               EMERGENCY STOP (HALT ALL)
// =====================================================
void emergencyStopAll() {
  Serial.println("[SAFETY] EMERGENCY STOP TRIGGERED! HALTING ALL PERIPHERALS!");
  stopMotor();
  setSmoke(false, 0);
  setAllLights(false);
}

// =====================================================
//                  MQTT CALLBACK
// =====================================================
String normalizePayload(byte* payload, unsigned int length) {
  String msg = "";
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }
  msg.trim();
  return msg;
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String topicStr = String(topic);
  String msg = normalizePayload(payload, length);
  String upperMsg = msg;
  upperMsg.toUpperCase();

  Serial.printf("[MQTT RX] %s -> %s\n", topicStr.c_str(), msg.c_str());

  // 1. EMERGENCY STOP
  if (topicStr.indexOf("emergency-stop") >= 0) {
    emergencyStopAll();
    return;
  }

  // 2. MOTOR COMMAND
  if (topicStr.endsWith("/motor/command") || topicStr.endsWith("/motor/direction")) {
    if (upperMsg == "OPEN" || upperMsg == "FORWARD" || upperMsg == "ON" || upperMsg == "START") {
      openMotor();
    } else if (upperMsg == "STOP" || upperMsg == "HALT" || upperMsg == "OFF") {
      stopMotor();
    }
    return;
  }

  // 3. MOTOR SPEED
  if (topicStr.endsWith("/motor/speed")) {
    int parsedSpeed = msg.toInt();
    if (parsedSpeed >= 0 && parsedSpeed <= 100) {
      setMotorSpeed(parsedSpeed);
    }
    return;
  }

  // 4. MOTOR TIMEOUT
  if (topicStr.endsWith("/motor/timeout")) {
    long parsedTimeout = msg.toInt();
    if (parsedTimeout >= 0) {
      motorRunDuration = (unsigned long)parsedTimeout;
      Serial.printf("[MOTOR] Timeout updated to: %lu ms\n", motorRunDuration);
    }
    return;
  }

  // 5. SMOKE MACHINE (GPIO 14)
  if (topicStr.endsWith("/motor/smoke")) {
    if (upperMsg == "BURST") {
      setSmoke(true, 10000); // 10 seconds auto-shutoff burst
    } else if (upperMsg == "ON" || upperMsg == "1" || upperMsg == "TRUE") {
      setSmoke(true, 0);    // Continuous until toggled off
    } else if (upperMsg == "OFF" || upperMsg == "0" || upperMsg == "FALSE") {
      setSmoke(false, 0);
    }
    return;
  }

  // 6. STAGE LIGHTS (GPIO 27, 18, 4)
  if (topicStr.endsWith("/motor/lights/all") || topicStr.endsWith("/motor/light")) {
    bool turnOn = (upperMsg == "ON" || upperMsg == "1" || upperMsg == "TRUE");
    setAllLights(turnOn);
    return;
  }

  if (topicStr.endsWith("/motor/lights/1")) {
    setLight(0, (upperMsg == "ON" || upperMsg == "1"));
    return;
  }
  if (topicStr.endsWith("/motor/lights/2")) {
    setLight(1, (upperMsg == "ON" || upperMsg == "1"));
    return;
  }
  if (topicStr.endsWith("/motor/lights/3")) {
    setLight(2, (upperMsg == "ON" || upperMsg == "1"));
    return;
  }
}

// =====================================================
//                     WIFI SETUP
// =====================================================
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.printf("Connecting WiFi to '%s'...\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 25) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWiFi Connected!");
    Serial.print("ESP32 IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nWiFi connection failed! Retrying in loop.");
  }
}

// =====================================================
//                     MQTT SETUP
// =====================================================
void connectMqtt() {
  if (mqtt.connected()) return;

  unsigned long now = millis();
  if (now - lastMqttAttempt < 3000) return;
  lastMqttAttempt = now;

  Serial.printf("Connecting to MQTT Broker [%s:%d] as '%s'...\n", MQTT_HOST, MQTT_PORT, MQTT_CLIENT_ID);

  // Fast keepAlive (5s) + LWT OFFLINE
  mqtt.setKeepAlive(5);

  if (mqtt.connect(MQTT_CLIENT_ID, TOPIC_ONLINE, 1, true, "OFFLINE")) {
    Serial.println("MQTT Connected successfully!");

    // Subscribe to commands
    mqtt.subscribe(TOPIC_COMMAND);
    mqtt.subscribe(TOPIC_SPEED);
    mqtt.subscribe(TOPIC_TIMEOUT);
    mqtt.subscribe(TOPIC_SMOKE);
    mqtt.subscribe(TOPIC_LIGHTS_ALL);
    mqtt.subscribe("tamizhAruvi/motor/light");
    mqtt.subscribe(TOPIC_LIGHT_1);
    mqtt.subscribe(TOPIC_LIGHT_2);
    mqtt.subscribe(TOPIC_LIGHT_3);
    mqtt.subscribe("tamizhAruvi/system/emergency-stop");

    // Announce online status (retained)
    mqtt.publish(TOPIC_ONLINE, "ONLINE", true);
    mqtt.publish(TOPIC_STATUS, "STOPPED", true);

    Serial.println("Subscribed to motor, smoke, and light channels.");
  } else {
    Serial.printf("MQTT connection failed! rc = %d. Will retry.\n", mqtt.state());
  }
}

// =====================================================
//                     ARDUINO SETUP
// =====================================================
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n=================================");
  Serial.println("   Thamizharuvi 2026 Launch Rig  ");
  Serial.println("   Motor (P26) | Smoke (P14)    ");
  Serial.println("   Lights (P27, P18, P4)         ");
  Serial.println("=================================");

  // Initialize motor pin (Forward only on GPIO 26)
  pinMode(PIN_MOTOR_FWD, OUTPUT);
  digitalWrite(PIN_MOTOR_FWD, LOW);
  analogWrite(PIN_MOTOR_FWD, 0);

  // Initialize smoke machine pin (GPIO 14)
  pinMode(PIN_SMOKE, OUTPUT);
  digitalWrite(PIN_SMOKE, LOW);

  // Initialize 3 stage light pins (GPIO 27, 18, 4)
  for (int i = 0; i < 3; i++) {
    pinMode(lightPins[i], OUTPUT);
    digitalWrite(lightPins[i], LOW);
  }

  // Network setup
  connectWiFi();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  connectMqtt();
}

// =====================================================
//                     ARDUINO LOOP
// =====================================================
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  if (!mqtt.connected()) {
    connectMqtt();
  } else {
    mqtt.loop();

    // Heartbeat tick every 3 seconds for instant online detection
    unsigned long now = millis();
    if (now - lastHeartbeat >= 3000) {
      lastHeartbeat = now;
      mqtt.publish(TOPIC_HEARTBEAT, String(now).c_str(), false);
    }
  }

  // Service non-blocking auto-stop timers
  updateMotorTimeout();
  updateSmokeTimeout();
}
