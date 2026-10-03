#include <Arduino.h>
#include <PubSubClient.h>
#include <WiFi.h>

// ==================== PIN DEFINITIONS ====================
#define PIN_T 25     // Letter T
#define PIN_M 26     // Letter M
#define PIN_L 27     // Letter L
#define PIN_R 14     // Letter R
#define PIN_V 12     // Letter V
#define PIN_OUTER 13 // Outer strip around all letters

// ==================== PWM CONFIGURATION ====================
#define PWM_FREQ 5000
#define PWM_RESOLUTION 10 // 10-bit (0-1023)

// PWM Channels
#define CH_T 0
#define CH_M 1
#define CH_L 2
#define CH_R 3
#define CH_V 4
#define CH_OUTER 5

// ==================== WIFI & MQTT ====================
const char *ssid = "Galaxy A32B46A";
const char *password = "aubz5724";
const char *mqtt_server = "broker.hivemq.com";

WiFiClient espClient;
PubSubClient client(espClient);

// ==================== PATTERN DEFINITIONS ====================
enum Pattern {
  SOLID = 0,
  BREATHING = 1,
  PULSE = 2,
  FADE = 3,
  STROBE = 4,
  HEARTBEAT = 5,
  CANDLE = 6,
  FIRE = 7
};

enum SequencePattern {
  SEQ_NONE = 0,
  SEQ_WAVE_LEFT = 1,  // T->M->L->R->V
  SEQ_WAVE_RIGHT = 2, // V->R->L->M->T
  SEQ_CENTER_OUT = 3, // L->M,R->T,V
  SEQ_ALTERNATE = 4,  // T,L,V then M,R
  SEQ_CHASE = 5,      // Running light effect
  SEQ_SPARKLE = 6,    // Random sparkle
  SEQ_THEATER = 7,    // Theater chase effect
  SEQ_BOUNCE = 8      // Bouncing effect
};

enum CombinedPattern {
  COMB_NONE = 0,
  COMB_LETTERS_OUTER_SYNC = 1,          // All blink together
  COMB_LETTERS_OUTER_ALT = 2,           // Letters on, outer off, then swap
  COMB_LETTERS_CHASE_OUTER_SOLID = 3,   // Letters chase, outer solid
  COMB_LETTERS_BREATHE_OUTER_PULSE = 4, // Letters breathe, outer pulse
  COMB_OUTER_FRAME = 5,                 // Outer as frame, letters animate
  COMB_WAVE_WITH_OUTER = 6,             // Wave includes outer at end
  COMB_RIPPLE = 7,         // Ripple from center out including outer
  COMB_RANDOM_TWINKLE = 8, // Random twinkling all 6
  COMB_WATERFALL = 9,      // Cascade effect all 6
  COMB_HEARTBEAT_ALL = 10  // Heartbeat on all 6
};

// ==================== LED STRUCTURE ====================
struct LED {
  const char *name;
  uint8_t pin;
  uint8_t channel;
  bool state;
  int brightness; // 0-100
  Pattern pattern;
  unsigned long lastUpdate;
  int patternStep;
  float patternValue;
};

LED leds[6] = {{"T", PIN_T, CH_T, true, 50, SOLID, 0, 0, 0},
               {"M", PIN_M, CH_M, true, 50, SOLID, 0, 0, 0},
               {"L", PIN_L, CH_L, true, 50, SOLID, 0, 0, 0},
               {"R", PIN_R, CH_R, true, 50, SOLID, 0, 0, 0},
               {"V", PIN_V, CH_V, true, 50, SOLID, 0, 0, 0},
               {"OUTER", PIN_OUTER, CH_OUTER, true, 50, SOLID, 0, 0, 0}};

// ==================== PATTERN STATE ====================
SequencePattern currentSequence = SEQ_NONE;
CombinedPattern currentCombined = COMB_NONE;
unsigned long lastSequenceUpdate = 0;
unsigned long lastCombinedUpdate = 0;
int sequenceStep = 0;
int combinedStep = 0;

// ==================== FUNCTION DECLARATIONS ====================
void setup_wifi();
void callback(char *topic, byte *payload, unsigned int length);
void reconnect();
void updateSingleLED(int index);
void runIndividualPatterns();
void runSequencePattern();
void runCombinedPattern();
int getLEDIndex(String name);

// ==================== WIFI SETUP ====================
void setup_wifi() {
  WiFi.begin(ssid, password);
  for (int i = 0; i < 20 && WiFi.status() != WL_CONNECTED; i++) {
    delay(500);
  }
}

// ==================== MQTT CALLBACK ====================
void callback(char *topic, byte *payload, unsigned int length) {
  String message;
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }

  String topicStr = String(topic);

  // ========== INDIVIDUAL LETTER CONTROL ==========
  if (topicStr.startsWith("photobooth/letter/")) {
    String letterName = topicStr.substring(18, topicStr.lastIndexOf('/'));
    String command = topicStr.substring(topicStr.lastIndexOf('/') + 1);

    int ledIndex = getLEDIndex(letterName);
    if (ledIndex >= 0) {
      if (command == "state") {
        leds[ledIndex].state = (message == "ON");
        if (currentSequence == SEQ_NONE && currentCombined == COMB_NONE &&
            leds[ledIndex].pattern == SOLID) {
          updateSingleLED(ledIndex);
        }
      } else if (command == "brightness") {
        leds[ledIndex].brightness = constrain(message.toInt(), 0, 100);
        if (currentSequence == SEQ_NONE && currentCombined == COMB_NONE &&
            leds[ledIndex].pattern == SOLID) {
          updateSingleLED(ledIndex);
        }
      } else if (command == "pattern") {
        currentSequence = SEQ_NONE;
        currentCombined = COMB_NONE;
        if (message == "SOLID")
          leds[ledIndex].pattern = SOLID;
        else if (message == "BREATHING")
          leds[ledIndex].pattern = BREATHING;
        else if (message == "PULSE")
          leds[ledIndex].pattern = PULSE;
        else if (message == "FADE")
          leds[ledIndex].pattern = FADE;
        else if (message == "STROBE")
          leds[ledIndex].pattern = STROBE;
        else if (message == "HEARTBEAT")
          leds[ledIndex].pattern = HEARTBEAT;
        else if (message == "CANDLE")
          leds[ledIndex].pattern = CANDLE;
        else if (message == "FIRE")
          leds[ledIndex].pattern = FIRE;
        leds[ledIndex].patternStep = 0;
      }
    }
  }

  // ========== ALL LETTERS CONTROL (excludes OUTER) ==========
  else if (topicStr == "photobooth/all_letters/state") {
    for (int i = 0; i < 5; i++) {
      leds[i].state = (message == "ON");
    }
    if (currentSequence == SEQ_NONE && currentCombined == COMB_NONE) {
      for (int i = 0; i < 5; i++) {
        if (leds[i].pattern == SOLID)
          updateSingleLED(i);
      }
    }
  } else if (topicStr == "photobooth/all_letters/brightness") {
    int brightness = constrain(message.toInt(), 0, 100);
    for (int i = 0; i < 5; i++) {
      leds[i].brightness = brightness;
    }
    if (currentSequence == SEQ_NONE && currentCombined == COMB_NONE) {
      for (int i = 0; i < 5; i++) {
        if (leds[i].pattern == SOLID)
          updateSingleLED(i);
      }
    }
  } else if (topicStr == "photobooth/all_letters/pattern") {
    currentSequence = SEQ_NONE;
    currentCombined = COMB_NONE;
    Pattern p = SOLID;
    if (message == "SOLID")
      p = SOLID;
    else if (message == "BREATHING")
      p = BREATHING;
    else if (message == "PULSE")
      p = PULSE;
    else if (message == "FADE")
      p = FADE;
    else if (message == "STROBE")
      p = STROBE;
    else if (message == "HEARTBEAT")
      p = HEARTBEAT;
    else if (message == "CANDLE")
      p = CANDLE;
    else if (message == "FIRE")
      p = FIRE;

    for (int i = 0; i < 5; i++) {
      leds[i].pattern = p;
      leds[i].patternStep = 0;
    }
  }

  // ========== ALL CONTROLS (including OUTER) ==========
  else if (topicStr == "photobooth/all/state") {
    bool state = (message == "ON");
    for (int i = 0; i < 6; i++) {
      leds[i].state = state;
    }
    if (currentSequence == SEQ_NONE && currentCombined == COMB_NONE) {
      for (int i = 0; i < 6; i++) {
        if (leds[i].pattern == SOLID)
          updateSingleLED(i);
      }
    }
  } else if (topicStr == "photobooth/all/brightness") {
    int brightness = constrain(message.toInt(), 0, 100);
    for (int i = 0; i < 6; i++) {
      leds[i].brightness = brightness;
    }
    if (currentSequence == SEQ_NONE && currentCombined == COMB_NONE) {
      for (int i = 0; i < 6; i++) {
        if (leds[i].pattern == SOLID)
          updateSingleLED(i);
      }
    }
  } else if (topicStr == "photobooth/all/pattern") {
    currentSequence = SEQ_NONE;
    currentCombined = COMB_NONE;
    Pattern p = SOLID;
    if (message == "SOLID")
      p = SOLID;
    else if (message == "BREATHING")
      p = BREATHING;
    else if (message == "PULSE")
      p = PULSE;
    else if (message == "FADE")
      p = FADE;
    else if (message == "STROBE")
      p = STROBE;
    else if (message == "HEARTBEAT")
      p = HEARTBEAT;
    else if (message == "CANDLE")
      p = CANDLE;
    else if (message == "FIRE")
      p = FIRE;

    for (int i = 0; i < 6; i++) {
      leds[i].pattern = p;
      leds[i].patternStep = 0;
    }
  }

  // ========== SEQUENCE PATTERNS (letters only) ==========
  else if (topicStr == "photobooth/sequence") {
    currentCombined = COMB_NONE; // Disable combined when sequence active
    for (int i = 0; i < 5; i++) {
      leds[i].pattern = SOLID;
    }

    if (message == "NONE")
      currentSequence = SEQ_NONE;
    else if (message == "WAVE_LEFT")
      currentSequence = SEQ_WAVE_LEFT;
    else if (message == "WAVE_RIGHT")
      currentSequence = SEQ_WAVE_RIGHT;
    else if (message == "CENTER_OUT")
      currentSequence = SEQ_CENTER_OUT;
    else if (message == "ALTERNATE")
      currentSequence = SEQ_ALTERNATE;
    else if (message == "CHASE")
      currentSequence = SEQ_CHASE;
    else if (message == "SPARKLE")
      currentSequence = SEQ_SPARKLE;
    else if (message == "THEATER")
      currentSequence = SEQ_THEATER;
    else if (message == "BOUNCE")
      currentSequence = SEQ_BOUNCE;

    sequenceStep = 0;
  }

  // ========== COMBINED PATTERNS (all 6 strips) ==========
  else if (topicStr == "photobooth/combined") {
    currentSequence = SEQ_NONE; // Disable sequence when combined active
    for (int i = 0; i < 6; i++) {
      leds[i].pattern = SOLID;
    }

    if (message == "NONE")
      currentCombined = COMB_NONE;
    else if (message == "SYNC")
      currentCombined = COMB_LETTERS_OUTER_SYNC;
    else if (message == "ALTERNATE")
      currentCombined = COMB_LETTERS_OUTER_ALT;
    else if (message == "CHASE_FRAME")
      currentCombined = COMB_LETTERS_CHASE_OUTER_SOLID;
    else if (message == "BREATHE_PULSE")
      currentCombined = COMB_LETTERS_BREATHE_OUTER_PULSE;
    else if (message == "FRAME")
      currentCombined = COMB_OUTER_FRAME;
    else if (message == "WAVE_ALL")
      currentCombined = COMB_WAVE_WITH_OUTER;
    else if (message == "RIPPLE")
      currentCombined = COMB_RIPPLE;
    else if (message == "TWINKLE")
      currentCombined = COMB_RANDOM_TWINKLE;
    else if (message == "WATERFALL")
      currentCombined = COMB_WATERFALL;
    else if (message == "HEARTBEAT_ALL")
      currentCombined = COMB_HEARTBEAT_ALL;

    combinedStep = 0;
  }
}

// ==================== MQTT RECONNECT ====================
void reconnect() {
  while (!client.connected()) {
    if (client.connect("ESP32Client-Photobooth")) {
      // Subscribe to all topics
      client.subscribe("photobooth/letter/T/#");
      client.subscribe("photobooth/letter/M/#");
      client.subscribe("photobooth/letter/L/#");
      client.subscribe("photobooth/letter/R/#");
      client.subscribe("photobooth/letter/V/#");
      client.subscribe("photobooth/letter/OUTER/#");
      client.subscribe("photobooth/all_letters/#");
      client.subscribe("photobooth/all/#");
      client.subscribe("photobooth/sequence");
      client.subscribe("photobooth/combined");
    } else {
      delay(5000);
    }
  }
}

// ==================== HELPER FUNCTIONS ====================
int getLEDIndex(String name) {
  for (int i = 0; i < 6; i++) {
    if (String(leds[i].name) == name)
      return i;
  }
  return -1;
}

void updateSingleLED(int index) {
  int pwm =
      leds[index].state ? map(leds[index].brightness, 0, 100, 0, 1023) : 0;
  ledcWrite(leds[index].channel, pwm);
}

// ==================== INDIVIDUAL PATTERN RUNNER ====================
void runIndividualPatterns() {
  unsigned long currentMillis = millis();

  for (int i = 0; i < 6; i++) {
    if (!leds[i].state) {
      ledcWrite(leds[i].channel, 0);
      continue;
    }

    int maxBrightness = map(leds[i].brightness, 0, 100, 0, 1023);

    switch (leds[i].pattern) {
    case SOLID:
      updateSingleLED(i);
      break;

    case BREATHING:
      if (currentMillis - leds[i].lastUpdate >= 20) {
        leds[i].lastUpdate = currentMillis;
        leds[i].patternValue = (sin(leds[i].patternStep * 0.02094) + 1.0) / 2.0;
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
        leds[i].patternStep++;
        if (leds[i].patternStep >= 300)
          leds[i].patternStep = 0;
      }
      break;

    case PULSE:
      if (currentMillis - leds[i].lastUpdate >= 50) {
        leds[i].lastUpdate = currentMillis;
        if (leds[i].patternStep < 10) {
          leds[i].patternValue = leds[i].patternStep / 10.0;
        } else if (leds[i].patternStep < 20) {
          leds[i].patternValue = (20 - leds[i].patternStep) / 10.0;
        } else {
          leds[i].patternValue = 0;
        }
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
        leds[i].patternStep++;
        if (leds[i].patternStep >= 40)
          leds[i].patternStep = 0;
      }
      break;

    case FADE:
      if (currentMillis - leds[i].lastUpdate >= 20) {
        leds[i].lastUpdate = currentMillis;
        if (leds[i].patternStep < 100) {
          leds[i].patternValue = leds[i].patternStep / 100.0;
        } else if (leds[i].patternStep < 200) {
          leds[i].patternValue = (200 - leds[i].patternStep) / 100.0;
        }
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
        leds[i].patternStep++;
        if (leds[i].patternStep >= 200)
          leds[i].patternStep = 0;
      }
      break;

    case STROBE:
      if (currentMillis - leds[i].lastUpdate >= 100) {
        leds[i].lastUpdate = currentMillis;
        leds[i].patternValue = (leds[i].patternStep % 2 == 0) ? 1.0 : 0.0;
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
        leds[i].patternStep++;
      }
      break;

    case HEARTBEAT:
      if (currentMillis - leds[i].lastUpdate >= 30) {
        leds[i].lastUpdate = currentMillis;
        if (leds[i].patternStep < 10) {
          leds[i].patternValue = leds[i].patternStep / 10.0;
        } else if (leds[i].patternStep < 20) {
          leds[i].patternValue = (20 - leds[i].patternStep) / 10.0;
        } else if (leds[i].patternStep < 25) {
          leds[i].patternValue = 0;
        } else if (leds[i].patternStep < 35) {
          leds[i].patternValue = (leds[i].patternStep - 25) / 10.0;
        } else if (leds[i].patternStep < 45) {
          leds[i].patternValue = (45 - leds[i].patternStep) / 10.0;
        } else {
          leds[i].patternValue = 0;
        }
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
        leds[i].patternStep++;
        if (leds[i].patternStep >= 100)
          leds[i].patternStep = 0;
      }
      break;

    case CANDLE:
      if (currentMillis - leds[i].lastUpdate >= 50) {
        leds[i].lastUpdate = currentMillis;
        leds[i].patternValue = 0.7 + (random(0, 30) / 100.0);
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
      }
      break;

    case FIRE:
      if (currentMillis - leds[i].lastUpdate >= 30) {
        leds[i].lastUpdate = currentMillis;
        leds[i].patternValue = 0.5 + (random(0, 50) / 100.0);
        ledcWrite(leds[i].channel, (int)(maxBrightness * leds[i].patternValue));
      }
      break;
    }
  }
}

// ==================== SEQUENCE PATTERN RUNNER (letters only)
// ====================
void runSequencePattern() {
  if (currentSequence == SEQ_NONE)
    return;

  unsigned long currentMillis = millis();

  switch (currentSequence) {
  case SEQ_WAVE_LEFT:
    if (currentMillis - lastSequenceUpdate >= 200) {
      lastSequenceUpdate = currentMillis;
      for (int i = 0; i < 5; i++) {
        int brightness = (i == sequenceStep) ? leds[i].brightness : 0;
        ledcWrite(leds[i].channel,
                  leds[i].state ? map(brightness, 0, 100, 0, 1023) : 0);
      }
      sequenceStep = (sequenceStep + 1) % 5;
    }
    break;

  case SEQ_WAVE_RIGHT:
    if (currentMillis - lastSequenceUpdate >= 200) {
      lastSequenceUpdate = currentMillis;
      for (int i = 0; i < 5; i++) {
        int brightness = (i == (4 - sequenceStep)) ? leds[i].brightness : 0;
        ledcWrite(leds[i].channel,
                  leds[i].state ? map(brightness, 0, 100, 0, 1023) : 0);
      }
      sequenceStep = (sequenceStep + 1) % 5;
    }
    break;

  case SEQ_CENTER_OUT:
    if (currentMillis - lastSequenceUpdate >= 300) {
      lastSequenceUpdate = currentMillis;
      for (int i = 0; i < 5; i++)
        ledcWrite(leds[i].channel, 0);

      if (sequenceStep == 0) {
        ledcWrite(leds[2].channel, map(leds[2].brightness, 0, 100, 0, 1023));
      } else if (sequenceStep == 1) {
        ledcWrite(leds[1].channel, map(leds[1].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[3].channel, map(leds[3].brightness, 0, 100, 0, 1023));
      } else if (sequenceStep == 2) {
        ledcWrite(leds[0].channel, map(leds[0].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[4].channel, map(leds[4].brightness, 0, 100, 0, 1023));
      }
      sequenceStep = (sequenceStep + 1) % 3;
    }
    break;

  case SEQ_ALTERNATE:
    if (currentMillis - lastSequenceUpdate >= 400) {
      lastSequenceUpdate = currentMillis;
      if (sequenceStep % 2 == 0) {
        ledcWrite(leds[0].channel, map(leds[0].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[2].channel, map(leds[2].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[4].channel, map(leds[4].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[1].channel, 0);
        ledcWrite(leds[3].channel, 0);
      } else {
        ledcWrite(leds[1].channel, map(leds[1].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[3].channel, map(leds[3].brightness, 0, 100, 0, 1023));
        ledcWrite(leds[0].channel, 0);
        ledcWrite(leds[2].channel, 0);
        ledcWrite(leds[4].channel, 0);
      }
      sequenceStep++;
    }
    break;

  case SEQ_CHASE:
    if (currentMillis - lastSequenceUpdate >= 150) {
      lastSequenceUpdate = currentMillis;
      for (int i = 0; i < 5; i++) {
        int brightness =
            ((sequenceStep % 5) == i || ((sequenceStep - 1) % 5) == i)
                ? leds[i].brightness
                : 0;
        ledcWrite(leds[i].channel,
                  leds[i].state ? map(brightness, 0, 100, 0, 1023) : 0);
      }
      sequenceStep++;
    }
    break;

  case SEQ_SPARKLE:
    if (currentMillis - lastSequenceUpdate >= 300) {
      lastSequenceUpdate = currentMillis;
      for (int i = 0; i < 5; i++)
        ledcWrite(leds[i].channel, 0);
      int randomLED = random(0, 5);
      ledcWrite(leds[randomLED].channel,
                map(leds[randomLED].brightness, 0, 100, 0, 1023));
    }
    break;

  case SEQ_THEATER:
    if (currentMillis - lastSequenceUpdate >= 200) {
      lastSequenceUpdate = currentMillis;
      for (int i = 0; i < 5; i++) {
        int brightness = ((i + sequenceStep) % 2 == 0) ? leds[i].brightness : 0;
        ledcWrite(leds[i].channel,
                  leds[i].state ? map(brightness, 0, 100, 0, 1023) : 0);
      }
      sequenceStep = (sequenceStep + 1) % 2;
    }
    break;

  case SEQ_BOUNCE:
    if (currentMillis - lastSequenceUpdate >= 150) {
      lastSequenceUpdate = currentMillis;
      static int direction = 1;
      static int position = 0;

      for (int i = 0; i < 5; i++)
        ledcWrite(leds[i].channel, 0);
      ledcWrite(leds[position].channel,
                map(leds[position].brightness, 0, 100, 0, 1023));

      position += direction;
      if (position >= 4 || position <= 0)
        direction *= -1;
    }
    break;
  }
}

// ==================== COMBINED PATTERN RUNNER (all 6 strips)
// ====================
void runCombinedPattern() {
  if (currentCombined == COMB_NONE)
    return;

  unsigned long currentMillis = millis();

  switch (currentCombined) {
  case COMB_LETTERS_OUTER_SYNC: // All blink together
    if (currentMillis - lastCombinedUpdate >= 500) {
      lastCombinedUpdate = currentMillis;
      int