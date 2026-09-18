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
const char* TOPIC_COMMAND   = "tamizhAruvi/motor/command";    // "OPEN", "STOP", "FORWARD"
const char* TOPIC_DIRECTION = "tamizhAruvi/motor/direction";  // "open", "stop"
const char* TOPIC_POWER     = "tamizhAruvi/motor/power";      // "ON", "OFF"
const char* TOPIC_SPEED     = "tamizhAruvi/motor/speed";      // 0 - 100%
const char* TOPIC_STATUS    = "tamizhAruvi/motor/status";     // "RUNNING", "STOPPED", "ONLINE"

// =====================================================
//                 PIN DEFINITIONS (L298N)
// =====================================================
// Connect to L298N IN1 and IN2
#define MOTOR_IN1 27
#define MOTOR_IN2 33

// Optional: If you use L298N ENA for PWM speed control, set pin here
// #define MOTOR_ENA 14 

// =====================================================
//               TIMING & SAFETY CONFIG
// =====================================================
// Set motor run duration in milliseconds (5000 = 5 seconds)
// Set to 0 if you want the motor to run continuously until the STOP button is pressed
const unsigned long MOTOR_RUN_TIMEOUT = 5000; 

// =====================================================
//                      STATE
// =====================================================
bool motorRunning = false;
unsigned long motorStartTime = 0;
int motorSpeed = 75; // Default speed percent (0 - 100)

unsigned long lastMqttAttempt = 0;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// =====================================================
//                  MOTOR FUNCTIONS
// =====================================================

// Stop motor immediately
void stopMotor() {
  digitalWrite(MOTOR_IN1, LOW);
  digitalWrite(MOTOR_IN2, LOW);

  motorRunning = false;

  Serial.println("[MOTOR] State: STOPPED");

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "STOPPED", true);
    mqtt.publish(TOPIC_POWER, "OFF", true);
  }
}

// Run motor in OPEN direction
void openMotor() {
  Serial.println("[MOTOR] State: OPEN / RUNNING");

  // Set direction forward / open
  digitalWrite(MOTOR_IN1, HIGH);
  digitalWrite(MOTOR_IN2, LOW);

  motorRunning = true;
  motorStartTime = millis();

  if (mqtt.connected()) {
    mqtt.publish(TOPIC_STATUS, "RUNNING", true);
    mqtt.publish(TOPIC_POWER, "ON", true);
  }
}

// Check auto-stop timer
void updateMotorTimeout() {
  if (!motorRunning) return;

  // If MOTOR_RUN_TIMEOUT is set to 0, it runs until user presses STOP
  if (MOTOR_RUN_TIMEOUT > 0) {
    unsigned long now = millis();
    if (now - motorStartTime >= MOTOR_RUN_TIMEOUT) {
      Serial.printf("[MOTOR] Timeout reached (%lu ms). Auto-stopping.\n", MOTOR_RUN_TIMEOUT);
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

  Serial.print("[MQTT RX] Topic: ");
  Serial.print(topicStr);
  Serial.print(" | Payload: ");
  Serial.println(msg);

  String upperMsg = msg;
  upperMsg.toUpperCase();

  // ================= 1. COMMAND TOPIC =================
  if (topicStr == TOPIC_COMMAND) {
    if (upperMsg == "OPEN" || upperMsg == "FORWARD") {
      openMotor();
    } else if (upperMsg == "STOP") {
      stopMotor();
    }
  }

  // ================= 2. DIRECTION TOPIC =================
  else if (topicStr == TOPIC_DIRECTION) {
    if (upperMsg == "OPEN" || upperMsg == "FORWARD") {
      openMotor();
    } else if (upperMsg == "STOP") {
      stopMotor();
    }
  }

  // ================= 3. POWER TOPIC =================
  else if (topicStr == TOPIC_POWER) {
    if (upperMsg == "ON" || upperMsg == "1" || upperMsg == "TRUE") {
      openMotor();
    } else if (upperMsg == "OFF" || upperMsg == "0" || upperMsg == "FALSE") {
      stopMotor();
    }
  }

  // ================= 4. SPEED TOPIC =================
  else if (topicStr == TOPIC_SPEED) {
    int parsedSpeed = msg.toInt();
    motorSpeed = constrain(parsedSpeed, 0, 100);
    Serial.printf("[MOTOR] Speed set to: %d%%\n", motorSpeed);

    if (motorSpeed == 0 && motorRunning) {
      stopMotor();
    }
  }
}

// =====================================================
//                     WIFI SETUP
// =====================================================
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting to WiFi: ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.print("WiFi Connected! IP Address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nWiFi connection failed! Will retry in main loop.");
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

  Serial.print("Connecting to MQTT Broker (");
  Serial.print(MQTT_HOST);
  Serial.print(")... ");

  if (mqtt.connect(MQTT_CLIENT_ID)) {
    Serial.println("CONNECTED!");

    // Subscribe to all Launch Motor control topics
    mqtt.subscribe("tamizhAruvi/motor/#");

    // Publish online status
    mqtt.publish(TOPIC_STATUS, "ONLINE", true);

    Serial.println("Subscribed to tamizhAruvi/motor/#");
  } else {
    Serial.print("FAILED! Return code = ");
    Serial.println(mqtt.state());
  }
}

// =====================================================
//                     ARDUINO SETUP
// =====================================================
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n=================================");
  Serial.println("  Thamizharuvi Launch Motor Rig  ");
  Serial.println("=================================");

  // Setup motor pins
  pinMode(MOTOR_IN1, OUTPUT);
  pinMode(MOTOR_IN2, OUTPUT);

  // Initialize motor in STOP state
  stopMotor();

  // Connect to Network
  connectWiFi();

  // Configure MQTT
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setKeepAlive(30);

  connectMqtt();

  Serial.println("Launch Motor ESP32 Initialization Complete.");
}

// =====================================================
//                     MAIN LOOP
// =====================================================
void loop() {
  // Maintain WiFi Connection
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  // Maintain MQTT Connection
  if (!mqtt.connected()) {
    connectMqtt();
  }

  // Process incoming MQTT messages
  mqtt.loop();

  // Check auto-stop timer
  updateMotorTimeout();
}
