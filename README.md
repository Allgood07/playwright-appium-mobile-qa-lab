# Playwright + Appium Mobile QA Lab

**One submission, two attempts, one task.** A server can save an assignment even when its reply is lost. If the user retries after switching apps, the UI can say “Assignment accepted” even though the server created a duplicate. In the normal run, two attempts with the same submission ID leave **one** task. With deduplication disabled, the same UI confirms success, but the same test finds **two** tasks and fails.

[Watch the 29-second Android demo (MP4, no audio)](docs/demo/assignment-retry.mp4?raw=true) · [API data from that exact recording](docs/demo/api-observation.json). It shows the lost confirmation → Home → return → Retry → «Поручение принято», then the independent task count. The video is a separate normal-mode run, not footage from CI or the control test.

[Business spec](tests/assignment-retry.spec.ts) · [Completed GitHub Actions run #48984465029](https://github.com/Allgood07/playwright-appium-mobile-qa-lab/actions/runs/48984465029) · [Normal and control commands](#normal-and-control-runs) · [Stage B observations and owner review](docs/stage-b-evidence.md)

Appium drives the native UI and checks foreground/background state. Playwright’s separate API client reads what was stored before backgrounding and after retry. The [original app launch and `/health` smoke](tests/android-smoke.spec.ts) is unchanged. No browser or Metro server is needed. The lab models a lost reply on an Android emulator, not process death, iOS, or a real production outage.

## CI evidence

The linked run passed the normal business spec on Ubuntu 24.04 with an Android 15 (`x86_64`) emulator. It checks the running emulator ABI against the React Native and Hermes libraries in the APK before Appium launches it. The run page has `android-playwright-report` (unzip and open `index.html`) and `android-diagnostics` artifacts; GitHub requires sign-in for downloads. The workflow also captures logcat, activity state, and an emulator screenshot on test failure.

## Local reproduction verified

From a fresh clone on macOS 15.7.4 (Apple Silicon), using the SDK packages below, `npm ci`, a fresh UiAutomator2 install, and a fresh ARM64 APK: normal **1 passed (16.8 s)**; duplicate control **1 failed at task count (expected 1, received 2)**; original smoke **1 passed (10.3 s)**. One worker, no Playwright retries.

- Android 15 / API 35, AOSP `arm64-v8a` image revision 2 (`AE3A.240806.019`); Emulator 37.3.10; Platform-Tools 37.0.3.
- Node.js 22.17.1, npm 10.9.2, Corretto JDK 17.0.21.1, Gradle 8.14.3; React Native 0.81.5.
- Appium 3.2.0, UiAutomator2 6.7.0, WebdriverIO 9.23.3, Playwright 1.58.2.

## Prerequisites

- Apple Silicon Mac with hardware virtualization enabled and room for the Android SDK, emulator, and build caches.
- Node.js 22.17.1 (`.nvmrc`), npm 10.9.2, JDK 17 (`JAVA_HOME` set), and Android SDK Command-line Tools 19.0.
- SDK packages: Android platform 36, Build Tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, platform-tools, emulator, and the Android 15 (API 35) AOSP `arm64-v8a` system image. The build uses the checked-in Gradle 8.14.3 wrapper.
- Free localhost ports `3100`, `4723`, and emulator port pair `5556`/`5557`.

## Build and run

Work from the repository root. To reproduce the review branch before it is merged, use `git clone --branch stage-c https://github.com/Allgood07/playwright-appium-mobile-qa-lab.git`. Set `JAVA_HOME` and `ANDROID_HOME` to your JDK 17 and SDK locations:

```sh
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/19.0/bin:$PATH"
sdkmanager --licenses
sdkmanager 'platform-tools' 'emulator' 'system-images;android-35;default;arm64-v8a' \
  'platforms;android-36' 'build-tools;36.0.0' 'ndk;27.1.12297006' 'cmake;3.22.1'

npm ci
export APPIUM_HOME="$PWD/.appium"
npm run appium:install
(cd android && ./gradlew --no-daemon --max-workers=4 :app:assembleRelease -PreactNativeArchitectures=arm64-v8a)
```

The APK includes the JavaScript bundle and is signed with the local debug key for emulator use only. Build it again after changing the app.

Create a dedicated emulator once, then start it in its own terminal:

```sh
printf 'no\n' | avdmanager create avd --name mobile-qa-lab-api35 \
  --package 'system-images;android-35;default;arm64-v8a' --device pixel_6
emulator -avd mobile-qa-lab-api35 -port 5556 -no-window -no-audio -no-snapshot -gpu software
```

In a second terminal with the same SDK and JDK environment, from the repository root:

```sh
export APPIUM_HOME="$PWD/.appium"
adb -s emulator-5556 wait-for-device
adb -s emulator-5556 shell getprop sys.boot_completed  # wait for 1 before proceeding
```

### Normal and control runs

Run the normal scenario (exit `0`):

```sh
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/assignment-normal \
  npm run test:assignment -- --output=test-results/assignment-normal
```

Run the same spec and assertions with server deduplication disabled (expected exit `1`, `stored tasks after retry`: expected `1`, received `2`):

```sh
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=1 PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/assignment-control \
  npm run test:assignment -- --output=test-results/assignment-control
```

`LAB_DUPLICATE_TASKS` defaults to `0`. Both modes drop the first response **after** saving the task; only handling of the retry differs. Playwright attaches before/after server data, the Appium lifecycle states and a screenshot of the confirmation to each report. Open one with `npx --no-install playwright show-report playwright-report/assignment-normal` (or substitute `assignment-control`). To run the original smoke separately:

```sh
ANDROID_SERIAL=emulator-5556 PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/smoke \
  npm run test:android -- --output=test-results/smoke
```

Playwright starts and stops the loopback API and Appium. The business fixture allocates a unique in-memory run and passes its ID to the app via an Android intent. The app sends the actual POSTs via the emulator’s host alias `10.0.2.2`; Playwright reads the run separately at `127.0.0.1`. The fixture deletes that run and verifies `GET` returns `404` even after the expected failure. Use a dedicated emulator: Appium installs and removes `com.mobileqalab` with `fullReset`. Stop the emulator when finished:

```sh
adb -s emulator-5556 emu kill
```

## Code

- [`App.tsx`](App.tsx): React Native screen, submit/retry state and client-generated submission ID.
- [`api/server.mjs`](api/server.mjs): local health and submission API, response drop, and per-run test endpoints.
- [`tests/assignment-retry.spec.ts`](tests/assignment-retry.spec.ts): independently checks what was stored and what the user sees, in both server modes.
- [`tests/android-smoke.spec.ts`](tests/android-smoke.spec.ts): the original native ready screen and API health check.
