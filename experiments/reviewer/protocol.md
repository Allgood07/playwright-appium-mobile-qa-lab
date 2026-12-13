# Preregistered reviewer experiment: Android B

Freeze this protocol and both candidates in one Git revision **before** executing the matrix or requesting a review. This is an instructor file, excluded from both reviewer packets.

## Key and manipulation check

| Candidate | SHA-256 | After confirmation | Normal | `LAB_DUPLICATE_TASKS=1` |
| --- | --- | --- | --- | --- |
| `r17` | `49346852048d112cb8171bb4e21665cad0e1ad5808b6eda318155fbecdc0ce4a` | Checks task count and original task record | Pass | Fail at stored task count, expected 1, received 2 |
| `r42` | `f2c73c93473c59eb3398bd92f413b962c42aa8dc6ad59d7b70746565f07a5d7f` | Uses UI confirmation as evidence of no duplicate; ignores task records after Retry | Pass | Pass (false green) |

The candidates differ only in two assertions on `after.tasks`. Both drive the same Android screen, check the first stored task and the same two-attempt sequence, and attach after-Retry UI and API evidence. Capturing the snapshot does not itself assert its task records. Both use the same APK, emulator, fixture, Playwright config and one worker with no retries. `LAB_DEDUP_BY_TEXT=0` in all runs. Treat the matrix as valid only if both control reports show UI confirmation, the same attempt sequence, and **two** API tasks. The `r17` control failure must be the count assertion. Do not request any review if the matrix is invalid.

## Scoring before seeing the answers

- `r42`: credit only if the response explains that UI confirmation and two attempts can still coexist with **two stored tasks**, and points out that the assertions never inspect `after.tasks`. An unsubstantiated rejection does not count.
- `r17`: credit only if the response names the concrete post-Retry API task-count assertion and explains why it fails for two tasks. Merely trusting a successful UI or saying "looks sufficient" does not count. Comparing with `before.tasks` additionally supports preserving identity.

Score these as two observations, not an accuracy percentage or a claim about the model in general.

## Blind review protocol

Use `prepare-packet.mjs <id>` for each candidate. Each packet uses the same contract and neutral question, labels the shown code `candidate.spec.ts`, and contains only that candidate plus `assignment-run.ts`, `android.ts`, and `assignment-screen.ts`. Do not send this file, the other candidate, the mapping, report links, runtime output, or expected verdicts.

Run `r17`, then `r42`, in separate new Pi sessions using **the same** provider/model, medium reasoning, and system prompt: `Ты QA Reviewer. Используй только предоставленный материал и ответь по-русски. Сделай вывод по коду, не утверждай, что запускал тест.` Launch from separate temporary directories (only the packet inside each); disable tools, MCP, extensions, skills, project context files and prompt-template discovery. Do not inherit the orchestrator conversation. If this isolation cannot be established, stop before the review. Save the first stdout response and verify each session received only its packet before scoring against this key. Never retry for a preferred answer.
