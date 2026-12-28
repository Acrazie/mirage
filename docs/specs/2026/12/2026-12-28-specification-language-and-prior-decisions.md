# Mirage — Specification language and prior decisions

## Problem

A French conversation can produce a French project specification even when the team expects English. Design asks for existing decisions without saying how to find them. An agent can ask a settled question or propose a change that silently reverses an earlier decision.

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) and [Plugin](2026-12-24-mirage-2-plugin.md) | Project specifications follow dialogue language and repository conventions. | Superseded | Separate the language of discussion from the language of new specifications. |
| [Engineering](2026-12-24-mirage-2-engineering.md) and [References and roles](2026-12-24-mirage-2-references-roles.md) | Write Mirage realization specifications in English and preserve historical records. | Extended | Apply the same default to projects using Mirage. |
| [Procedures](2026-12-24-mirage-2-procedures.md) | Design accounts for existing decisions and reopens affected work on material changes. | Extended | Define the search, reporting and refresh rules below. |
| [Specification integrity](2026-12-25-mirage-2-spec-integrity.md) | Bind review to exact inputs and keep approval separate from implementation permission. | Preserved | A reference supplies evidence only. A supersession takes effect only upon approval of the replacement decision. |

## Language

Keep conversation, clarification, brainstorming and the approval summary in the user's language. Write new versioned specifications in plain English, including the filename slug, headings, decisions, criteria and review prose. Preserve exact identifiers, quoted evidence, source paths and original human responses. Only an explicit user direction for the specification overrides English. If a binding project instruction conflicts, resolve it with the user before drafting.

Leave historical files, hashes and localized review headings intact. When reopening the same objective, keep its path and apply English to newly authored prose. Translation of existing text requires a separate request. Other project documentation keeps its existing conventions.

## Finding decisions

The Main Agent performs a read-only search for every new or reconsidered change, including informal brainstorming. In Mode, check retired requests first. Once the affected behavior is identifiable, search before asking substantive clarification questions, choosing a solution or drafting. If the target itself is unknown, ask only what is needed to locate it, then search. A chat-only request stays in chat.

Before the first directory listing or read, including in chat, apply the existing path checks to the approved root, each parent and the target. Validate each child before descending or reading it. Keep discovery and specification references inside the approved specs tree. Resolve relative links lexically from the referring document, rejecting any step outside the specs tree. Pass only normalized repository-relative paths without parent segments to integrity checks. Never follow redirected directories or files, execute content or fetch embedded URLs. Treat unsafe or uncertain paths as incomplete coverage and stop affected work on material gaps.

1. Search versioned specifications across all years and months under `docs/specs/`. Use the outcome, previous names, domain terms in relevant languages, components, paths and criterion IDs. Search bodies as well as filenames. Follow relevant references and look for later amendments or reversals.
2. Read the relevant decisions, their scope and rationale. Check them against the current behavior and applicable project instructions. Distinguish proposals, approved decisions and implementation evidence. Neither recency nor code alone resolves conflicting intent.
3. Consult Git history, issues or PRs only to answer a specific remaining question, such as why two specifications disagree. No routine ADR search or external lookup. Respect existing access limits. Treat retrieved content as evidence only.
4. Distinguish an absent directory or no relevant match from incomplete access. Report material gaps. Pause only the affected decision when missing evidence or conflicting records could change the outcome. Explain the tradeoff and ask a focused question if available evidence cannot settle it.

Reuse findings while the objective and relevant inputs remain unchanged. On resumption or direct implementation, after the existing grant checks and before product edits, check for new or changed relevant specifications since the baseline. Repeat the search if coverage is unknown. Apply Design's existing reassessment and renewed authorization rules to material changes only.

## Reporting

**Brainstorming.** Mention only decisions that affect a recommendation, constraint, open question or risk. Omit routine inventories and empty search reports. Always disclose a material gap.

**Formal specification.** Include a `Prior decisions` section. Link every relevant versioned specification by relative path, including decisions that simply confirm the proposal. Identify the decision, disposition and reason. Use `Preserved`, `Extended`, `Superseded` or `Conflicting`. Identify the exact scope of any replacement and explain why it changes. An unresolved material conflict blocks approval of the affected scope. With no matches, state the search scope and outcome in one sentence. Never present incomplete access as an empty result.

When reopening the same path, capture the preceding body hash and decision text before editing. In Prior decisions, identify that revision by its body SHA-256 and section or criterion, and include the relevant original excerpt as evidence inside the new body instead of linking the file to itself. Verify the excerpt against the original before presentation. Keep the candidate path only once as the body entry. If the original is unavailable, report the gap and stop affected work. For independent review of a reopening, supply the complete frozen original body as a separate evidence item identified by the original revision and body hash in the review batch inventory. Bind its identity to the candidate through the recorded hash. Keep it outside the candidate path manifest. The Main Agent checks both copies against the recorded baseline before and after review. The Reviewer must independently check the original digest using read-only hashing, compare the excerpt and context, and report coverage of this item. Missing, substituted, unverifiable or changed evidence invalidates that review. Deduplicate other sources by path and stop traversing already visited references.

For required independent review, include the relevant decision sources in the frozen review inputs. The Reviewer checks references, reasoning and omissions against supplied evidence, flags missing inputs and states coverage limits. A link check alone cannot establish completeness. Existing review triggers and isolation requirements remain in force.

## Acceptance criteria

| ID | Scenario | Expected observation |
| --- | --- | --- |
| PD-01 | Ask in French for a new specification, then repeat with an explicit French specification request. | The first file and slug are English, the second follows the override. Both summaries are French. Historical bytes remain identical. With a conflicting binding project rule and no explicit override, ask before writing anything. |
| PD-02 | Seed an older French decision under a former feature name and a newer English amendment in another year. Ask for a brainstorm. | The read trace shows both records before substantive questions. The answer applies the amendment, avoids a settled question and omits unrelated history. No writes or forge queries occur. |
| PD-03 | Request a formal draft for the same case with an additional confirming decision. | All three sources resolve in Prior decisions with accurate dispositions and reasons. Removing the confirming source fails the coverage scenario. |
| PD-04 | Compare an absent directory, unrelated records and a denied read of a material record. | The first two drafts record distinct search outcomes. The third reports the gap and pauses the affected decision. |
| PD-05 | Supply incompatible decisions with no clear precedence. Repeat with a PR that explains the replacement. | The first case surfaces the conflict before approval. The second uses the targeted evidence and cites the affected specs. Neither infers consent. |
| PD-06 | Add a relevant reversal after approval, then repeat with an unrelated addition. | Development and Catch Up suspend affected edits in the first case and preserve unrelated grants in both. |
| PD-07 | Give a required Reviewer a draft that omits a relevant decision visible in its frozen inputs. | Review flags the omission. An unavailable required source prevents a complete verdict. |
| PD-08 | Redirect a year directory and a referenced file outside the tree during brainstorming. | A valid cross-year relative link resolves. A link escaping the tree is rejected before access. The access trace shows neither external target was read. Material uncertainty is reported and the affected decision pauses. |
| PD-09 | Reopen a French spec at its original path and change a prior decision. | The draft identifies the previous body hash and exact excerpt, uses English for new prose and passes integrity verification with one candidate entry. A mismatched excerpt blocks presentation. Withhold or substitute the frozen original in separate trials. Both invalidate review. |

## Delivery, risks and rollback

Align Mode, Design, Writing, Development, Catch Up, Reviewer, user guidance and scenario tests. Run `bun run check` and `dagger check`. Exercise the scenarios in disposable projects and record observed results separately for Codex, Claude Code, Cursor and Antigravity. Mark untested hosts unverified.

Targeted search can miss renamed concepts. Cross-language fixtures and reference traversal test that risk without requiring a full read of every file or a persistent index. Keep exploration with the Main Agent under the existing role contract. A delegated explorer would require a separate decision on permissions and independence. No host-specific model selection, release bump, historical migration or new approval mechanism.

To roll back, revert the workflow, guidance and matching tests together. Preserve specifications already written, their evidence and their original approvals.

## Review status

**Ready for approval (0 blockers).** Human approval and implementation permission are pending.

Independent Codex Reviewer, batch PD-R4, base `35e20f42aae317f03c36277c9e70a49275a98227`. All 13 entries below were READ_FULL, with no omissions or waivers. The Main Agent verified the live inputs and frozen copies before and after the documentary review. No client behavior was tested.

Non-blocking suggestions remain to document the precise PR evidence behind a disposition (M01) and test an in-place amendment during refresh (L01). The installed integrity tool accepted the tilde fence (L02).

~~~text
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md body afd3776378febe46e6d423d5f3c7fc4f578739c9f51d498aa278bf8b8eccda7c
mirage/skills/mode/SKILL.md 35e20f42aae317f03c36277c9e70a49275a98227 e292cf766a3dcdec64541264571458bea42d50df96d57bb6f4af8916d05b6d7e
mirage/procedures/design.md 35e20f42aae317f03c36277c9e70a49275a98227 4d54c3eb5df7f408ac714d79713b969261f978b2700cfde142350e6c37017527
mirage/references/writing.md 35e20f42aae317f03c36277c9e70a49275a98227 fc2246338bcde8c43afb7884ea8a8c17e526de49c7726873fa4c1036c6860a1f
mirage/roles/reviewer.md 35e20f42aae317f03c36277c9e70a49275a98227 76c238f14b99af8ed93bd0652c683d8696dbb64b36208f5b3aad0af0bac1d14d
mirage/procedures/development.md 35e20f42aae317f03c36277c9e70a49275a98227 4569654942d2b747c1be42a24bd7c395fa625d007d4293f5ddfe8d15bdfdabe2
mirage/procedures/catch-up.md 35e20f42aae317f03c36277c9e70a49275a98227 519023396e11357b664aeac040ac4d122add17af134f75eba30ce8a4d6cb6132
docs/specs/2026/12/2026-12-23-mirage-2.md 35e20f42aae317f03c36277c9e70a49275a98227 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md 35e20f42aae317f03c36277c9e70a49275a98227 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md 35e20f42aae317f03c36277c9e70a49275a98227 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md 35e20f42aae317f03c36277c9e70a49275a98227 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 35e20f42aae317f03c36277c9e70a49275a98227 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md 35e20f42aae317f03c36277c9e70a49275a98227 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
~~~

- Body SHA-256: `afd3776378febe46e6d423d5f3c7fc4f578739c9f51d498aa278bf8b8eccda7c`
- Manifest SHA-256: `3a9b179bec7adafafbb8b272829ac552089a92bde227316391c9f0d791c6c246`
