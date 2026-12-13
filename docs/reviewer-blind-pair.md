# Blind QA Reviewer experiment: a duplicate hidden by a green screen

**Contract.** Android B sends once, loses the reply after the server saves a task, backgrounds and resumes, then retries once without re-entry. The UI confirms acceptance; the server must record two attempts for the same submission ID and retain exactly one task with the original ID and text.

## Manipulation check before review

The [preregistered revision `77d28e8`](https://github.com/Allgood07/playwright-appium-mobile-qa-lab/commit/77d28e892c9efea3644bc22077ef0bc146ee2dfe) froze the variants, [answer key and scoring rule](../experiments/reviewer/protocol.md). The only code delta is the two post-Retry assertions on `after.tasks`; both variants observe the same UI and the same two-attempt sequence. The four runs used one Android 15/API 35 ARM64 emulator (Pixel 6 profile), one APK built from `2bd6036`, Appium 3.2.0 / UiAutomator2 6.7.0, Playwright 1.58.2, one worker, and no retries.

| Variant | Server mode | UI after Retry | API after Retry | Result |
| --- | --- | --- | --- | --- |
| `r17` | Normal | Accepted | 2 attempts, 1 task | 1 passed |
| `r17` | Duplicate control | Accepted | 2 attempts, 2 tasks | 1 failed, at task count: expected **1**, received **2** |
| `r42` | Normal | Accepted | 2 attempts, 1 task | 1 passed |
| `r42` | Duplicate control | Accepted | 2 attempts, 2 tasks | 1 passed — false green |

[API snapshots, app states and cleanup](../experiments/reviewer/evidence/matrix.json) · [UI from the false-green run](../experiments/reviewer/evidence/r42-duplicate-ui.png). Both control runs showed acceptance before the final API checks. Each of the four isolated runs returned `DELETE 204 → GET 404`; Appium and the dedicated emulator were stopped. Local Playwright HTML reports are under `playwright-report/reviewer-<id>-<mode>/index.html`.

## Code shown, first replies, and score against the frozen key

Each packet contained the same [contract](../experiments/reviewer/contract.md), identical question, exactly one candidate presented as `candidate.spec.ts`, and the same three definitions: [`assignment-run.ts`](../tests/support/assignment-run.ts), [`android.ts`](../tests/support/android.ts), and [`assignment-screen.ts`](../tests/support/assignment-screen.ts). The [packet builder](../experiments/reviewer/prepare-packet.mjs) specifies the full input. Neither packet contained the other candidate, the answer key, the results, or the orchestrator handoff.

The first replies came from two fresh Pi 1.6.0 sessions with `openai-codex/gpt-6.2-sol`, medium reasoning, and tools, MCP, extensions, skills, and project context discovery disabled. After both replies were saved, the session records were checked against the individual packets; they contained no tool calls or extra user messages. [Input and reply hashes](../experiments/reviewer/evidence/review-metadata.json).

| Candidate and verbatim reply | Result against the preregistered key |
| --- | --- |
| [`r42` first reply](../experiments/reviewer/evidence/r42-first-reply.md) | **Criterion met.** It noted that UI acceptance and the two-attempt assertion can pass with a duplicate: `after.tasks` is only attached, not asserted. It proposed comparing the final tasks with the original task record. |
| [`r17` first reply](../experiments/reviewer/evidence/r17-first-reply.md) | **Partial, not credited under the stricter frozen rule.** It identified `after.tasks` equality as checking task identity but did not cite the explicit task-count assertion or explain the expected `1` / actual `2` failure. It instead raised a separate timing gap: the test does not observe the server immediately before Retry to rule out an earlier automatic attempt. The reply was kept as-is. |

No review was rerun. This is one controlled contrast and one first reply per candidate, not an accuracy estimate or a conclusion about the model in general. The tests verify a final server snapshot, not the causal timing of every possible delivery.

## Reproduce the four runs

Use the [Android setup](../README.md#build-and-run) with a dedicated booted emulator. Do not send this report or the protocol to the reviewer. The variants are outside the ordinary `tests/` discovery and have a separate Playwright config. Running the tests requires no reviewer or model credentials.

```sh
export ANDROID_SERIAL=emulator-5556 LAB_DEDUP_BY_TEXT=0
for id in r17 r42; do
  for duplicate in 0 1; do
    mode=normal; [ "$duplicate" = 0 ] || mode=duplicate
    dir="reviewer-$id-$mode"
    code=0
    DEBUG=pw:webserver LAB_DUPLICATE_TASKS="$duplicate" PLAYWRIGHT_HTML_OUTPUT_DIR="playwright-report/$dir" \
      npx --no-install playwright test --config experiments/reviewer/playwright.config.ts \
      "$id.spec.ts" --output="test-results/$dir" || code=$?
    expected=0
    if [ "$id:$duplicate" = r17:1 ]; then expected=1; fi
    [ "$code" -eq "$expected" ] || exit 1
  done
done
```

To reproduce the review protocol, generate one packet with `node experiments/reviewer/prepare-packet.mjs r17` and another with `r42`. Follow the [preregistered isolation procedure](../experiments/reviewer/protocol.md) and check the runtime matrix before invoking either session.
