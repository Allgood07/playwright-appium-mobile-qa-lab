#!/usr/bin/env bash
set -euo pipefail

mkdir -p diagnostics
collect_on_exit() {
  local status=$?
  if (( status != 0 )); then
    # This hook runs before the emulator action shuts down the device.
    timeout 20s adb -s "$ANDROID_SERIAL" logcat -d -t 500 > diagnostics/android-logcat.txt 2>&1 || true
    timeout 20s adb -s "$ANDROID_SERIAL" shell dumpsys activity activities > diagnostics/android-activities.txt 2>&1 || true
    timeout 20s adb -s "$ANDROID_SERIAL" exec-out screencap -p > diagnostics/android-failure.png || true
  fi
}
trap collect_on_exit EXIT

apk=android/app/build/outputs/apk/release/app-release.apk
abi=$(adb -s "$ANDROID_SERIAL" shell getprop ro.product.cpu.abi | tr -d '\r')
api=$(adb -s "$ANDROID_SERIAL" shell getprop ro.build.version.sdk | tr -d '\r')
unzip -Z1 "$apk" > diagnostics/apk-entries.txt
{
  printf 'Android API: %s\nEmulator ABI: %s\n' "$api" "$abi"
  grep '^lib/' diagnostics/apk-entries.txt | cut -d/ -f2 | sort -u | sed 's/^/APK ABI: /'
  npm exec --no -- appium driver list --installed
} 2>&1 | tee diagnostics/runtime.txt

[[ "$api" == 35 && "$abi" == x86_64 ]]
grep -Fx "lib/$abi/libreactnative.so" diagnostics/apk-entries.txt
grep -Fx "lib/$abi/libhermes.so" diagnostics/apk-entries.txt

# Both tests use Appium and Playwright's APIRequestContext, not a browser.
report=diagnostics/playwright-results.json
DEBUG=pw:webserver PLAYWRIGHT_HTML_OPEN=never PLAYWRIGHT_JSON_OUTPUT_FILE="$report" \
  npx --no-install playwright test --workers=1 --retries=0 --reporter=list,html,json --output=test-results/ci-business \
    tests/assignment-retry.spec.ts tests/assignment-same-text.spec.ts 2>&1 | tee diagnostics/playwright.log

# A successful exit alone is insufficient: require both files, two passes, and no skips or extra attempts.
jq -e '
  [.suites[] | recurse(.suites[]?) | .specs[]?] as $specs
  | ($specs | map(.file | split("/") | last) | sort) == ["assignment-retry.spec.ts", "assignment-same-text.spec.ts"]
    and (.stats.expected == 2 and .stats.unexpected == 0 and .stats.flaky == 0 and .stats.skipped == 0)
    and all($specs[]; (.tests | length) == 1 and (.tests[0].results | map(.status)) == ["passed"])
' "$report" >/dev/null
printf 'Verified 2 passed, 0 skipped:\n'
jq -r '.suites[] | recurse(.suites[]?) | .specs[]? | "- \(.file): \(.title)"' "$report"

packages=$(adb -s "$ANDROID_SERIAL" shell pm list packages com.mobileqalab)
[[ -z "$packages" ]]
echo 'The lab APK was uninstalled after the test.'
