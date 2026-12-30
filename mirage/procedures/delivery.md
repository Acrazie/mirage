# Assess and deliver pull requests

## When and inputs

Identify the repositories, bases, heads, exact SHAs, dependencies, scope and human grants. A status question grants no mutation or continuous monitoring.

## Actions

Assess supplied facts directly. Before live inspection or bounded watching use [Watch PR](../scripts/watch-pr.mts). When .mirage/config.toml exists, consult [git] (default_branch, draft_by_default) and [forge] (pr_template, merge_method) via [Mirage Config](../scripts/mirage-config.mts) or a confined read, falling back to repository detection, Draft, .github/pull_request_template.md, and any when absent. For PR prose read [Writing](../references/writing.md) and for formatting read [Pull Request Template](../references/pull-request-template.md). Use the project template and Draft by default. Setting draft_by_default = false never bypasses Ready prerequisites (approved specification, implementation authority, independent local proof, checks due now, and automation hazard check) or explicit human Ready authorization; if any prerequisite or Ready grant is missing, open the PR in Draft and state why. Give each criterion one primary PR, including deferrals. Record approved specification, hashes, expected and observed behavior, tested revision, status and evidence. Check human and automated feedback against current code. Investigate CI failures before retrying.

Before each trigger including labels, branch updates and leaving Draft, check queued merges, running workflows and rules that could arm a merge. Require separate authority to change automation. Confirm risk is gone. Recheck destination and state before and after writes. Read back ambiguous results before retrying. Rewriting published history requires specific permission and a lease on the expected revision.

When forge.provider in .mirage/config.toml is gitlab or none, skip Watch PR and GitHub CLI mutations honestly without invoking unverified glab commands. Honor the configured pr_template (for example a GitLab merge request template), record manual merge request or pipeline verification evidence supplied by the human or CI link, and keep Draft, Ready, and merge strictly human-gated.

For implementation Ready require explicit Ready permission, approved scope, implementation authority, independent local coverage, safe intermediate states and all checks due now. Identify later checks. Merge also requires exact authority, a non-draft PR, green required checks, required reviews, resolved blocking discussions, satisfied dependencies and no conflict. Confirm actual integration at the intended destination. Queued means pending.

## Stop conditions

Block unsafe automation and missing grants. On head, base, dependency or contract drift invalidate affected proof and reassess. Keep or restore Draft when authorized, otherwise report the block. If B depends on blocked A, hold B and evaluate independent C under its own grants. After A merges recheck the base and evidence for B. Require [Verification](verification.md) of the combined result.

## Result

Return per-PR status, evidence, unresolved feedback and next allowed transition to Mode. Technical readiness never grants consent.
