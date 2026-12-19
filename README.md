# BlinkParcel

**Send a blinking light to someone who can help.**

[Open the recorder](https://udit26062006-lab.github.io/blinkparcel/) · [Play a shared example](https://udit26062006-lab.github.io/blinkparcel/#bp1.0.b4.6o.6o.6o.6o.k0.168.6o.6o.6o.6o.k0.168.6o.6o.6o.6o.k0.168) · [Get the Arduino example](examples/BlinkParcel/BlinkParcel.ino)

When a board fails during a robotics practice session, “the light keeps blinking” gives a teammate very little to go on. BlinkParcel records the on and off durations of one indicator. Anyone with the replay link can inspect the waveform, slow it down, or reproduce the timing on a physical LED. The video stays on the sender’s device.

<img src="src/board.svg" width="580" alt="Illustration of the controller board used in the test clip. The status LED is labelled D1.">

## Try it without any equipment

1. Open the recorder and select **Video**. Choose **Try a test clip**.
2. Leave the target on the centre status LED and select **Analyse video**. Keep the tab open while it samples the clip.
3. Check the nine flashes in **Intervals**. Select an interval to inspect it on the simulated board.
4. Select **Share replay**, copy the link and open it in another tab. The receiver gets the same timing without the original footage.
5. Use **Export** for a text service note, a CSV of transitions or an Arduino sketch.

The [synthetic test video](src/demo.mp4) lasts 10 seconds at 25 frames per second. It begins with 400 ms of darkness and contains three 3.20-second cycles. Each cycle has two 240 ms flashes followed by one 720 ms flash. The [reference CSV](examples/intervals.csv) lists all 19 intervals. The video’s duty cycle is 36%. The default interactive demo omits the initial 400 ms, so its duty cycle is 37.5%.

## Record a real signal

| Input | What to do |
| --- | --- |
| Camera | Allow camera access, steady your phone and tap one LED. Fit the inner circle around it. Start recording and stop after two or three cycles. |
| Video | Open a local clip. Scrub to a bright frame and tap the LED. The scanner reads up to the first 30 seconds from the beginning. |
| Tap | Hold the pad or spacebar while the light is lit. Release in each gap. Use **Undo last flash** to correct a mistake. The final release ends the recording. |

Capture one indicator at a time. Include the device model and any observed colours separately when you send a report. Some devices use colour as well as timing, as in [Dell’s Latitude indicator guide](https://www.dell.com/support/kbdoc/en-in/000131044/diagnostic-and-battery-indicators-for-dell-latitude-laptops-and-tablets). BlinkParcel describes timing only. Consult the correct model’s manual for any interpretation.

## Signal processing

- **Local contrast.** Each camera frame supplies a 40 × 40 pixel sample window. The average of the brightest 12% of the centre is compared with the surrounding ring. Subtracting the background reduces sensitivity to broad changes in room brightness.
- **Time base.** Camera capture timestamps frames as they arrive. Video mode uses fixed 40 ms seeks so a busy display cannot silently skip flashes during playback. Decoding can take longer than the clip itself.
- **Edge detection.** Separate thresholds at 63% and 37% of the observed range reduce chatter. An interior excursion shorter than 75 ms is merged with its neighbours. Edges are placed halfway between adjacent samples.
- **Pattern estimation.** The shortest matching group of pulse widths and dark gaps is tested against later groups with tolerance for jitter. A repeat needs at least three observed flashes and two complete groups. The summary reports a median period and the fraction of total time lit. A relative width ratio of at least 1.65 and separation of 90 ms distinguish short from long.
- **Replay.** The link fragment contains a version number, initial state and base-36 millisecond durations. Only the timing is included. The decoder validates lengths, total time and run count before playback. No account, server database or external library is required.

The recorder is intended for visible status lights. It cannot recover colour codes or measure high-frequency PWM. Movement, glare, changing exposure, low frame rates and partial cycles can produce wrong counts. Inspect the waveform before relying on a result. The displayed replay slows very fast sequences. CSV and sketch exports preserve the original intervals.

## Reproduce it on a board

Open [BlinkParcel.ino](examples/BlinkParcel/BlinkParcel.ino) in the Arduino IDE using a board that defines `LED_BUILTIN`. The sketch drives the onboard LED once at startup. Send `r` in Serial Monitor at 9600 baud to repeat it. For an active-low onboard LED, set `ON_LEVEL` to `LOW`. The sketch uses [non-blocking timing with millis()](https://docs.arduino.cc/built-in-examples/digital/BlinkWithoutDelay/).

A practical hardware check is to record this example back into BlinkParcel. Compare the observed count, pulse widths and repeat period with the CSV. The included C++ test uses a simulated Arduino interface. It does not establish real-camera or physical-board accuracy.

## Privacy and offline use

Camera mode requests video only. The app samples pixels in the browser and does not record a movie. No filenames, frames, audio or device identifiers are put into a replay link. Anyone with the link can read the timing. Links do not expire automatically.

Download [index.html](https://github.com/udit26062006-lab/blinkparcel/raw/refs/heads/main/index.html) for a standalone copy, including the test clip. Camera access requires a supported secure browser context. Use the HTTPS site when in doubt.

## Build and verify

Use Node.js 20 or newer. There are no packages to install.

```sh
node build.mjs
node --test
```

The test suite checks signal extraction, interval boundaries, corrupted links, jitter, dropped frames, replay and exports. With FFmpeg installed it decodes and measures the bundled MP4. With g++ installed it compiles the generated sketch against a simulated clock and LED, checking 21,002 states including a timer wrap and serial restart. These two optional tests report a skip if the tools are unavailable.

Edit the files under `src/` and rebuild the single-file app. GitHub Pages serves `index.html` from the root of `main`.
