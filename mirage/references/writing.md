# Technical writing

## When to use

Load this reference during [Design](../procedures/design.md) before drafting a formal versioned specification, or during [Delivery](../procedures/delivery.md) when writing documentation, commit messages, or pull request descriptions. Do not load this reference for informal chat replies.

## Rules

- Write concise, plain, direct prose. Lead with what changes and what can be verified.
- Remove filler, hedging, and generic promotional language. Prefer short declarative sentences and compact tables over walls of text.
- Distinguish observed facts, reported tool outputs, and hypotheses or unverified assumptions explicitly.
- Use plain English for plugin files and new specification slugs, headings, decisions, criteria and review prose. Honor an explicit user override for that specification. Resolve conflicting binding instructions before writing. Keep dialogue and approval summaries in the user's language. Follow project conventions for other documentation.
- Preserve identifiers, paths, quotations and original human responses verbatim. When reopening an objective, keep its path, historical wording and localized review heading. Apply the language rule to new prose. Translate existing text only on explicit request.
- Use strictly package-relative links inside plugin files and verify that every target file and heading anchor exists.

## Specification content

Include a **Prior decisions** section in every formal specification. Link every relevant specification by relative path, including those confirming the proposal. Give the decision, reason and disposition (Preserved, Extended, Superseded or Conflicting). State exactly what a replacement changes and why. It takes effect only on approval. Identify any decisive supplementary evidence by record, revision and relevant passage. With no matches, give the search scope and outcome in one sentence. Never report incomplete access as no matches.

For a decision from the same file, cite its previous body SHA-256 and section or criterion with the exact original excerpt in the new body. Avoid a self-link. Follow [Review inputs](../procedures/design.md#review-inputs) for the frozen original.

## Micro-specification profile

Use this compact 15–25 line profile only when none of the seven mandatory review triggers in [Reviewer](../roles/reviewer.md) applies: small, bounded, easily reversible local change; no structural, public-contract, security, data, permission, or shared-ownership risk; no explicit review request; and no uncertain risk. If any trigger applies or risk is unclear, write a full specification and run independent review.

Include five compact sections compatible with [Spec Integrity](../scripts/spec-integrity.mts):

- Single heading line (`# Title`).
- `## Problem and scope`: 2–4 plain sentences stating the problem, exact target files, and non-goals.
- `## Prior decisions`: one-sentence search scope and outcome for zero matches, or a compact table with dispositions.
- `## Acceptance criteria`: 1–3 verifiable criteria, each with a distinguishing counterexample.
- `## Review status`: state `Exempted` with the concrete reason none of the seven triggers applies, followed by the exact lines expected by `parseReviewSection`: `- Body SHA-256: <64-hex>` (wrap the 64-hex digest in backticks), `- Manifest SHA-256: <64-hex>` (wrap the 64-hex digest in backticks), and one fenced block whose info string is `text` (three backticks or three tildes followed by `text`) containing the raw `manifest` text emitted by `spec-integrity.mts hash`.

## Boundaries

- Authoring a specification or documentation draft never grants permission to edit product files.
- Preserve historical versioned specifications untouched unless a change is explicitly authorized.
