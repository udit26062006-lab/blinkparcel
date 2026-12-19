// Replay the exported test clip against an independent 25 fps timing reference.
#include <Arduino.h>
#include <climits>
#include <iostream>
#include "BlinkParcel.ino"
static bool expected(unsigned long t) {
  if (t < 400 || t >= 10000) return false;
  auto within = (t - 400) % 3200;
  return within < 240 || (within >= 480 && within < 720)
                      || (within >= 960 && within < 1680);
}
static void check(unsigned long start) {
  for(unsigned long t = 0; t <= 10500; ++t) {
    clock_ms = start + t;
    loop();
    assert(led == (expected(t) ? HIGH : LOW));
  }
}
int main() {
  setup();
  check(0);
  clock_ms = ULONG_MAX - 501;
  Serial.incoming = 'r';
  check(clock_ms);
  std::cout << "Replayed twice, including unsigned clock wrap. 21002 state checks passed.\n";
}
