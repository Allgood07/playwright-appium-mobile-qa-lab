# Playwright + Appium Mobile QA Lab

**One submission, two attempts, one task.** A server can save an assignment even when its reply is lost. If the user retries after switching apps, the UI can say “Assignment accepted” even though the server created a duplicate. In the normal run, two attempts with the same submission ID leave **one** task. With deduplication disabled, the same UI confirms success, but the same test finds **two** tasks and fails.

[Watch the 29-second Android demo (MP4, no audio)](docs/demo/assignment-retry.mp4?raw=true) · [API data from that exact recording](docs/demo/api-observation.json). It shows the lost confirmation → Home → return → Retry → «Поручение принято», then the independent task count. The video is a separate normal-mode run, not footage from CI or the control test.

[Stage B spec](tests/assignment-retry.spec.ts) · [Stage D spec](tests/assignment-same-text.spec.ts) · [Normal and control commands](#normal-and-control-runs) · [Stage B observations and owner review](docs/stage-b-evidence.md)

Case B uses Appium to background and foreground the same running app without relaunching it. Playwright’s separate API client reads what was stored before backgrounding and after retry. The [original app launch and `/health` smoke](tests/android-smoke.spec.ts) is unchanged. No browser or Metro server is needed.

A [separate local Android test (E1)](docs/android-cold-restart.md) checks that the app restores a pending assignment after an explicit `am force-stop` and cold launch without sending it automatically. This is not a test of OS eviction under memory pressure.

- **Android 15 emulator:** cases B and D run in GitHub Actions.
- **iPhone 16e Simulator (iOS 26.3):** the short pilot and case B were verified locally through Appium XCUITest. See the [iOS instructions](ios/README.md) and [case B evidence](ios/evidence/assignment-retry.json). No iOS CI, physical iPhone test, or case D on iOS.

See the [blind QA Reviewer experiment](docs/reviewer-blind-pair.md) for a controlled comparison of two tests that see the same successful UI but differ in whether they catch a duplicate task. The experiment is separate from ordinary test discovery and CI.

## CI evidence

The Android CI job runs exactly two normal scenarios in one Playwright invocation on Android 15 (`x86_64`), using one APK build, one worker, and no retries:

- **B — Retry after backgrounding:** two attempts with one submission ID leave one task.
- **D — Two independent Sends with the same text:** four attempts with two submission IDs leave two distinct tasks.

Each test provisions and cleans up its own API run and Appium session. CI checks the emulator ABI against the React Native and Hermes libraries in the APK and requires **2 passed, 0 skipped** for the two spec files. The `android-playwright-report` artifact contains one `index.html` for both tests; `android-diagnostics` contains the results and, on test failure, logcat, activity state, and a screenshot. GitHub requires sign-in for artifact downloads.

`LAB_DUPLICATE_TASKS=1` (B: an extra task on retry) and `LAB_DEDUP_BY_TEXT=1` (D: a missing task for an independent Send) are intentionally failing controls. They are disabled in CI and [reproduced separately](#normal-and-control-runs). [Historical run #48984465029](https://github.com/Allgood07/playwright-appium-mobile-qa-lab/actions/runs/48984465029) covers B only.

## API-only contract checks (F)

- **F1:** two client requests for the same submission are in flight together. One reply is lost, the other acknowledges the task, and an independent GET finds two attempts but only one task. This checks concurrent client delivery, not all possible races.
- **F2:** reusing an ID with different text returns `409` and leaves the entire original task record unchanged.

From the repository root, with Node and npm (no Android setup, Appium, APK, or browser installation):

```sh
npm ci --prefix api-tests
npm run test:api
```

The API-only configuration starts the existing server in normal mode. Each case creates and removes its own run and verifies `DELETE 204 → GET 404`. The [independent GitHub Actions workflow](.github/workflows/api-assignments.yml) checks both named tests, **2 passed, 0 skipped**, with no retries, and uploads the HTML report and JSON results. Locally, open `playwright-report/api/index.html` for the requests, outcomes and snapshots.

Use F to check the server storage contract. Use the mobile B/D/E scenarios to check user actions and app state, including backgrounding, native Retry, and Android cold recovery. Passing F is not a substitute for the mobile tests.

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

Work from the repository root. Set `JAVA_HOME` and `ANDROID_HOME` to your JDK 17 and SDK locations:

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
mkdir -p test-results/console
```

### Normal and control runs

Run each command separately so the expected control failure does not stop the next run. Console output is saved to a separate log for each run.

#### Stage B: retry across a background transition

Run the normal scenario (exit `0`):

```sh
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/assignment-normal \
  npm run test:assignment -- --output=test-results/assignment-normal >test-results/console/assignment-normal.log 2>&1
```

Run the same spec and assertions with server deduplication disabled (expected exit `1`, `stored tasks after retry`: expected `1`, received `2`):

```sh
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=1 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/assignment-control \
  npm run test:assignment -- --output=test-results/assignment-control >test-results/console/assignment-control.log 2>&1
```

`LAB_DUPLICATE_TASKS` defaults to `0`. Both Stage B runs drop the first response **after** saving the task; only handling of the retry differs. Playwright attaches before/after server data, the Appium lifecycle states and a screenshot of the confirmation to each report. Open one with `npx --no-install playwright show-report playwright-report/assignment-normal` (or substitute `assignment-control`).

#### Stage D: independent Sends with identical text

In one native session, Send the same assignment twice, using Retry after each lost response. In normal mode both confirmations appear, the API reports `A drop, A ack, B drop, B ack` with distinct submission IDs, and two tasks are stored (exit `0`):

```sh
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/same-text-normal \
  npx --no-install playwright test tests/assignment-same-text.spec.ts --output=test-results/same-text-normal >test-results/console/same-text-normal.log 2>&1
```

Run the same spec with the opt-in text deduplication control. The API incorrectly stores one task per text, not per submission ID. Response loss, acknowledgments and attempt order are unchanged; both Sends are confirmed. The expected exit is `1`, only at `stored tasks after two independent Sends (Stage D)`: expected `2`, received `1`.

```sh
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=1 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/same-text-control \
  npx --no-install playwright test tests/assignment-same-text.spec.ts --output=test-results/same-text-control >test-results/console/same-text-control.log 2>&1
```

`LAB_DEDUP_BY_TEXT` defaults to `0`. The API refuses to start if both controls are `1`. Open the report with `npx --no-install playwright show-report playwright-report/same-text-normal` (or substitute `same-text-control`) and compare `server-before-second-send`, `server-after-second-send` (after B loses its response, before Retry), and `server-after-second-retry`.

#### Original smoke

To run the original smoke separately:

```sh
ANDROID_SERIAL=emulator-5556 PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/smoke \
  npm run test:android -- --output=test-results/smoke
```

Playwright starts and stops the loopback API and Appium. The business fixture allocates a unique in-memory run and passes its ID to the app via an Android intent. The app sends the actual POSTs via the emulator’s host alias `10.0.2.2`; Playwright reads the run separately at `127.0.0.1`. For each Stage B and D run, check the `run-cleanup` attachment for DELETE `204`, then GET `404`, including on the expected control failures. Use a dedicated emulator: Appium installs and removes `com.mobileqalab` with `fullReset`. Stop the emulator when finished:

```sh
adb -s emulator-5556 emu kill
```

## Code

- [`App.tsx`](App.tsx): React Native screen, submit/retry state and client-generated submission ID.
- [`api/server.mjs`](api/server.mjs): local health and submission API, response drop, and per-run test endpoints.
- [`tests/assignment-retry.spec.ts`](tests/assignment-retry.spec.ts): independently checks what was stored and what the user sees after retrying across a background transition.
- [`tests/assignment-same-text.spec.ts`](tests/assignment-same-text.spec.ts): checks that independent Sends with identical text do not overwrite or collapse tasks.
- [`tests/android-smoke.spec.ts`](tests/android-smoke.spec.ts): the original native ready screen and API health check.
