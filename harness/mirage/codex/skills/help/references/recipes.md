# Prompts worth copying

Swap in the real paths, skills, and done checks. Informal wording works.

## Understand

- `$mirage:mode read <thread>. restate the underlying issue in your own words, in plain english.`
- `$mirage:in-your-own-words <long or messy ask>`
- `$mirage:sharpen <the prompt you're about to send>`
- `$mirage:reframe <what you're building, in your own words>`
- `$mirage:mode investigate why <symptom>. give me what we know, what data you used, and your best hypotheses. don't change any code yet.`
- `use $mirage:how to understand <subsystem>. then use $mirage:why to find out why it broke recently.`
- `$mirage:recall my work on <topic> from last week, then read <issue>.`
- `$mirage:teach me why you implemented it this way and not <other way>. what did you trade off?`
- `$mirage:mode take over this branch. read the decision log, find what's done, and continue. don't redo finished work.`

## Build

- Bug: `$mirage:mode <symptom>. repro first, then fix and verify.`
- Bug in an app: `$mirage:mode repro this with /verify-<app>. if it repros on main, fix it and show me a video as proof.`
- Bug with a cheap test: `$mirage:mode repro <bug> first. if there's a cheap test path, $mirage:tdd it. then fix and rerun.`
- Feature: `$mirage:mode add <behavior>. <current output> stays byte-identical. verify both.`
- Refactor: `$mirage:mode move <code> into one module, zero behavior change. record the current output first and prove it's unchanged after.`
- Perf: `$mirage:mode <operation> takes <time> on <fixture>. trace it, fix the measured cause, show me before and after.`

## Design and plan

- `$mirage:mode prototype a few options for <feature>. take screenshots or videos for me to compare.`
- `$mirage:mode we need <feature>. $mirage:architect it first, and answer open questions with prototypes. let me review before proceeding.`
- `$mirage:mode write a tutorial for how i would use <new package> first. then $mirage:teach me why it beats the current one.`
- `ask $mirage:arena for a second opinion on this thread and our approach.`
- `$mirage:mode turn this design into a plan. small verifiable PRs, each with its own verification steps.`
- `$mirage:mode plan the migration of <library> to <target>. small verifiable PRs. the result must match the original exactly, bugs included.`

## Review and ship

- `$mirage:interrogate the whole branch, but skeptically. don't change anything yet. no nitpicks unless it's a real bug or regression.` Read the Dropped list too.
- `$mirage:no-prose <dir or repo>` audits agent-facing markdown, encodes enforceable rules in code and lints, and prunes the rest by blinded ablation.
- `$mirage:create-formal-verification-skill prove <property> holds in <module>, even when <steps> interleave or retry.` After merges or refactors in that code: `$mirage:maintain-formal-verification-skill`.
- `$mirage:swarm check every package under <dir> against its check script. one worker per package. one report.`
- `$mirage:mode open the pr. small ordered commits, evidence in the description.`
- `$mirage:mode babysit this pr. get it green.` For status only: `$mirage:mode check on pr <number>. anything outstanding?`
- `$mirage:mode land the stack.`

## Away and back

- `$mirage:mode im going to bed. <goal> in a fresh worktree off <base>. done means <checks>. keep a decision log. don't ask me before committing. /loop until done. if you're truly stuck after a few hours, stop and write up why.`
- `$mirage:show-me-your-work catch me up on what you did last night.` Read its Attention section first.
- `$mirage:ketchup` catches you up on this chat since your last message and lists every call that waits on you.
- `$mirage:mode full autopilot on this queue. each item is independent.`
- `$mirage:mode autopilot these changes, but don't merge. i'll land them.`
- `$mirage:reflect capture what we learned so the next run doesn't repeat it.` Approve only edits that change a future decision.
- `$mirage:bro` restates the last reply in plain words.
