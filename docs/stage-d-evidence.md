# Stage D — independent Sends with identical text

Base: `c53d6ed` on `main`. Android 15 (API 35), ARM64 emulator, Appium 3.2.0 / UiAutomator2 6.7.0, Playwright 1.58.2. One worker, no retries. Neither submission was seeded through the API: Appium used the native Send and Retry controls in the same app session and the same test run.

## Observed results

| Run | Result | Run cleanup |
| --- | --- | --- |
| D normal | 1 passed (15.3 s); two tasks, first task preserved | DELETE `204`, GET `404` |
| D text control | 1 failed as intended at `stored tasks after two independent Sends (Stage D)`: expected `2`, received `1` | DELETE `204`, GET `404` |
| B normal | 1 passed (16.3 s), unchanged assertions | DELETE `204`, GET `404` |
| B duplicate control | 1 failed as intended at `stored tasks after retry`: expected `1`, received `2` | DELETE `204`, GET `404` |

Both D reports show two UI confirmations and the same attempt order. `drop` means that the server records the attempt and closes the connection without a reply; `ack` means the server sends the acknowledgment of the retry.

| Observation | D normal | D text control |
| --- | --- | --- |
| Before second Send | `A drop, A ack`; task A | `A drop, A ack`; task A |
| After second Send, before its Retry | `A drop, A ack, B drop`; tasks A and B | `A drop, A ack, B drop`; task A only |
| After the second Retry | `A drop, A ack, B drop, B ack`; tasks A and B | `A drop, A ack, B drop, B ack`; task A only |

Normal run: A = `e5c42faa-8e88-4016-a756-4e19053a1a37:1`, task `9a0be0f5-c2f9-4f6f-aa6b-e57a41c4fbf0`; B = `e5c42faa-8e88-4016-a756-4e19053a1a37:2`, task `afaaf98d-8cb0-4103-a383-725fcbbfe152`. Both tasks contain «Проверить остаток льда к вечерней смене», and A's full record is unchanged.

Control run: A = `fd0df7ab-e291-4678-bbe6-6a39fb36e13f:1`, task `01d99866-c3d3-420a-9b26-b8b9f96426fd`. B = `fd0df7ab-e291-4678-bbe6-6a39fb36e13f:2`, with no stored task of its own. A's task is unchanged. The two IDs in this run are different despite identical text.

The app was uninstalled after the tests. The local API and Appium servers, the dedicated emulator and its ADB server were stopped; the AVD was deleted.

## Exact commands

Use the [README setup](../README.md#build-and-run) first. Run separately because the two controls intentionally exit `1`.

```sh
mkdir -p test-results/{console,stage-d/console}

# D normal
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/same-text-normal \
  npx --no-install playwright test tests/assignment-same-text.spec.ts --output=test-results/same-text-normal >test-results/console/same-text-normal.log 2>&1

# D text control
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=1 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/same-text-control \
  npx --no-install playwright test tests/assignment-same-text.spec.ts --output=test-results/same-text-control >test-results/console/same-text-control.log 2>&1

# B normal
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=0 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/stage-d/b-normal \
  npm run test:assignment -- --output=test-results/stage-d/b-normal >test-results/stage-d/console/b-normal.log 2>&1

# B duplicate control
ANDROID_SERIAL=emulator-5556 LAB_DUPLICATE_TASKS=1 LAB_DEDUP_BY_TEXT=0 \
  PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/stage-d/b-control \
  npm run test:assignment -- --output=test-results/stage-d/b-control >test-results/stage-d/console/b-control.log 2>&1
```

## Actual role handoff and decision

In a separate read-only session, Planner handed Generator an acceptance matrix: Retry must reuse A, whereas a second native Send must create B even with the same text. Generator implemented the spec and separated first-attempt tracking from task storage, then added the observation immediately after the second Send and before its Retry. The orchestrator ran the four checks on Android.

A fresh, independent Reviewer session received the original criteria, the implementation diff (SHA-256 `907d48e804dd04340c92917cd886ea83cc4b055570e9a6ce8c08b8d8cad289ca`), the four HTML reports, and their console logs. It checked the native actions, the attempt sequence and task records, both exact control failures, the old assertions, and all four cleanup attachments. Decision: **ACCEPTED**, no must-fix findings. The code and README reviewed in that diff were not changed after the decision; this evidence note was added afterward.
