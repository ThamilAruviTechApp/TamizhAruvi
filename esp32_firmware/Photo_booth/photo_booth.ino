// =====================================================
// ESP32 PANEL ANIMATION
//
// TOP    = GPIO 14
// MIDDLE = GPIO 15
// BOTTOM = GPIO 13
// LETTER = GPIO 26
// =====================================================

#define TOP_PIN     14
#define MIDDLE_PIN  15
#define BOTTOM_PIN  13
#define LETTER_PIN  26

// PWM settings
#define PWM_FREQ 5000
#define PWM_RES  8       // 8-bit = 0 to 255

// Fade settings
#define FADE_TIME 1000   // 1 second fade
#define FADE_STEP 5      // smaller = smoother


// =====================================================
// SET BRIGHTNESS
// =====================================================

void setBrightness(int pin, int brightness)
{
  brightness = constrain(brightness, 0, 255);
  ledcWrite(pin, brightness);
}


// =====================================================
// FADE IN ONE OBJECT
// =====================================================

void fadeIn(int pin)
{
  for (int brightness = 0; brightness <= 255; brightness += FADE_STEP)
  {
    setBrightness(pin, brightness);
    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(pin, 255);
}


// =====================================================
// FADE OUT ONE OBJECT
// =====================================================

void fadeOut(int pin)
{
  for (int brightness = 255; brightness >= 0; brightness -= FADE_STEP)
  {
    setBrightness(pin, brightness);
    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(pin, 0);
}


// =====================================================
// ALL OBJECTS FADE IN
// =====================================================

void objectsFadeIn()
{
  for (int brightness = 0; brightness <= 255; brightness += FADE_STEP)
  {
    setBrightness(TOP_PIN, brightness);
    setBrightness(MIDDLE_PIN, brightness);
    setBrightness(BOTTOM_PIN, brightness);

    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(TOP_PIN, 255);
  setBrightness(MIDDLE_PIN, 255);
  setBrightness(BOTTOM_PIN, 255);
}


// =====================================================
// ALL OBJECTS FADE OUT
// =====================================================

void objectsFadeOut()
{
  for (int brightness = 255; brightness >= 0; brightness -= FADE_STEP)
  {
    setBrightness(TOP_PIN, brightness);
    setBrightness(MIDDLE_PIN, brightness);
    setBrightness(BOTTOM_PIN, brightness);

    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(TOP_PIN, 0);
  setBrightness(MIDDLE_PIN, 0);
  setBrightness(BOTTOM_PIN, 0);
}


// =====================================================
// OBJECTS FADE IN + LETTER FADE OUT
// =====================================================

void objectsInLetterOut()
{
  for (int brightness = 0; brightness <= 255; brightness += FADE_STEP)
  {
    setBrightness(TOP_PIN, brightness);
    setBrightness(MIDDLE_PIN, brightness);
    setBrightness(BOTTOM_PIN, brightness);

    setBrightness(LETTER_PIN, 255 - brightness);

    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(TOP_PIN, 255);
  setBrightness(MIDDLE_PIN, 255);
  setBrightness(BOTTOM_PIN, 255);
  setBrightness(LETTER_PIN, 0);
}


// =====================================================
// OBJECTS FADE OUT + LETTER FADE IN
// =====================================================

void objectsOutLetterIn()
{
  for (int brightness = 0; brightness <= 255; brightness += FADE_STEP)
  {
    setBrightness(TOP_PIN, 255 - brightness);
    setBrightness(MIDDLE_PIN, 255 - brightness);
    setBrightness(BOTTOM_PIN, 255 - brightness);

    setBrightness(LETTER_PIN, brightness);

    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(TOP_PIN, 0);
  setBrightness(MIDDLE_PIN, 0);
  setBrightness(BOTTOM_PIN, 0);
  setBrightness(LETTER_PIN, 255);
}


// =====================================================
// ALL FOUR FADE IN TOGETHER
// =====================================================

void allFadeIn()
{
  for (int brightness = 0; brightness <= 255; brightness += FADE_STEP)
  {
    setBrightness(TOP_PIN, brightness);
    setBrightness(MIDDLE_PIN, brightness);
    setBrightness(BOTTOM_PIN, brightness);
    setBrightness(LETTER_PIN, brightness);

    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(TOP_PIN, 255);
  setBrightness(MIDDLE_PIN, 255);
  setBrightness(BOTTOM_PIN, 255);
  setBrightness(LETTER_PIN, 255);
}


// =====================================================
// ALL FOUR FADE OUT TOGETHER
// =====================================================

void allFadeOut()
{
  for (int brightness = 255; brightness >= 0; brightness -= FADE_STEP)
  {
    setBrightness(TOP_PIN, brightness);
    setBrightness(MIDDLE_PIN, brightness);
    setBrightness(BOTTOM_PIN, brightness);
    setBrightness(LETTER_PIN, brightness);

    delay(FADE_TIME / (255 / FADE_STEP));
  }

  setBrightness(TOP_PIN, 0);
  setBrightness(MIDDLE_PIN, 0);
  setBrightness(BOTTOM_PIN, 0);
  setBrightness(LETTER_PIN, 0);
}


// =====================================================
// SETUP
// =====================================================

void setup()
{
  // Configure PWM
  ledcAttach(TOP_PIN, PWM_FREQ, PWM_RES);
  ledcAttach(MIDDLE_PIN, PWM_FREQ, PWM_RES);
  ledcAttach(BOTTOM_PIN, PWM_FREQ, PWM_RES);
  ledcAttach(LETTER_PIN, PWM_FREQ, PWM_RES);

  // Start everything OFF
  setBrightness(TOP_PIN, 0);
  setBrightness(MIDDLE_PIN, 0);
  setBrightness(BOTTOM_PIN, 0);
  setBrightness(LETTER_PIN, 0);
}


// =====================================================
// MAIN LOOP
// =====================================================

void loop()
{
  // ---------------------------------------------------
  // STEP 1
  // TOP FADES IN
  // ---------------------------------------------------

  fadeIn(TOP_PIN);

  // 1 second delay
  delay(1000);


  // ---------------------------------------------------
  // STEP 2
  // MIDDLE FADES IN
  // ---------------------------------------------------

  fadeIn(MIDDLE_PIN);

  // 2 second delay
  delay(2000);


  // ---------------------------------------------------
  // STEP 3
  // BOTTOM FADES IN
  // ---------------------------------------------------

  fadeIn(BOTTOM_PIN);

  // 2 second delay
  delay(2000);


  // ---------------------------------------------------
  // STEP 4
  // LETTER FADES IN
  // ---------------------------------------------------

  fadeIn(LETTER_PIN);

  // Everything ON for 3 seconds
  delay(3000);


  // ---------------------------------------------------
  // STEP 5
  // ALL 3 OBJECTS FADE OUT
  // LETTER REMAINS ON
  // ---------------------------------------------------

  objectsFadeOut();


  // 1 second delay
  delay(1000);


  // ---------------------------------------------------
  // STEP 6
  // ALTERNATING EFFECT FOR 6 SECONDS
  //
  // Objects ON / Letter OFF
  // then
  // Objects OFF / Letter ON
  // ---------------------------------------------------

  unsigned long startTime = millis();

  while (millis() - startTime < 6000)
  {
    // Objects fade IN
    // Letter fades OUT
    objectsInLetterOut();

    // Small hold
    delay(300);

    // Objects fade OUT
    // Letter fades IN
    objectsOutLetterIn();

    // Small hold
    delay(300);
  }


  // ---------------------------------------------------
  // STEP 7
  // EVERYTHING ON FOR 5 SECONDS
  // ---------------------------------------------------

  setBrightness(TOP_PIN, 255);
  setBrightness(MIDDLE_PIN, 255);
  setBrightness(BOTTOM_PIN, 255);
  setBrightness(LETTER_PIN, 255);

  delay(5000);


  // ---------------------------------------------------
  // STEP 8
  // EVERYTHING FADE IN / FADE OUT
  // TOGETHER FOR 15 SECONDS
  // ---------------------------------------------------

  unsigned long fadeStart = millis();

  while (millis() - fadeStart < 15000)
  {
    // All fade IN
    allFadeIn();

    // All fade OUT
    allFadeOut();
  }


  // ---------------------------------------------------
  // LOOP RESTARTS
  // ---------------------------------------------------

  delay(500);
}
