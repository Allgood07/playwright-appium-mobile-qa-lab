# Playwright + Appium Mobile QA Lab

**One submission, two attempts, one task.** The Android app submits a request to check the ice stock. The local API stores the task, then closes the connection before sending a response. The user backgrounds the app, opens it again and taps **Повторить** (Retry). The app reuses the original submission ID. A confirmation on screen alone cannot tell whether a duplicate task was created.

[One Playwright spec](tests/assignment-retry.spec.ts) uses Appium for native Android UI and lifecycle, and a separate Playwright API client to observe the server before backgrounding and after retry. The [original app launch and `/health` smoke](tests/android-smoke.spec.ts) is still available. No browser or Metro server is needed.

Scope: Stage B, on a local Android emulator. Foreground → background → foreground, not process death or a real production outage. No iOS, video, or CI.

## Verified run

On macOS 15.7.4 (Apple Silicon), with 1 worker and no Playwright retries:

| Run | Result |
| --- | --- |
| Normal | 1 passed in 16.9 s: confirmation in UI, two attempts with the same ID and one stored task. |
| Duplicate control | 1 failed as intended: same confirmation and same two-attempt check passed; task count was **2** instead of **1**. |
| Original smoke on the Stage B build | 1 passed in 9.5 s. |

[Observed server records, Android states and cleanup](docs/stage-b-evidence.md).

- Android 15 / API 35, AOSP `arm64-v8a` image revision 2 (`AE3A.240806.019`); Emulator 37.3.10; Platform-Tools 37.0.3.
- Node.js 22.17.1, npm 10.9.2, Corretto JDK 17.0.21.1, Gradle 8.14.3; React Native 0.81.5.
- Appium 3.2.0, UiAutomator2 6.7.0, WebdriverIO 9.23.3, Playwright 1.58.2.

## Prerequisites

- Apple Silicon Mac with hardware virtualization enabled and room for the Android SDK, emulator, and build caches.
- Node.js 22.17.1 (`.nvmrc`), npm 10.9.2, JDK 17 (`JAVA_HOME` set), and Android SDK Command-line Tools 19.0.
- SDK packages: Android platform 36, Build Tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, platform-tools, emulator, and the Android 15 (API 35) AOSP `arm64-v8a` system image. The build uses the checked-in Gradle 8.14.3 wrapper.
- Free localhost ports `3100`, `4723`, and emulator port pair `5556`/`5557`.

## Build and run

From the repository root, with `JAVA_HOME` and `ANDROID_HOME` set to your JDK 17 and SDK locations:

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
