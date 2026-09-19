#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>

// =====================================================
//                 WIFI + MQTT CONFIGURATION
// =====================================================
const char* WIFI_SSID     = "Suki";
const char* WIFI_PASSWORD = "12345678";

const char* MQTT_HOST     = "10.132.108.117";
const uint16_t MQTT_PORT  = 1883;

const char* MQTT_CLIENT_ID = "esp32_launch_motor_01";

// =====================================================
//                     MQTT TOPICS
// =====================================================
// Published & Subscribed topics (tamizhAruvi namespace)
const char* TOPIC_COMMAND   = "tamizhAruvi/motor/command";    // "OPEN", "FORWARD", "REVERSE", "STOP"
const char* TOPIC_DIRECTION = "tamizhAruvi/motor/direction";  // "open", "forward", "reverse", "stop"
const char* TOPIC_POWER     = "tamizhAruvi/motor/power";      // "ON", "OFF"
const char* TOPIC_SPEED     = "tamizhAruvi/motor/speed";      // "0" - "100" (Percent)
const char* TOPIC_STATUS    = "tamizhAruvi/motor/status";     // "ONLINE", "RUNNING", "STOPPED", "OFFLINE"
const char* TOPIC_TIMEOUT   = "tamizhAruvi/motor/timeout";    // Auto-stop run duration in ms (0 = continuous)

// =====================================================
//              HARDWARE WIRING (NodeMCU ESP-32S)
// =====================================================
// Connect your wires to these exact pins labeled on your board:
// Red Wire    ---> Pin labeled 'P27' (GPIO 27) -> L298N IN1
// Orange Wire ---> Pin labeled 'P26' (GPIO 26) -> L298N IN2
// Green Wire  ---> Pin labeled 'GND'           -> L298N GND (Common Ground)
//
// SPEED CONTROL:
// Keep the jumper ON the ENA header on L298N.
// Speed is controlled smoothly via PWM directly on IN1 / IN2.
#define MOTOR_IN1 25
#define MOTOR_IN2 26

// =====================================================
//               TIMING & SAFETY CONFIG
// =====================================================
// Default motor run duration in milliseconds (5000 = 5 seconds)
// Set to 0 if you want the motor to run continuously until the STOP button is pressed.
// Can also be updated dynamically via MQTT topic "tamizhAruvi/motor/timeout".
unsigned long motorRunDuration = 5000;

// =====================================================
//                      STATE
// =====================================================
enum MotorDirection {
  MOTOR_STOP = 0,
  MOTOR_OPEN = 1,    // Forward / Curtain opening
  MOTOR_CLOSE = 2    // Reverse / Curtain closing
};

MotorDirection currentDirection = MOTOR_STOP;
bool motorRunning = false;
unsigned long motorStartTime = 0;
int motorSpeed = 75; // Default speed percentage (0 - 100)

unsigned long lastMqttAttempt = 0;
unsigned long lastHeartbeat = 0;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// Convert speed percentage (0-100) to 8-bit PWM value (0-255)
int getPwmDuty() {
  int pct = constrain(motorSpeed, 0, 100);
  return map(pct, 0, 100, 0, 255);
}

// =====================================================
//                  MOTOR HARDWARE DRIVER
// =====================================================
void applyMotorHardware(MotorDirection dir, int speedPercent) {
  int pwm = map(constrain(speedPercent, 0, 100), 0, 100, 0, 255);

  if (dir == MOTOR_STOP || pwm == 0) {
    // Both inputs LOW -> Coast / Fast stop
    analogWrite(MOTOR_IN1, 0);
    digitalWrite(MOTOR_IN1, LOW);
    analogWrite(MOTOR_IN2, 0);
    digitalWrite(MOTOR_IN2, LOW);
#ifdef MOTOR_ENA
    analogWrite(MOTOR_ENA, 0);
    digitalWrite(MOTOR_ENA, LOW);
#endif
  } else if (dir == MOTOR_OPEN) {
    // Forward / Open
#ifdef MOTOR_ENA
    digitalWrite(MOTOR_IN1, HIGH);
    digitalWrite(MOTOR_IN2, LOW);
    analogWrite(MOTOR_ENA, pwm);
#else
    analogWrite(MOTOR_IN1, pwm);
    digitalWrite(MOTOR_IN2, LOW);
#endif
  } else if (dir == MOTOR_CLOSE) {
    // Reverse / Close
#ifdef MOTOR_ENA
    digitalWrite(MOTOR_IN1, LOW);
    digitalWrite(MOTOR_IN2, HIGH);
    analogWrite(MOTOR_ENA, pwm);
#else
    digitalWrite(MOTOR_IN1, LOW);
    analogWrite(MOTOR_IN2, pwm);
#endif
  }
}

// =====================================================
//                  MOTOR HIGH-LEVEL CONTROL
// =====================================================

// Stop motor immediately
void stopMotor() {
  currentDirection = MOTOR_STOP;
  motorRunning = false;
  applyMotorHardware(MOTOR_STOP, 0);

  Serial.println("[MOTOR] State: STOPPED");

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "STOPPED", true);
    mqtt.publish(TOPIC_POWER, "OFF", true);
    mqtt.publish(TOPIC_DIRECTION, "stop", true);
  }
}

// Run motor in OPEN (Forward) direction
void openMotor() {
  // If already opening, DO NOT reset the 5-second timer!
  if (motorRunning && currentDirection == MOTOR_OPEN) {
    return;
  }

  currentDirection = MOTOR_OPEN;
  motorRunning = true;
  motorStartTime = millis();

  // If speed was set to 0, use safe default 75%
  if (motorSpeed <= 0) {
    motorSpeed = 75;
  }

  applyMotorHardware(MOTOR_OPEN, motorSpeed);

  Serial.printf("[MOTOR] State: OPEN / RUNNING (Speed: %d%% | PWM: %d | Timeout: %lu ms)\n",
                motorSpeed, getPwmDuty(), motorRunDuration);

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "RUNNING", true);
    mqtt.publish(TOPIC_POWER, "ON", true);
    mqtt.publish(TOPIC_DIRECTION, "open", true);
  }
}

// Run motor in CLOSE (Reverse) direction
void closeMotor() {
  if (motorRunning && currentDirection == MOTOR_CLOSE) {
    return;
  }

  currentDirection = MOTOR_CLOSE;
  motorRunning = true;
  motorStartTime = millis();

  if (motorSpeed <= 0) {
    motorSpeed = 75;
  }

  applyMotorHardware(MOTOR_CLOSE, motorSpeed);

  Serial.printf("[MOTOR] State: CLOSE / REVERSE (Speed: %d%% | PWM: %d | Timeout: %lu ms)\n",
                motorSpeed, getPwmDuty(), motorRunDuration);

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "RUNNING", true);
    mqtt.publish(TOPIC_POWER, "ON", true);
    mqtt.publish(TOPIC_DIRECTION, "reverse", true);
  }
}

// Update speed while running (or set preset)
void setSpeed(int newSpeed) {
  motorSpeed = constrain(newSpeed, 0, 100);
  Serial.printf("[MOTOR] Speed updated to: %d%%\n", motorSpeed);

  if (motorRunning) {
    if (motorSpeed == 0) {
      stopMotor();
    } else {
      applyMotorHardware(currentDirection, motorSpeed);
    }
  }
}

// Check auto-stop timer
void updateMotorTimeout() {
  if (!motorRunning) return;

  // If motorRunDuration is 0, motor runs indefinitely until user presses STOP
  if (motorRunDuration > 0) {
    unsigned long elapsed = millis() - motorStartTime;
    if (elapsed >= motorRunDuration) {
      Serial.printf("[MOTOR] Auto-stop timer reached (%lu ms elapsed >= %lu ms limit). Halting motor safely!\n",
                    elapsed, motorRunDuration);
      stopMotor();
    }
  }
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

  // ================= 1. EMERGENCY STOP =================
  if (topicStr.indexOf("emergency-stop") >= 0) {
    Serial.println("[SAFETY] EMERGENCY STOP TRIGGERED!");
    stopMotor();
    return;
  }

  // ================= 2. COMMAND TOPIC =================
  if (topicStr.endsWith("/motor/command")) {
    if (upperMsg == "OPEN" || upperMsg == "FORWARD") {
      openMotor();
    } else if (upperMsg == "CLOSE" || upperMsg == "REVERSE" || upperMsg == "BACKWARD") {
      closeMotor();
    } else if (upperMsg == "STOP" || upperMsg == "HALT" || upperMsg == "OFF") {
      stopMotor();
    }
  }

  // ================= 3. SPEED TOPIC =================
  else if (topicStr.endsWith("/motor/speed")) {
    int parsedSpeed = msg.toInt();
    setSpeed(parsedSpeed);
  }

  // ================= 4. TIMEOUT TOPIC =================
  else if (topicStr.endsWith("/motor/timeout") || topicStr.endsWith("/motor/duration")) {
    long parsedTimeout = msg.toInt();
    if (parsedTimeout >= 0) {
      motorRunDuration = (unsigned long)parsedTimeout;
      Serial.printf("[MOTOR] Auto-stop duration configured: %lu ms (0 = infinite)\n", motorRunDuration);
    }
  }
}

// =====================================================
//                     WIFI SETUP
// =====================================================
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.printf("Connecting to WiFi '%s'...", WIFI_SSID);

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
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nWiFi connection failed. Will retry in background loop.");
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

  // Connect with Last Will & Testament (LWT) -> if disconnected, broker marks OFFLINE
  if (mqtt.connect(MQTT_CLIENT_ID, "tamizhAruvi/motor/online", 1, true, "OFFLINE")) {
    Serial.println("MQTT Connected successfully!");

    // Subscribe ONLY to command & control input topics (NO wildcard # to prevent echo loops)
    mqtt.subscribe("tamizhAruvi/motor/command");
    mqtt.subscribe("tamizhAruvi/motor/speed");
    mqtt.subscribe("tamizhAruvi/motor/timeout");
    mqtt.subscribe("kirus-108lights/motor/command");
    mqtt.subscribe("tamizhAruvi/system/emergency-stop");
    mqtt.subscribe("kirus-108lights/system/emergency-stop");

    // Announce online status (retained)
    mqtt.publish("tamizhAruvi/motor/online", "ONLINE", true);
    mqtt.publish(TOPIC_STATUS, "ONLINE", true);

    Serial.println("Subscribed to motor commands and safety triggers.");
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
  Serial.println("   Thamizharuvi 2026 Launch Motor");
  Serial.println("   Book Reveal Rig ESP32 Driver  ");
  Serial.println("=================================");

  // Initialize motor control pins
  pinMode(MOTOR_IN1, OUTPUT);
  pinMode(MOTOR_IN2, OUTPUT);
#ifdef MOTOR_ENA
  pinMode(MOTOR_ENA, OUTPUT);
#endif

  // Force motor to STOP at boot
  stopMotor();

  // Connect Network & MQTT
  connectWiFi();

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setKeepAlive(30);

  connectMqtt();

  Serial.println("Launch Motor Controller ready.");
}

// =====================================================
//                     MAIN LOOP
// =====================================================
void loop() {
  // Reconnect WiFi if disconnected
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  // Reconnect MQTT if disconnected
  if (!mqtt.connected()) {
    connectMqtt();
  }

  mqtt.loop();

  // Non-blocking auto-stop timer check
  updateMotorTimeout();

  // Periodic heartbeat every 15 seconds
  unsigned long now = millis();
  if (now - lastHeartbeat >= 15000) {
    lastHeartbeat = now;
    if (mqtt.connected()) {
      mqtt.publish("tamizhAruvi/motor/heartbeat", motorRunning ? "RUNNING" : "STANDBY");
    }
  }
}
