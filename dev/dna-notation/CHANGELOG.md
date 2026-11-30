# Changelog — dna-notation

## 2.7.0 — 2026-11-30

- First version: the skill (Mesa, Fluxo, Quest of `github.com/ruinosus/keepforge/v1`), its checker and page maker in
  Node (`scripts/build.mjs`: `--check`, `--out`, `--mermaid`), the library `@ruinosus/dna-render` 0.1.0 with its global
  build and paste-and-see page, and the pack `@ruinosus/keepforge-kinds` 0.1.0.
- Ported from the approved prototype (`ruinosus/dna-runtime`, archived, commit d2c0e423) without its Python: every
  error at once (the rules between fields run on a broken spec too), the exact line from the YAML's own positions,
  and a Fluxo arrow between two phases of the same column drawn beside the boxes, never across one; a wide Fluxo fits
  its block.
- The blind test, run again by the Node checker: 25 of 25, as the Python runtime gave.
