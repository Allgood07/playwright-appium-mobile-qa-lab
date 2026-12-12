# Playwright + Appium Mobile QA Lab

A minimal Android smoke test: Appium launches a native React Native app on an Android emulator and reads the text `Mobile QA Lab is ready` by accessibility ID. In the same test, Playwright’s API client checks that a separate loopback API returns HTTP `200` and `{"status":"ok"}` from `/health`. The app itself does not call that API. No browser or Metro server is needed for the test.

Scope: Stage A only. No business workflow, fault injection, iOS, video, or CI.

## Verified run

On macOS 15.7.4 (Apple Silicon), `ANDROID_SERIAL=emulator-5556 npm run test:android` exited `0`: **1 passed** in 8.9 s (1 worker, no retries). The APK was uninstalled after the test, both local servers stopped, and the emulator was shut down.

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
ANDROID_SERIAL=emulator-5556 npm run test:android
```

Playwright starts and stops the loopback API and Appium. Use a dedicated emulator: Appium installs and removes `com.mobileqalab` with `fullReset`. The HTML report is at `playwright-report/index.html`. Stop the emulator when finished:

```sh
adb -s emulator-5556 emu kill
```

## Code

- [`App.tsx`](App.tsx): single React Native screen.
- [`api/server.mjs`](api/server.mjs): local health endpoint.
- [`tests/android-smoke.spec.ts`](tests/android-smoke.spec.ts): the native UI and API checks in one smoke test, with an Appium session fixture and a screen object in [`tests/support/`](tests/support/).
