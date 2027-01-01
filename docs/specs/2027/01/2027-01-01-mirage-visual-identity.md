# Mirage visual identity

Apply the approved reflected M and warm palette across the plugin and its documentation. The owner selected the design and authorized the rollout in conversation. This record describes that decision.

## Prior decisions

The [original mark](../../2026/12/2026-12-17-logo-plugins.md) and the black and white artwork in the [package logo decision](../../2026/12/2026-12-27-mirage-2-package-logo.md) are superseded. Preserve the single local PNG, transparent corners, manifest paths and digest validation. Keep the existing installation and update links.

## Acceptance criteria

- AC-01. Use the approved 128 × 128 icon and matching SVG. Check the packaged bytes and all four manifest references without changing versions, commands or permissions.
- AC-02. Use the approved banner in the root README and the local mark in the documentation and package indexes. Keep the package self-contained and check documentation links.
- AC-03. Apply the reflected M, vermilion, amber, ink and warm paper to the nine architecture diagrams and the first-task flow. Preserve text, reading order, connections and accessible labels. Check rendered diagrams for clipping.

## Dark documentation revision (proposed)

The owner found the repeated rectangles, arrows and colors distracting. Limit this revision to the nine existing SVGs in docs/diagrams/v2, docs/first-task.svg and a new docs/mirage.png. Restore the original diagrams and remove only the new export to roll back.

### Prior decisions for this revision

The previous body (SHA-256 f222d5803f858aea2c48db60a958d372892cb4d46d0a58442eff12af388e7aee) specified the following under Acceptance criteria.

> - AC-03. Apply the reflected M, vermilion, amber, ink and warm paper to the nine architecture diagrams and the first-task flow. Preserve text, reading order, connections and accessible labels. Check rendered diagrams for clipping.

On approval, AC-04 and AC-05 supersede AC-03. Preserve meaning and accessibility while allowing shorter labels and the removal of misleading connections. Preserve AC-01 and AC-02. AC-06 extends the available formats without changing the installed icon.

- Preserve the [first-task decision](../../2026/12/2026-12-18-diagramme-premiere-tache.md) to show where human consent is required.
- Preserve the [active diagram inventory](../../2026/12/2026-12-28-simplify-documentation.md) to keep existing embeds working, the [five skills](../../2026/12/2026-12-28-shape-skill.md) and [native TypeScript tool names](../../2026/12/2026-12-29-native-typescript-and-ci-unification.md) for accuracy.

### Acceptance criteria for this revision

- AC-04. Use a neutral near-black background, light text, gray lines and at most one vermilion focal point per diagram. Use open layouts without repeated outlined cards or triangular arrowheads. Inspect all ten rendered SVGs at 880 and 390 CSS pixels for legibility, contrast and clipping. Each must have an accessible title and description and remain understandable without color.
- AC-05. Group clients by command prefix, split the first task into read-only and edit paths, map overview components by function, group entry points by purpose and branch routing by intent. Show design milestones, separate human approval from implementation permission, show the two-failure stop in build, distinguish verification outcomes and separate automated delivery from human decisions. Preserve documented commands, conditions and outcomes. Reject any implied sequence among peer clients or any edit before both grants.
- AC-06. Render docs/mirage.svg at 2048 × 2048 as a transparent-corner PNG. Compare colors and silhouette against the source. A scaled copy of the packaged 128 px bitmap fails.

## Review status

Exempted. This reversible documentation-only revision changes no software structure, public contract, data, security boundary, permissions or shared ownership. No independent review was requested and no unresolved risk triggers review. Approval and implementation permission are pending.

- Body SHA-256: `85f9084127fa70d739fa3e3fdf2ef27e6d0782ff4669bab5c33570e56c54d3f9`
- Manifest SHA-256: `81a041d43be477dc1f1e99968c9a9f85f7970ff276e9b2d3449efe361f09c2c1`

```text
docs/specs/2027/01/2027-01-01-mirage-visual-identity.md body 85f9084127fa70d739fa3e3fdf2ef27e6d0782ff4669bab5c33570e56c54d3f9
docs/specs/2026/12/2026-12-17-logo-plugins.md 770485f5288af2807c1f95f99e0b86a729a602e1 af90c02abf313ea3b79c475cdaf4a10d2edc5af2d4cede46cd32dd34380c0089
docs/specs/2026/12/2026-12-27-mirage-2-package-logo.md 770485f5288af2807c1f95f99e0b86a729a602e1 db7c072d8686adb77bcacd531ad867d51416def06aee0cd54a1f4bf76ac0ebbe
docs/specs/2026/12/2026-12-18-diagramme-premiere-tache.md 770485f5288af2807c1f95f99e0b86a729a602e1 9c4b85d1a5018fe4c2218d9a53fab32d07c494d7b0d3b12db4d8094fd7d1395a
docs/specs/2026/12/2026-12-28-simplify-documentation.md 770485f5288af2807c1f95f99e0b86a729a602e1 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-28-shape-skill.md 770485f5288af2807c1f95f99e0b86a729a602e1 1ea394f9edba41f013ce89a2506f18bc90e17dfe108b3df137fd0299586ae689
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md 770485f5288af2807c1f95f99e0b86a729a602e1 2c5c51972edc7b5125e28ee1fe2f98643d48af4d364e976288c83c3420dd83ec
```
