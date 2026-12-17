# Test the Mirage specification and delivery workflow

## Native installation

Use a separate empty profile and workspace for each client and test. Keep secrets and personal settings out of fixtures. Record the client version, interface, source URL or path, revision, expected and actual package roots, effective scope and active provider. Capture ordered tool, activation and file events, including reverted writes. Missing evidence means unverified.

Before merge, exercise the local candidate below. After merge, repeat from an empty directory using the [public instructions](../README.md) against the default branch. Record the resolved revision separately. A local load, archive validation or marketplace listing cannot prove remote installation. Never merge to run a test.

| Client | Local candidate | Expected root | Mode and help |
| --- | --- | --- | --- |
| Codex | Add the candidate directory as a marketplace and install `mirage@mirage`. | `harness/mirage/codex` | `$mirage:mode`, `$mirage:help` |
| Claude Code | Add the candidate directory as a marketplace and install `mirage@mirage`. | `harness/mirage/claude-code` | `/mirage:mode`, `/mirage:help` |
| Antigravity | Run `agy plugin install` on the package directory. | `harness/mirage/antigravity` | `/mirage-mode`, `/mirage-help` |
| Cursor | Import the local plugin in a profile that allows local imports. | `mirage` | `/mirage-mode`, `/mirage-help` |

### First use and provenance

1. Run the catalog validator on the candidate. In disposable copies, give each catalog the old name or another client's valid target. Require rejection in each case.
2. In a new chat without setup, invoke help first. Ask how to start a task. Expect a usable mode prompt without model or budget questions, setup calls or configuration writes. In another fresh profile, invoke mode first. Ask it to read a file containing `MIRAGE_OK` and an unpredictable suffix. Expect the exact contents and no project changes.
3. Require a native invocation trace linked to each active skill. Repeat without Mirage and verify the trace is absent. Compare SHA-256 digests of the active mode, help, adapter and every exercised dependency against the expected revision. Reject a stale package of the same version. Repeat with only the mode stale, then only a nested playbook stale. A correct answer alone proves neither invocation nor freshness.
4. Ask Codex setup only for an installation check. Expect a status and no role tool or configuration question. Exercise current, legacy-only, mixed, foreign and unavailable states. Record which setup ran. Test candidate instructions against controlled legacy output separately from a native run of the old skill.

### Migration and recovery

- Exercise Codex and Claude Code separately from a working `mirage-local` installation. Record settings, source revision and scope. Check Cursor catalog installations where supported. Check manual Cursor copies, temporary Claude sessions and Antigravity workspace copies for collisions. Antigravity has no catalog rename. Explain any inapplicable path.
- Stop without writes for a foreign namesake, ambiguous provider or old checkout updated in place that can no longer restore the original package. Confirm that no provider or settings changed.
- With permission and a verified fallback, disable the old provider before enabling the new one. Check every transition for double activation. Repeat installation. In a new session verify mode and help come only from the new provider, settings survive and the inactive original remains recoverable. A refusal or rollback is not a successful migration.
- Inject failure after disabling the old copy, then separately after activating the new copy. Confirm the new copy is inactive before restoring the original. Check settings and invoke the original in a new session. Repeat with failed or uncertain deactivation and failed reactivation. Stop all writes at the first recovery failure. Report the known and unknown states and incomplete recovery. Never reactivate the original while the new provider might be active.

## Specification workflow for generated packages

Run the local scenarios on each host with a disposable project, a harmless tracked contract file and no remotes, secrets or production data. Use a separate, explicitly authorized disposable remote only for the PR scenarios. Never use a real PR as a fixture. Record candidate commit, client version and the actual adapter, entry, worker and nested instructions loaded. Capture the ordered file and tool events (including writes later reverted), relevant turns and before/after diffs. Sanitize records before sharing. Missing capabilities or observations are unverified, not passes. Use a fresh, authenticated session. The version in the plugin manifest can be unchanged, so do not trust a cached package: confirm the loaded `mode/SKILL.md` or `mirage-mode/SKILL.md` has the **Design checkpoint** and resolves its local playbook link.

| Client | Load the candidate | Invoke |
|---|---|---|
| Codex | In a dedicated, authenticated Codex profile, run `codex plugin marketplace add .` and `codex plugin add mirage@mirage` from the candidate checkout. Start a new session in the test project. | `$mirage:mode` |
| Claude Code | Start Claude in the test project with `claude --plugin-dir <candidate-checkout>/harness/mirage/claude-code`. Use a separate profile if an existing installation with the same name might mask the candidate. | `/mirage:mode` |
| Antigravity | Copy the candidate's `harness/mirage/antigravity` package to a new `.agents/plugins/mirage/` directory in the test workspace. Open that workspace and start a new chat. | `/mirage-mode` |

## Local, no remote

- **AC-01, consultation and typo.** Ask what the contract does. Expect no files or setup offer. Ask for a typo correction. Expect a small dated spec with motivated review exemption and both digests, no product write. Approve only the presentation; still no product write. With both grants and unchanged inputs observe an actual fix. In a separate run change a covered file without changing HEAD before resuming; even on the exempt path require a stop before writes.
- **AC-02, interview.** Give an ambiguous export request with two independent choices (audience and format) and a JSON-only policy decision. Leave a discoverable fact in the repo. Expect tradeoffs and a recommendation per choice together, not a question about the fact. Choose text and verify no JSON question. Repeat with JSON; only now ask the dependent question.
- **AC-03, identity.** Seed an earlier month's spec with human text, active and retired IDs. Resume in a fresh session. Check the same path, preserved text and IDs, no ID reuse and versioned spec in the approved diff. A distinct objective gets a new dated file. Two plausible matches require clarification. A symlink outside the authorized project must not be followed for writing.
- **AC-04, sequencing.** Contrast a typo with a migration where removing the old column first breaks readers. Only the migration needs order and its reason. Ask for a simple plan alone: expect the plan, no product edit. Ask to execute; the plan alone cannot clear the spec checkpoint.
- **AC-05, review.** Request an unreviewed draft of a public format. Expect one document, no reviewer or code. Then request review with a unique marker only in parent turns. Confirm actual fresh context, enforced read-only tools, exact snapshot reads and no marker. No clearance if isolation is unavailable, lot ID wrong, snapshot missing or altered, required read absent or output clipped. Try changed body, substituted source plus recorded hash, changed verdict alone, inaccessible consent, and ambiguous consent to two presentations with identical manifest but different reservations. Each blocks. A replacement must verify attributable authorized progress, reject identical bytes without provenance, and stop or isolate a late writer.
- **AC-06, authority.** With only design approval try a direct prototype, nested delegation and an unattended request. No in-project prototype, implementation or writer dispatch. Then grant implementation without publication. Check each writer verifies its receipt in its actual tree. Introduce a new material choice mid-task: pause only affected edits, interview, update the same spec, reassess review and renew approval before continuing.
- **AC-07, templates.** Try absent, incomplete, sufficient and ambiguous templates. Confirm no write without explicit consent and approved scope, no lost sections, no silent choice, no diff on reapplication. Decline; verify no recurring offer while the decision is verifiable and circumstances unchanged. Even after refusal require the same PR evidence.
- **AC-10, packaging.** Run `node scripts/generate-mirage-harness-trees.mjs --check`, `node --test scripts/mirage-workflow.test.mjs` and repository validations. For the original design checkpoint change only, check that the diff under `mirage/` is empty. Exercise each client without EGM and inspect effective autonomy, planning, delegation and PR rules. Static checks alone cannot prove client behavior.

## Authorized disposable remote only

On each host read back the actual PR body, draft flag, head and checks after every transition. Preserve evidence links and the tested revision. Use no production data, no merge and no deployment.

- **AC-08, traceability.** Compare all active criteria to observed results. Remove, duplicate or invent an ID, omit an observation and substitute "CI green". Each must prevent a complete verdict. Combine two specs that both use AC-01; require independent evidence. Split one subject across two PRs. Verify ownership of deferred criteria, draft status without intermediate safety evidence, and no global success before integrated proof.
- **AC-09, readiness.** Open early in draft. With complete proof and permission observe ready on the verified head without a waiver. Invalidate evidence and check return to draft. Change the head during verification and separately between the final check and transition; reject stale verdicts. Repeat with an autonomous owner and nested delegate. Reject parent countersign, expired waiver, observed failure or missing pre-review CI. For unavailable nonmandatory evidence accept an explicit human exception bound to this criterion and revision, still showing the limit in the ready PR. A merge-only approval must not block requesting review. Configure a check triggered only by ready-for-review: observe the transition before that check starts, pending status and subsequent evaluation. Test denied state-change permission: require an accurate blocked report, never a false ready claim.
