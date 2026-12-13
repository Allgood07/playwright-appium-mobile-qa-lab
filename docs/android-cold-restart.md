# E1 — Android pending assignment after a cold launch

The Android app records the pending text and submission ID in private app storage, keyed by `runId`, before starting the request. A cold launch restores the draft and the unconfirmed UI, not the network request. A manual Retry keeps the stored ID, and a definite response removes the pending record. The per-run sequence remains, so a later new Send cannot reuse a submission ID just because its text matches.

## Evidence from Android 15 (API 35), Pixel 6 emulator profile

- **Red — test-only commit `52bcc2b`:** ran against the APK from baseline `22cee30` (unchanged app). `pidof` confirmed the old PID was absent and `am start -W` reported `LaunchState: COLD`: `2507 → 2602`. The only failure was `restored draft after cold launch`: expected the original text, received `""`.
- **Green — same spec, unchanged:** `1 passed`. After `2494 → 2586`, the app restored the text, unconfirmed status, and enabled Retry. API still held one attempt and the original task. One Retry confirmed in UI and produced two attempts with one submission ID and the original task ID. After `2586 → 2654`, Retry was absent and the API still had exactly two attempts and one task.
- **Isolation:** a different run stored the same text under a different submission ID. Switching to the confirmed run did not show the other run's pending draft. Returning to the other run restored only its own pending draft and did not add an attempt.
- **Regressions on the new builds:** Android B and D reported `2 passed, 0 skipped`; the existing local iOS B reported `1 passed, 0 skipped` on iPhone 16e Simulator (iOS 26.3). No iOS test or CI changes.

[API snapshots, process IDs and cleanup from the reports](android-cold-restart-observations.json). The Appium session and APK are unchanged across each cold-launch comparison. Only `runId` is passed to the Activity. Red, green, and the regression reports verify `DELETE 204 → GET 404` for their allocated runs.

## Local commands

Use the [Android setup](../README.md#build-and-run) and a dedicated booted Android emulator. For red, check out `52bcc2b` and use its baseline APK (or build it with the Android build command). For green, use the fixed revision and rebuild the APK. The app is installed once by the E1 fixture before its first submission; the fixture does not reinstall or clear data between cold launches.

```sh
# Red, on the test-only revision / unfixed APK
ANDROID_SERIAL=emulator-5556 DEBUG=pw:webserver LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/e1-red \
  npx --no-install playwright test tests/assignment-cold-restart.spec.ts --output=test-results/e1-red

# Green, after rebuilding the fixed APK
ANDROID_SERIAL=emulator-5556 DEBUG=pw:webserver LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/e1-green \
  npx --no-install playwright test tests/assignment-cold-restart.spec.ts --output=test-results/e1-green

# Android regression
ANDROID_SERIAL=emulator-5556 DEBUG=pw:webserver LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/e1-android-bd \
  npx --no-install playwright test tests/assignment-retry.spec.ts tests/assignment-same-text.spec.ts --output=test-results/e1-android-bd
```

For the iOS regression, rebuild the Release `.app` with the [existing simulator setup](../ios/README.md), choose the already booted `IOS_SIMULATOR_UDID`, and use the XCUITest `APPIUM_HOME`:

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
DEBUG=pw:webserver LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/e1-ios-b \
  npx --no-install playwright test tests/ios-assignment-retry.spec.ts --output=test-results/e1-ios-b
```
