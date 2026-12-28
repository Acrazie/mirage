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

## Boundaries

- Authoring a specification or documentation draft never grants permission to edit product files.
- Preserve historical versioned specifications untouched unless a change is explicitly authorized.
