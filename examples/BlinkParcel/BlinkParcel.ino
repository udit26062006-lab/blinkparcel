// BlinkParcel: play this capture once on an Arduino with LED_BUILTIN.
// Send r over Serial (9600 baud) to replay. Use LOW below for an active-low LED.
#include <Arduino.h>
const uint8_t ON_LEVEL = HIGH;
const uint8_t OFF_LEVEL = (ON_LEVEL == HIGH) ? LOW : HIGH;
const bool startsOn = false;
const uint16_t intervals[] = { 400, 240, 240, 240, 240, 720, 1520, 240, 240, 240, 240, 720, 1520, 240, 240, 240, 240, 720, 1520 };
const uint16_t count = sizeof(intervals) / sizeof(intervals[0]);
uint16_t pos = 0;
unsigned long edge = 0;

void showSegment() {
  bool lit = pos < count && ((pos % 2 == 0) == startsOn);
  digitalWrite(LED_BUILTIN, lit ? ON_LEVEL : OFF_LEVEL);
}

void restart() {
  pos = 0;
  edge = millis();
  showSegment();
}

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  restart();
}

void loop() {
  if (Serial.available() && Serial.read() == 'r') restart();
  unsigned long now = millis();
  while (pos < count && now - edge >= intervals[pos]) {
    edge += intervals[pos++];
    showSegment();
  }
}
