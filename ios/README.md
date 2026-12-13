# iOS simulator launch smoke

The `MobileQaLab` target renders the existing React Native `App.tsx`. The Release build embeds its JavaScript bundle, so this launch does not need Metro or the lab API. Verified with React Native 0.81.5, Node 22.17.1, CocoaPods 1.17.0, Xcode 26.3, and a booted iPhone 16e simulator running iOS 26.3. See the [actual simulator screenshot](simulator-smoke.png).

From the repository root, with Node and CocoaPods on `PATH` and the simulator already booted:

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcrun simctl list devices booted
export SIM_UDID='<booted iPhone 16e UDID>'

npm ci
export SSL_CERT_FILE=/etc/ssl/cert.pem
export ENTERPRISE_REPOSITORY=https://repo.maven.apache.org/maven2
(cd ios && pod install)

xcodebuild -workspace ios/MobileQaLab.xcworkspace -scheme MobileQaLab \
  -configuration Release -destination "platform=iOS Simulator,id=$SIM_UDID" \
  -derivedDataPath ios/DerivedData -jobs 4 CODE_SIGNING_ALLOWED=NO -quiet build

xcrun simctl install "$SIM_UDID" ios/DerivedData/Build/Products/Release-iphonesimulator/MobileQaLab.app
xcrun simctl launch "$SIM_UDID" com.mobileqalab.ios
xcrun simctl io "$SIM_UDID" screenshot /tmp/mobile-qa-lab-ios.png
```

Capture the screenshot once **Mobile QA Lab is ready** is visible. A launch without a test run ID only shows that screen.

## XCUITest pilot: one Send, no Retry

Verified on the same iPhone 16e simulator with Appium 3.2.0, XCUITest 10.43.1 (WebDriverAgent 11.4.1), and Playwright 1.58.2. Build the Release `.app` above. From the repository root, keep `DEVELOPER_DIR` set and choose the already booted simulator's UDID:

```sh
export APPIUM_HOME="$PWD/.appium/ios"
export IOS_SIMULATOR_UDID="$SIM_UDID"
npm exec --no -- appium driver install xcuitest@10.43.1  # once per APPIUM_HOME

DEBUG=pw:webserver LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/ios-response-drop \
  npx --no-install playwright test tests/ios-response-drop.spec.ts --output=test-results/ios-response-drop
```

Playwright starts the loopback API and Appium. XCUITest installs and launches the app with `--lab-run-id`; the app makes the request to `localhost:3100`. The test reads back the exact text entered natively before tapping Send once. It checks the unconfirmed UI and the enabled Retry button without tapping Retry. The HTML report includes the screenshot, observed API records, and `DELETE 204 → GET 404` cleanup. If the task count, attempts, or UI differ, the test fails without retrying the submission. The Appium session closes without shutting down the simulator.

Verified result: **1 passed**. See the [actual UI](evidence/response-drop.png) and [API observation and cleanup](evidence/response-drop.json) from that same run. This short spec does not cover backgrounding or Retry.

## XCUITest case B: retry after backgrounding

Use the same Release app, booted simulator, and `DEVELOPER_DIR`, `IOS_SIMULATOR_UDID`, and `APPIUM_HOME` setup above. Run separately because the duplicate control intentionally fails:

```sh
# Normal: 1 passed, the original task ID is unchanged.
DEBUG=pw:webserver LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/ios-assignment-normal \
  npx --no-install playwright test tests/ios-assignment-retry.spec.ts --output=test-results/ios-assignment-normal

# Duplicate control: expected 1 task, received 2, after the same UI confirmation.
DEBUG=pw:webserver LAB_DUPLICATE_TASKS=1 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/ios-assignment-control \
  npx --no-install playwright test tests/ios-assignment-retry.spec.ts --output=test-results/ios-assignment-control
```

XCUITest presses Home and activates the existing app. It checks foreground → background (running or suspended) → foreground, with the same foreground app PID before and after. The test checks the draft, enabled Retry button, and unchanged API records before tapping Retry once. Both iOS specs use the same native entry helper: it waits for the field to reflect each character and the spec checks the exact text before Send.

Verified on iPhone 16e / iOS 26.3: normal **1 passed**; duplicate control reached UI confirmation and failed only at **Expected: 1, Received: 2**. The short pilot still passes. See the [observed states, PIDs, API records and cleanup for both B runs](evidence/assignment-retry.json). The HTML reports also include UI screenshots. No simulator shutdown or iOS CI is part of these runs.
