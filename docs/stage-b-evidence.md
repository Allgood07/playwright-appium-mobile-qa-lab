# Stage B — local Android evidence

Both runs used one Android 15 (API 35) ARM64 emulator, one worker and no Playwright retries. See the [reproduction commands](../README.md#build-and-run). Only `LAB_DUPLICATE_TASKS` changed the behavior under test.

| Observation | Normal: `1 passed`, exit 0 | Control: `1 failed`, exit 1 |
| --- | --- | --- |
| Submission ID (same for both attempts within each run) | `ba9de53d-a909-4e34-8df2-80f2082910b8:1` | `0e1098fa-d72b-4b93-9c7a-d520fa7218e4:1` |
| Before backgrounding | UI: «Подтверждение не получено», Retry available. API: `response-dropped`, one task. | Same. |
| Appium app state | `4 → 3 → 4` (foreground, running in background, foreground); original draft and Retry still on screen. | Same. |
| After retry | UI: «Поручение принято». API outcomes in order: `response-dropped`, `ack-sent`. | Same. |
| Task IDs before → after retry | `d3d34c02-0647-40fb-9220-1a1eb1929766` → same task only. | `78f18d5c-5d85-48d7-89fc-a6b9fee8ff52` → same task plus `aa2e0aeb-00dc-4f97-8887-fd844caa1957`. |
| Cleanup | `DELETE` → `204`, follow-up `GET` → `404`. | `DELETE` → `204`, follow-up `GET` → `404` after the failing assertion. |

Control output from `tests/assignment-retry.spec.ts`:

```text
Error: stored tasks after retry
Expected: 1
Received: 2
```

Both HTML reports include the native confirmation screenshot and the raw server observations. After each test, Android Package Manager showed the lab APK was absent, and neither Appium nor the API was listening. The original smoke passed on the same APK. After the session, the dedicated AVD and its ADB server were stopped and the AVD was deleted.

## Review handoff: Stage B → Stage C

The implementation handoff gave the project owner [commit `4d4524e`](https://github.com/Allgood07/playwright-appium-mobile-qa-lab/commit/4d4524e8abe92d5c0199ae16f3d3cfd6b5fad680), the two reproduction commands, the exact control assertion, and cleanup evidence. The owner accepted that revision as the base for Stage C and asked for CI, video, and reproducibility without changing the assertions or merging to `main`. That was the review decision authorizing the next stage, not a claim of independent code review.
