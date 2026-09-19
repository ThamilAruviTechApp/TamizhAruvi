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
const char* WIFI_SSID     = "Rajin";
const char* WIFI_PASSWORD = "12345678";

const char* MQTT_HOST     = "10.201.101.117";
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

const int ledPins[9] = {
  14, // Led 1: J1_U_24
  15, // Led 2: J1_U_23
  26, // Led 3: J1_U_26
  13, // Led 4: J1_U_21
  22, // Led 5: J1_U_22
  27, // Led 6: J1_U_25
  25, // Led 7: J1_U_27
  32, // Led 8: J1_U_28
  33  // Led 9: J1_U_29
};

const int LED_COUNT = sizeof(ledPins) / sizeof(ledPins[0]); // 9 LED Channels

// =====================================================
//                     MQTT TOPICS
// =====================================================
// Topics subscribed:
// 1. tamizhAruvi/kingcontrol/light{LIGHT_ID}/power    -> Individual light power
// 2. tamizhAruvi/kingcontrol/light{LIGHT_ID}/pattern  -> Individual light pattern
// 3. tamizhAruvi/kingcontrol/all                    -> Master All ON / All OFF
// 4. tamizhAruvi/kingcontrol/pattern                -> Master flash pattern broadcast
// 5. tamizhAruvi/kingcontrol/sequence               -> Master sequence broadcast
String TOPIC_INDIVIDUAL_POWER;
String TOPIC_INDIVIDUAL_PATTERN;
const char* TOPIC_MASTER_ALL      = "tamizhAruvi/kingcontrol/all";
const char* TOPIC_MASTER_PATTERN  = "tamizhAruvi/kingcontrol/pattern";
const char* TOPIC_MASTER_SEQUENCE = "tamizhAruvi/kingcontrol/sequence";

// =====================================================
//                 FLASH PATTERN MODES
// =====================================================
enum LightPattern {
  PATTERN_SOLID     = 0, // Solid full brightness
  PATTERN_BREATHING = 1, // Sine wave fade in/out
  PATTERN_WAVE      = 2, // Phase-shifted wave across channels
  PATTERN_PULSE     = 3, // Quick on/off strobe pulses
  PATTERN_FADE_IN   = 4, // Gradual sawtooth ramp up
  PATTERN_FADE_OUT  = 5  // Gradual sawtooth ramp down
};

// =====================================================
//               SEQUENCE ENGINE STRUCTS
// =====================================================
// Step inside a choreographed sequence
struct SequenceStep {
  LightPattern pattern;
  unsigned long durationMs; // Duration in milliseconds
};

struct SequenceDef {
  const char* name;
  int stepCount;
  SequenceStep steps[4];
};

// 4 Choreographed Multi-Stage Sequences
// 10 seconds (10,000 ms) per stage, looping continuously
const SequenceDef KING_SEQUENCES[4] = {
  // Sequence 1: Royal Entry (Static -> Fade In -> Wave -> Breathing)
  {
    "Royal Entry",
    4,
    {
      { PATTERN_SOLID,     10000 }, // Step 1: 10s Static Solid
      { PATTERN_FADE_IN,   10000 }, // Step 2: 10s Fade In
      { PATTERN_WAVE,      10000 }, // Step 3: 10s Wave chase
      { PATTERN_BREATHING, 10000 }  // Step 4: 10s Breathing sine
    }
  },
  // Sequence 2: Dramatic Build (Breathing -> Fade In -> Wave -> Pulse)
  {
    "Dramatic Build",
    4,
    {
      { PATTERN_BREATHING, 10000 }, // Step 1: 10s Breathing
      { PATTERN_FADE_IN,   10000 }, // Step 2: 10s Fade In
      { PATTERN_WAVE,      10000 }, // Step 3: 10s Wave
      { PATTERN_PULSE,     10000 }  // Step 4: 10s Strobe Pulse
    }
  },
  // Sequence 3: Wave & Pulse (Wave -> Pulse -> Fade Out -> Solid)
  {
    "Wave & Pulse",
    4,
    {
      { PATTERN_WAVE,      10000 }, // Step 1: 10s Wave
      { PATTERN_PULSE,     10000 }, // Step 2: 10s Strobe Pulse
      { PATTERN_FADE_OUT,  10000 }, // Step 3: 10s Fade Out
      { PATTERN_SOLID,     10000 }  // Step 4: 10s Static Solid
    }
  },
  // Sequence 4: Ceremonial Glow (Fade In -> Solid -> Breathing -> Fade Out)
  {
    "Ceremonial Glow",
    4,
    {
      { PATTERN_FADE_IN,   10000 }, // Step 1: 10s Fade In
      { PATTERN_SOLID,     10000 }, // Step 2: 10s Static Solid
      { PATTERN_BREATHING, 10000 }, // Step 3: 10s Breathing
      { PATTERN_FADE_OUT,  10000 }  // Step 4: 10s Fade Out
    }
  }
};

// =====================================================
//             CHARACTER REVEALING ANIMATION
// =====================================================
bool isRevealing = false;
unsigned long revealStartTime = 0;
const unsigned long STROKE_DURATION_MS = 400; // Duration for each stroke to fade in smoothly (0 -> 255)
const unsigned long STROKE_STAGGER_MS  = 300; // Stagger delay before next stroke starts (ledPins[0] -> ledPins[1] -> ledPins[2] -> ledPins[3]...)

// =====================================================
//                      STATE
// =====================================================
bool lightState = false;
LightPattern currentPattern = PATTERN_SOLID;

// Automated Sequence State (0 = None / Manual, 1..4 = Sequence 1..4)
int currentSequence = 0;
unsigned long sequenceStartTime = 0;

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

// =====================================================
//             PATTERN RENDER ENGINE
// =====================================================
void renderPattern(LightPattern pat) {
  switch (pat) {
    case PATTERN_SOLID:
      writeAll(255);
      break;

    case PATTERN_BREATHING: {
      // Smooth sine wave breathing (cycle: 2500ms)
      float angle = (millis() % 2500) / 2500.0 * 2.0 * PI - (PI / 2.0);
      int b = constrain((int)((sin(angle) + 1.0) * 127.5), 0, 255);
      writeAll(b);
      break;
    }

    case PATTERN_WAVE: {
      // Phase-shifted wave across 6 LED pins (cycle: 1500ms)
      for (int i = 0; i < LED_COUNT; i++) {
        float phase = (millis() / 1500.0 * 2.0 * PI) - (i * (2.0 * PI / LED_COUNT));
        int b = constrain((int)((sin(phase) + 1.0) * 127.5), 0, 255);
        writeLed(i, b);
      }
      break;
    }

    case PATTERN_PULSE: {
      // Dynamic rhythmic strobe pulses (cycle: 800ms)
      unsigned long cycle = millis() % 800;
      int b = 0;
      if (cycle < 120) {
        b = 255;
      } else if (cycle < 220) {
        b = 0;
      } else if (cycle < 340) {
        b = 255;
      } else {
        b = 0;
      }
      writeAll(b);
      break;
    }

    case PATTERN_FADE_IN: {
      // Gradual ramp up (cycle: 2000ms)
      unsigned long cycle = millis() % 2000;
      int b = map(cycle, 0, 2000, 0, 255);
      writeAll(b);
      break;
    }

    case PATTERN_FADE_OUT: {
      // Gradual ramp down (cycle: 2000ms)
      unsigned long cycle = millis() % 2000;
      int b = map(cycle, 0, 2000, 255, 0);
      writeAll(b);
      break;
    }

    default:
      writeAll(255);
      break;
  }
}

// =====================================================
//             PATTERN & SEQUENCE ANIMATION
// =====================================================
void updatePatternAnimation() {
  if (!lightState) {
    writeAll(0);
    return;
  }

  // 1. Character Revealing Effect (Stroke by stroke: ledPins[0] -> ledPins[1] -> ledPins[2] -> ledPins[3]...)
  if (isRevealing) {
    unsigned long elapsed = millis() - revealStartTime;
    unsigned long totalRevealDuration = ((LED_COUNT - 1) * STROKE_STAGGER_MS) + STROKE_DURATION_MS;

    if (elapsed >= totalRevealDuration) {
      // Character fully revealed -> keep all pins lit at full brightness
      isRevealing = false;
      writeAll(255);
    } else {
      for (int i = 0; i < LED_COUNT; i++) {
        unsigned long pinStart = i * STROKE_STAGGER_MS;
        if (elapsed < pinStart) {
          writeLed(i, 0);
        } else if (elapsed >= pinStart + STROKE_DURATION_MS) {
          writeLed(i, 255);
        } else {
          unsigned long pinElapsed = elapsed - pinStart;
          // Smooth sine easing for artistic calligraphy reveal
          float progress = (float)pinElapsed / (float)STROKE_DURATION_MS;
          int brightness = constrain((int)(sin(progress * (PI / 2.0)) * 255.0), 0, 255);
          writeLed(i, brightness);
        }
      }
      return;
    }
  }

  // 2. If an automated sequence is active (1..4)
  if (currentSequence >= 1 && currentSequence <= 4) {
    const SequenceDef& seq = KING_SEQUENCES[currentSequence - 1];

    unsigned long totalDuration = 0;
    for (int i = 0; i < seq.stepCount; i++) {
      totalDuration += seq.steps[i].durationMs;
    }
    if (totalDuration == 0) totalDuration = 1000;

    // Loop continuously (infinite looping)
    unsigned long elapsed = (millis() - sequenceStartTime) % totalDuration;
    unsigned long accumulated = 0;
    LightPattern activeStepPattern = seq.steps[0].pattern;

    for (int i = 0; i < seq.stepCount; i++) {
      accumulated += seq.steps[i].durationMs;
      if (elapsed < accumulated) {
        activeStepPattern = seq.steps[i].pattern;
        break;
      }
    }

    renderPattern(activeStepPattern);
    return;
  }

  // 3. Manual / broadcast pattern mode
  renderPattern(currentPattern);
}

void setPattern(String patternStr) {
  isRevealing = false; // Override character reveal
  patternStr.toUpperCase();
  if (patternStr == "0" || patternStr == "SOLID" || patternStr == "PHOTO_SOLID") {
    currentPattern = PATTERN_SOLID;
  } else if (patternStr == "1" || patternStr == "BREATHING") {
    currentPattern = PATTERN_BREATHING;
  } else if (patternStr == "2" || patternStr == "WAVE") {
    currentPattern = PATTERN_WAVE;
  } else if (patternStr == "3" || patternStr == "PULSE") {
    currentPattern = PATTERN_PULSE;
  } else if (patternStr == "4" || patternStr == "FADE_IN" || patternStr == "FADE IN") {
    currentPattern = PATTERN_FADE_IN;
  } else if (patternStr == "5" || patternStr == "FADE_OUT" || patternStr == "FADE OUT") {
    currentPattern = PATTERN_FADE_OUT;
  }

  // Clear sequence if a manual pattern is explicitly chosen
  currentSequence = 0;

  Serial.printf("[KING LIGHT %d] Pattern set to: %d (%s)\n", LIGHT_ID, currentPattern, patternStr.c_str());

  if (!lightState) {
    writeAll(0);
  } else {
    updatePatternAnimation();
  }
}

void setLight(bool on) {
  lightState = on;

  if (on) {
    // When turning on, trigger character reveal animation across pins [0]->[1]->[2]->[3]...
    if (currentSequence == 0) {
      isRevealing = true;
      revealStartTime = millis();
      writeAll(0);
    } else {
      isRevealing = false;
      updatePatternAnimation();
    }
  } else {
    isRevealing = false;
    currentSequence = 0;
    writeAll(0);
  }

  Serial.printf("[KING LIGHT %d] All LED Channels: %s (Pattern: %d, Seq: %d, Revealing: %d)\n",
                LIGHT_ID, on ? "ON" : "OFF", currentPattern, currentSequence, isRevealing);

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

  // 1. Check if topic is sequence mode
  if (topicStr == TOPIC_MASTER_SEQUENCE) {
    int seqNum = msg.toInt();
    if (seqNum >= 1 && seqNum <= 4) {
      // Safety validation: only run sequence on this board if panel is ON
      if (lightState) {
        isRevealing = false;
        currentSequence = seqNum;
        sequenceStartTime = millis();
        Serial.printf("[KING LIGHT %d] >>> Activated Sequence #%d (%s) <<<\n",
                      LIGHT_ID, currentSequence, KING_SEQUENCES[currentSequence - 1].name);
      } else {
        Serial.printf("[KING LIGHT %d] Sequence ignored: Panel is OFF (Requires all 6 panels ON)\n", LIGHT_ID);
      }
    } else if (msg == "0" || msg == "OFF" || msg == "NONE" || msg == "STOP") {
      currentSequence = 0;
      Serial.printf("[KING LIGHT %d] Sequence Stopped.\n", LIGHT_ID);
    }
    return;
  }

  // 2. Check if topic is power control
  if (topicStr == TOPIC_INDIVIDUAL_POWER || topicStr == TOPIC_MASTER_ALL) {
    if (msg == "ON" || msg == "1" || msg == "TRUE") {
      setLight(true);
    } else if (msg == "OFF" || msg == "0" || msg == "FALSE") {
      setLight(false);
    }
  }
  // 3. Check if topic is pattern mode
  else if (topicStr == TOPIC_MASTER_PATTERN || topicStr == TOPIC_INDIVIDUAL_PATTERN) {
    // Safety validation: only apply pattern if panel is ON
    if (lightState) {
      setPattern(msg);
    } else {
      Serial.printf("[KING LIGHT %d] Pattern ignored: Panel is OFF (Requires all 6 panels ON)\n", LIGHT_ID);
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

  String onlineTopic = "tamizhAruvi/kingcontrol/light" + String(LIGHT_ID) + "/online";
  Serial.printf("Connecting MQTT as [%s]... ", mqttClientId.c_str());

  // Connect with Last Will & Testament (LWT) -> broker publishes OFFLINE if connection drops
  if (mqtt.connect(mqttClientId.c_str(), onlineTopic.c_str(), 1, true, "OFFLINE")) {
    Serial.println("CONNECTED!");

    // Subscribe to this specific light's topics
    mqtt.subscribe(TOPIC_INDIVIDUAL_POWER.c_str());
    Serial.printf("Subscribed to: %s\n", TOPIC_INDIVIDUAL_POWER.c_str());
    mqtt.subscribe(TOPIC_INDIVIDUAL_PATTERN.c_str());
    Serial.printf("Subscribed to: %s\n", TOPIC_INDIVIDUAL_PATTERN.c_str());

    // Subscribe to master ALL topic (for All ON / All OFF)
    mqtt.subscribe(TOPIC_MASTER_ALL);
    Serial.printf("Subscribed to: %s\n", TOPIC_MASTER_ALL);

    // Subscribe to master pattern topic (Broadcast to all panels)
    mqtt.subscribe(TOPIC_MASTER_PATTERN);
    Serial.printf("Subscribed to: %s\n", TOPIC_MASTER_PATTERN);

    // Subscribe to master sequence topic (Broadcast to all panels)
    mqtt.subscribe(TOPIC_MASTER_SEQUENCE);
    Serial.printf("Subscribed to: %s\n", TOPIC_MASTER_SEQUENCE);

    // Announce online presence (retained)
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
  TOPIC_INDIVIDUAL_PATTERN = "tamizhAruvi/kingcontrol/light" + String(LIGHT_ID) + "/pattern";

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

  // Non-blocking dynamic pattern animation
  updatePatternAnimation();
}
