# Make Mirage plugin updates easy to find

## Problem and scope

The root README links to installation instructions, and the installation guide places its shared update section after all four client sections. Give returning users a direct update path through [the root README](../../../../README.md), [the documentation index](../../../README.md), and [the installation guide](../../../01-install.md). Keep the existing documentation page count and client update procedures.

## Prior decisions

| Decision | Disposition |
| --- | --- |
| [Simplify and Update Documentation](2026-12-28-simplify-documentation.md) keeps direct, version-neutral install and update steps for all four clients in one guide. | Preserved. |
| [Client Plugin Update Workflow and Helper](2026-12-29-client-plugin-update.md) defines the client procedures, their verification limits, and the bulk CLI helper. | Extended. Make those procedures reachable through a dedicated heading and direct links from the two main entry points. |

## Acceptance criteria

- **UPD-DOC-01**. Place a standalone **Update Mirage** link above the environment table in the root README and a dedicated **Update Mirage** link in the opening goal table of the documentation index. Both links land on `#update-mirage` in the installation guide. A link that lands at the top of the guide fails this criterion.
- **UPD-DOC-02**. Put **Update Mirage** after the guide introduction and before the installation instructions. Give Codex, Claude Code, Cursor, and Antigravity their own update subsections with the existing steps, including the Cursor verification limit and fresh-session checks. Include the bulk CLI helper there with its supported clients and local-checkout prerequisite. A section that sends readers back to installation instructions to find the client update steps fails this criterion.
- **UPD-DOC-03**. Preserve existing client installation anchors and the documented commands and options. Run `bun run check:docs` and verify both entry points and all four client paths in rendered Markdown. A broken existing client link or a changed command fails this criterion.

## Review status

Exempted. The change is confined to three documentation files and is easy to reverse. It carries no structural, public contract, security, data, permission, or shared ownership risk or uncertain risk. No independent review was requested.

- Body SHA-256: `5e06d9e084d683b5ad95cbfe42d7f64be4140be42a32b9a205fea1409cb8ad15`
- Manifest SHA-256: `188a70c876627d31edde7b87e83d75176ae8701c3a52922bb775b7a78acec6dd`

```text
docs/specs/2026/12/2026-12-31-plugin-update-documentation.md body 5e06d9e084d683b5ad95cbfe42d7f64be4140be42a32b9a205fea1409cb8ad15
README.md 79ffbf3c942556dde26aadbd468079d94b1b92b8 aaa627135e5e48daa0388c95ba83c83ca6f43223e515151481aa66845a734690
docs/README.md 79ffbf3c942556dde26aadbd468079d94b1b92b8 2a7434f5c5271a0d1cd16129a39d63138dc57a6d153547c644329b5e370e98b9
docs/01-install.md 79ffbf3c942556dde26aadbd468079d94b1b92b8 ad3677d487d7ab10ffb4161b6af340c9815b8173ada9a89a85abbedcc5856c9f
docs/specs/2026/12/2026-12-28-simplify-documentation.md 79ffbf3c942556dde26aadbd468079d94b1b92b8 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-29-client-plugin-update.md 79ffbf3c942556dde26aadbd468079d94b1b92b8 050eb7640c1cd04add969b164ee2210bcf6c616a9c70891f0dae26a1cf0a1a24
```
