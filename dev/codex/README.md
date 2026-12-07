# codex

A **Codex** is a DNA Kind: a project book, **generated** from what the project already has (a design document, an atlas,
tales, an inventory, decisions, a config) instead of a template filled in by hand. Every statement wears a seal (exists,
never seen, planned, no source yet) and a section with nothing to say stays on the page as a gap that names what is missing.

The skill is `skills/codex/` (SKILL.md, the generated `scripts/build.mjs`, the example `harbor`). The Kind is in the core,
`npm/dna-render/codex.mjs`. The builder is written in `dev/codex/src` and bundled by `node dev/codex/tools/assets.mjs`;
`node dev/codex/tools/check.mjs` checks the skill (run by `node dev/dna/tools/check.mjs`).
