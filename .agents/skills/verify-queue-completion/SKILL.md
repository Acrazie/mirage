---
name: verify-queue-completion
description: Check Mirage watch-pr queued-stack COMPLETE verdicts when changing snapshot classification, sweeps, frontier polling or merge reporting. Excludes single PR readiness and live GitHub checks.
---

# Verify queued completion

A COMPLETE verdict must list exactly the queued PR numbers in order, and the watcher must have observed MERGED for every one.
A false completion can cause an agent to stop monitoring an unmerged change.

From the repo root with Bun 1.5.0, run `bun scripts/verify-queue-completion.ts`.
The script replays each prefix through the real TypeScript runner and branches at the next PR read. It needs no GitHub credentials.

## Coverage

Last compared at `3cef96e818be771ebd2dbea2be12e0e21bd26f57`. Run
`git diff 3cef96e818be771ebd2dbea2be12e0e21bd26f57 -- mirage/skills/mirage-mode/scripts/watch-pr`.
Review these files in that directory.

- `policy.ts` contains runQueued, readSnapshot, createQueueState, planQueue, applyQueueSnapshot, evaluateQueue and pollUntilTerminal. Follow both COMPLETE returns.
- `fakes.test-helper.ts` supplies fakeReader with passing checks and no review threads. Check its defaults against PrContext and PullRequestFacts in `types.ts`.

For queues #1 through #N (N = 1–3), enumerate up to six OPEN, CLOSED or MERGED reads with consistent mergedAt and permanent merges. Poll every 10 seconds with sweeps every 10 or 30 seconds. Reads take zero virtual time. Timeout is disabled. Baseline counts are 82 completed, 181 other terminal and 67 still polling at the bound. Only completion safety is checked. Exclude eventual progress, blocker correctness, retries, actual GitHub responses, CLI rendering and longer histories.

## Investigate a failure

Read the trace in order. Compare each PR number and response with the snapshots retained by runQueued and the final merged list. For example, if #1 is OPEN and the watcher reports COMPLETE for #1, there is no merge evidence. Check that the fixture still represents a possible response and that the clock and options match the contract. Report a reachable violation with the trace. Keep the assertion intact and leave product fixes for a separate request.

For an intended contract change, update inputs and expectations from the revised contract. In a disposable copy, change readSnapshot to classify OPEN as merged, rerun and require a counterexample. Discard the copy and rerun on clean sources. Advance the sync SHA in both places only after comparing the checker with the new committed code and confirming the results.
