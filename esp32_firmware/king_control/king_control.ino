#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>

// =====================================================
//                 ESP32 CONFIGURATION
// =====================================================
// Set this number for each ESP32: 1, 2, 3, 4, 5, or 6
// Flash to ESP32 #1 with LIGHT_ID = 1
// Flash to ESP32 #2 with LIGHT_ID = 2
// ... up to ESP32 #6 with LIGHT_ID = 6
const int LIGHT_ID = 1;

// =====================================================
//                 WIFI + MQTT CONFIGURATION
// =====================================================
const char* WIFI_SSID     = "Suki";
const char* WIFI_PASSWORD = "12345678";

const char* MQTT_HOST     = "10.132.108.117";
const uint16_t MQTT_PORT  = 1883;

// Unique client ID generated dynamically based on LIGHT_ID
String mqttClientId;

// =====================================================
//             PIN DEFINITIONS (YOUR 6 LED CHANNELS)
// =====================================================
#define PIN_T      14
#define PIN_M      15
#define PIN_L      25
#define PIN_R      26
#define PIN_V      13
#define PIN_OUTER  12

const int ledPins[] = {
  PIN_T,
  PIN_M,
  PIN_L,
  PIN_R,
  PIN_V,
  PIN_OUTER
};

const int LED_COUNT = 6;

// =====================================================
//                     MQTT TOPICS
// =====================================================
// Topics subscribed:
// 1. tamizhAruvi/kingcontrol/light{LIGHT_ID}/power  -> Individual control
// 2. tamizhAruvi/kingcontrol/all                  -> Master All ON / All OFF
String TOPIC_INDIVIDUAL_POWER;
const char* TOPIC_MASTER_ALL = "tamizhAruvi/kingcontrol/all";

// =====================================================
//                      STATE
// =====================================================
bool lightState = false;
unsigned long lastMqttAttempt = 0;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// =====================================================
//                  HARDWARE OUTPUT
// =====================================================
void writeLed(int index, int value) {
  value = constrain(value, 0, 255);
  analogWrite(ledPins[index], value);
}    

void writeAll(int value) {
  for (int i = 0; i < LED_COUNT; i++) {
    writeLed(i, value);
  }
}

void setLight(bool on) {
  lightState = on;

  if (on) {
    // Turn ON all 6 LED channels (Full Brightness: 255)
    writeAll(255);
  } else {
    // Turn OFF all 6 LED channels (0)
    writeAll(0);
  }

  Serial.printf("[KING LIGHT %d] All 6 LED Channels: %s\n", LIGHT_ID, on ? "ON" : "OFF");

  // Publish telemetry status back to app
  if (mqtt.connected()) {
    String statusTopic = "tamizhAruvi/kingcontrol/light" + String(LIGHT_ID) + "/status";
    mqtt.publish(statusTopic.c_str(), on ? "ON" : "OFF", true);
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
  msg.toUpperCase();

  Serial.printf("[MQTT RX] Topic: %s | Msg: %s\n", topicStr.c_str(), msg.c_str());

  // Check if topic is this light's individual topic OR the master ALL topic
  if (topicStr == TOPIC_INDIVIDUAL_POWER || topicStr == TOPIC_MASTER_ALL) {
    if (msg == "ON" || msg == "1" || msg == "TRUE") {
      setLight(true);
    } else if (msg == "OFF" || msg == "0" || msg == "FALSE") {
      setLight(false);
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

  Serial.printf("Connecting MQTT as [%s]... ", mqttClientId.c_str());

  if (mqtt.connect(mqttClientId.c_str())) {
    Serial.println("CONNECTED!");

    // Subscribe to this specific light's topic
    mqtt.subscribe(TOPIC_INDIVIDUAL_POWER.c_str());
    Serial.printf("Subscribed to: %s\n", TOPIC_INDIVIDUAL_POWER.c_str());

    // Subscribe to master ALL topic (for All ON / All OFF)
    mqtt.subscribe(TOPIC_MASTER_ALL);
    Serial.printf("Subscribed to: %s\n", TOPIC_MASTER_ALL);

    // Announce online presence
    String onlineTopic = "tamizhAruvi/kingcontrol/light" + String(LIGHT_ID) + "/online";
    mqtt.publish(onlineTopic.c_str(), "ONLINE", true);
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

  // Generate dynamic topics and client ID
  mqttClientId = "esp32_king_light_" + String(LIGHT_ID);
  TOPIC_INDIVIDUAL_POWER = "tamizhAruvi/kingcontrol/light" + String(LIGHT_ID) + "/power";

  Serial.println("\n=================================");
  Serial.printf("   King Control ESP32 - Light %d  \n", LIGHT_ID);
  Serial.printf("   MQTT Client ID: %s\n", mqttClientId.c_str());
  Serial.println("=================================");

  // Setup all 6 LED pins as OUTPUT and initialize them OFF
  for (int i = 0; i < LED_COUNT; i++) {
    pinMode(ledPins[i], OUTPUT);
    analogWrite(ledPins[i], 0);
  }

  setLight(false); // Default OFF at startup

  // Connect WiFi & MQTT
  connectWiFi();

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setKeepAlive(30);

  connectMqtt();

  Serial.println("King Control ESP32 Ready!");
}

// =====================================================
//                     MAIN LOOP
// =====================================================
void loop() {
  // Reconnect WiFi if dropped
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  // Reconnect MQTT if dropped
  if (!mqtt.connected()) {
    connectMqtt();
  }

  mqtt.loop();
}
