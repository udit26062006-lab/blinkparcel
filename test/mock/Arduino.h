// Small host-only stand-in for the Arduino APIs exercised by a replay sketch.
#pragma once
#include <stdint.h>
#include <cassert>
constexpr uint8_t HIGH = 1, LOW = 0, OUTPUT = 1, LED_BUILTIN = 13;
static unsigned long clock_ms = 0;
static int led = -1;
static bool pinConfigured = false;
inline unsigned long millis() { return clock_ms; }
inline void pinMode(int pin, int dir) {
  assert(pin == LED_BUILTIN && dir == OUTPUT);
  pinConfigured = true;
}
inline void digitalWrite(int pin, int level) {
  assert(pinConfigured && pin == LED_BUILTIN);
  led = level;
}
struct MockPort {
  int incoming = -1;
  void begin(int baud) { assert(baud == 9600); }
  bool available() const { return incoming != -1; }
  int read() { int ch = incoming; incoming = -1; return ch; }
};
static MockPort Serial;
