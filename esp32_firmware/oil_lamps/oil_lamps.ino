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

const char* MQTT_CLIENT_ID = "esp32_oil_lamps_01";

// =====================================================
//            PIN DEFINITIONS (YOUR PIN LIST)
// =====================================================
// Lamp 1 -> GPIO 14 (J1_U_24)
// Lamp 2 -> GPIO 15 (J1_U_23)
// Lamp 3 -> GPIO 26 (J1_U_26)
// Lamp 4 -> GPIO 13 (J1_U_21)
// Lamp 5 -> GPIO 22 (J1_U_22)
// Lamp 6 -> GPIO 27 (J1_U_25)
// Lamp 7 -> GPIO 25 (J1_U_27)
// Lamp 8 -> GPIO 32 (J1_U_28)
// Lamp 9 -> GPIO 33 (J1_U_29)
const int lampPins[9] = {
  14, // Lamp 1: J1_U_24
  15, // Lamp 2: J1_U_23
  26, // Lamp 3: J1_U_26
  13, // Lamp 4: J1_U_21
  22, // Lamp 5: J1_U_22
  27, // Lamp 6: J1_U_25
  25, // Lamp 7: J1_U_27
  32, // Lamp 8: J1_U_28
  33  // Lamp 9: J1_U_29
};

const int LAMP_COUNT = 9;

// =====================================================
//                 RELAY / LED MODE
// =====================================================
// If testing with direct LEDs to GND or MOSFETs -> set to false
// If using standard Active-LOW Relay Modules     -> set to true
const bool ACTIVE_LOW_RELAY = false;

// =====================================================
//                      STATE
// =====================================================
bool lampStates[9] = { false, false, false, false, false, false, false, false, false };

// Default brightness: 35%
int brightnessPercent = 35;

unsigned long lastMqttAttempt = 0;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// =====================================================
//                  PWM / BRIGHTNESS HELPER
// =====================================================
int pwmFromPercent(int percent) {
  percent = constrain(percent, 0, 100);
  return map(percent, 0, 100, 0, 255);
}

// =====================================================
//                  LAMP CONTROLS
// =====================================================
void applyLampOutput(int lampId) {
  int index = lampId - 1;
  int pin = lampPins[index];
  bool on = lampStates[index];

  int pwm = on ? pwmFromPercent(brightnessPercent) : 0;

  if (ACTIVE_LOW_RELAY) {
    analogWrite(pin, 255 - pwm);
  } else {
    analogWrite(pin, pwm);
  }

  Serial.printf("[LAMP %d] GPIO %d -> %s (Brightness %d%% | PWM %d)\n", lampId, pin, on ? "ON" : "OFF", brightnessPercent, pwm);
}

void setLamp(int lampId, bool on) {
  if (lampId < 1 || lampId > 9) return;
  int index = lampId - 1;

  lampStates[index] = on;
  applyLampOutput(lampId);
}

void setAllLamps(bool on) {
  Serial.printf("[ALL LAMPS] Turn all 9 lamps -> %s at %d%% brightness\n", on ? "ON" : "OFF", brightnessPercent);
  for (int i = 1; i <= LAMP_COUNT; i++) {
    lampStates[i - 1] = on;
    applyLampOutput(i);
  }
}

void setBrightness(int newBrightness) {
  brightnessPercent = constrain(newBrightness, 0, 100);
  Serial.printf("[BRIGHTNESS UPDATE] New level: %d%%\n", brightnessPercent);

  // Immediately update brightness on all lamps that are currently ON
  for (int i = 1; i <= LAMP_COUNT; i++) {
    if (lampStates[i - 1]) {
      applyLampOutput(i);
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

  // 1. IGNORE any status/telemetry/online messages to prevent infinite echo loops
  if (topicStr.indexOf("/status") != -1 || topicStr.indexOf("/online") != -1 || topicStr.indexOf("/telemetry") != -1) {
    return;
  }

  String msg = normalizePayload(payload, length);

  Serial.printf("[MQTT RX] Topic: %s | Payload: %s\n", topicStr.c_str(), msg.c_str());

  // 2. Check for BRIGHTNESS / POWER SLIDER command
  if (topicStr.indexOf("/brightness") != -1) {
    int parsed = msg.toInt();
    setBrightness(parsed);
    return;
  }

  String upperMsg = msg;
  upperMsg.toUpperCase();

  bool turnOn = (upperMsg == "ON" || upperMsg == "1" || upperMsg == "TRUE");
  bool turnOff = (upperMsg == "OFF" || upperMsg == "0" || upperMsg == "FALSE");

  if (!turnOn && !turnOff) return;

  // 3. Check for ALL LAMPS command
  if (topicStr.indexOf("/all") != -1) {
    setAllLamps(turnOn);
    return;
  }

  // 4. Match INDIVIDUAL lamp number from topic
  // Supports:
  // - kirus-108lights/lamps/1/power
  // - kirus-108lights/lamps/1
  // - tamizhAruvi/lamps/lamp1
  // - tamizhAruvi/lamps/lamp1/power
  for (int i = 1; i <= 9; i++) {
    String p1 = "/lamps/" + String(i) + "/power";
    String p2 = "/lamps/" + String(i);
    String p3 = "/lamp" + String(i);

    if (topicStr.endsWith(p1) || topicStr.endsWith(p2) || topicStr.endsWith(p3) || topicStr.endsWith(p3 + "/power")) {
      setLamp(i, turnOn);
      return;
    }
  }
}

// =====================================================
//                     WIFI SETUP
// =====================================================
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting WiFi to ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 25) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.print("WiFi Connected! IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nWiFi connection failed! Will retry in loop.");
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

  Serial.print("Connecting MQTT... ");

  // Connect with Last Will & Testament (LWT) -> broker publishes OFFLINE if connection drops
  if (mqtt.connect(MQTT_CLIENT_ID, "tamizhAruvi/lamps/online", 1, true, "OFFLINE")) {
    Serial.println("CONNECTED!");

    // Announce online presence (retained)
    mqtt.publish("tamizhAruvi/lamps/online", "ONLINE", true);

    // Subscribe to Brightness topics
    mqtt.subscribe("kirus-108lights/lamps/brightness");
    mqtt.subscribe("tamizhAruvi/lamps/brightness");

    // Subscribe to Power topics
    mqtt.subscribe("kirus-108lights/lamps/+/power");
    mqtt.subscribe("kirus-108lights/lamps/all/power");
    mqtt.subscribe("tamizhAruvi/lamps/#");

    Serial.println("Subscribed to Lamp power & brightness topics.");
  } else {
    Serial.print("FAILED! rc=");
    Serial.println(mqtt.state());
  }
}

// =====================================================
//                     SETUP
// =====================================================
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n=================================");
  Serial.println("   Thamizharuvi 9-Oil Lamps ESP32");
  Serial.printf("   Default Power/Brightness: %d%%\n", brightnessPercent);
  Serial.println("=================================");

  // Initialize all 9 pins as OUTPUT and force them to OFF (PWM 0)
  for (int i = 0; i < LAMP_COUNT; i++) {
    pinMode(lampPins[i], OUTPUT);
    lampStates[i] = false;
    analogWrite(lampPins[i], ACTIVE_LOW_RELAY ? 255 : 0);
    Serial.printf("Initialized Lamp %d (GPIO %d) -> OFF\n", i + 1, lampPins[i]);
  }

  // Connect WiFi & MQTT
  connectWiFi();

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setKeepAlive(30);

  connectMqtt();

  Serial.println("Oil Lamps ESP32 Ready with PWM Brightness Control!");
}

// =====================================================
//                     MAIN LOOP
// =====================================================
void loop() {
  // Maintain WiFi
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  // Maintain MQTT
  if (!mqtt.connected()) {
    connectMqtt();
  }

  mqtt.loop();
}