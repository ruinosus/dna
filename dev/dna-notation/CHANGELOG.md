# Changelog — dna-notation

## 2.23.0 — 2026-12-07

- Core Kind `Codex` (`npm/dna-render/codex.mjs`; the example is the `codex` skill's `examples/harbor`), with its cases in `tools/check.mjs`.

## 2.22.0 — 2026-12-07

- Core Kind `Tale` (`npm/dna-render/tale.mjs`; the example is the `tale` skill's `examples/beach`).

## 2.21.0 — 2026-12-05

- `--with <folder>` (repeatable) in `build.mjs`; fixture `fixtures/with` (an item blocked by `fixtures/work`'s, and a refused file in the other folder).

## 2.20.0 — 2026-12-05

- Core Kind `WorkItem` (`npm/dna-render/workitem.mjs`, fixture `fixtures/work`: a ticket, the story it blocks, a duplicate).

## 2.19.0 — 2026-12-05

- Core Kind `Method` (`npm/dna-render/method.mjs`, fixture `fixtures/method`); `secrets()` in `check`; `schemaOf()` and
  `--schema`; the package's `files` is `*.mjs` (it missed `migrate.mjs`), with a check.

## 2.18.0 — 2026-12-03

- `ref .list` (same file), the ambiguous ref and the ref to another Kind's name in `checkPack`; `unit` on number and
  integer; the enum's `values: {value: meaning}`; a list's `max` (maxItems). Fixture `fixtures/refs` (made up: a Rig
  and its Clips).

## 2.17.1 — 2026-11-30

- `npm/dna-render/README.md`: the Table's 2.14–2.17 features. No behaviour changes.

## 2.17.0 — 2026-11-30

- `export.header`, `export.order`, `export.name` in a Table's and a declared Kind's export, passed in `notes`.

## 2.16.0 — 2026-11-30

- Table export `keys`/`value` (a map of scalars, a nested map); `notes` (comments, types) from a Table or a declared Kind's
  export to the target's `serialize(data, { from, version, notes })`.

## 2.15.0 — 2026-11-30

- Table: a row with `proposed: true` is not looked for in the code (`mentions`); fixture `fixtures/code` has one.

## 2.14.1 — 2026-11-30

- `npm/keepforge-kinds` back to 2.13.0's game Kinds and frozen (0.7.1): no Map, Event, Save or the roundtable answer here;
  no comment names a game's Config.

## 2.14.0 — 2026-11-30

- `mentions` and `checkPack({ read })` (core); a Table's `code` and `inCode` columns; `--root` reads the code; a file
  name with a hyphen between a Kind's words (`kebab`). Fixtures `fixtures/code` (made up: a shop's flags and its
  rollout plan, a Table pointing at a Table).

## 2.13.0 — 2026-11-30

- English: the core's declaration language, types, Table (was Tabela) and neutral types; the examples (Decision,
  risks), the fixtures (`declared`, `import-json`, `inventory`, `pack`), the demo and the paste-and-see page.
  `fixtures/old-names` keeps a pack in the old names, for the migration's checks.
- `--migrate` (`dna migrate-names`, `src/migrate-files.mjs`; core `npm/dna-render/migrate.mjs`): the old names
  rewritten in place, only the renamed words changed, file names too, idempotent; the checker refuses an old name with
  that hint. The deprecated game copy (`npm/keepforge-kinds` 0.7.0) carries keepforge's English Kinds and their
  migration.

## 2.12.0 — 2026-11-30

- Neutral: the core names no engine (targets, its own json; neutral types for an engine's values); the importer
  takes any JSON (core infer.mjs); the examples, the demo and the paste-and-see page are a team's (a declared Kind, a
  Tabela), and a Tabela presents a row at a time. The games — their Kinds, the target roblox and its importer, the
  inventory, the blind test of the names — moved to ruinosus/keepforge (packages/dna-games, skill keepforge:dna-jogos);
  until 3.0.0 their files still check here and find/matrix still run, with a word that they moved.

## 2.11.0 — 2026-11-30

- `--import` (`dna import`): a game's Config.luau → the Kind it declares + its data, then the round trip
  (`src/import.mjs`, `src/lune.mjs`). Lune's encoder keeps Roblox's types and numeric keys, and says where there is code.
- `kind: Kind` and `Tabela` (`npm/dna-render/define.mjs`); a folder's declarations are read first.
- Fixtures, all made up: `fixtures/import` (7 modules) and `fixtures/declarado` (Item and Receita declared, a Tabela).

## 2.10.0 — 2026-11-30

- New Mecanica fields from the squads' first inventories: `fonte`, `somenteLeitura`, `status`, `hardcoded`, `volume`,
  `gerado`, `naoCobrir` and `extensoes`, with their rules. The matrix counts the marks apart, and find finds them.
  The squad's guide explains each one. The fixtures are made up.

## 2.9.0 — 2026-11-30

- The games' inventory: the Jogo and Mecanica Kinds, checked against the pack and (with `--root`) the game's repository;
  `--find` and `--matrix` (and `npx @ruinosus/dna find|matrix`), the offline `coverage-matrix.html`; the squad's guide
  `references/inventario.md`. The fixtures (`fixtures/inventario`) are made up.

## 2.8.0 — 2026-11-30

- From the gaps the game platform found writing a real game in DNA: Quest with `event`, `filter`, `shells`,
  `teaches` and the game's goals; packs checked across files; Pesca, Album and Gdd; `dna-pack.yaml`; export to
  Luau/JSON with shapes and `game:` fields; `tools/compare.mjs` (lune) against the game's module; the quotes hint.
- `@ruinosus/dna-render` 0.2.0: `checkPack`, `exportDoc`, `exportPack`, `slides`, `paint`, `present`; the global
  script draws at load (opt out with `DNA_AUTORUN = false` or `data-autorun="false"`); `dist/demo.html`.
- The fixtures are made up: a real game's data stays in its own (private) repository. The end-to-end proof with the
  real mystical spots ran on the owner's machine: 53 values, none differs.

## 2.7.0 — 2026-11-30

- First version: the skill (Mesa, Fluxo, Quest of `github.com/ruinosus/keepforge/v1`), its checker and page maker in
  Node (`scripts/build.mjs`: `--check`, `--out`, `--mermaid`), the library `@ruinosus/dna-render` 0.1.0 with its global
  build and paste-and-see page, and the pack `@ruinosus/keepforge-kinds` 0.1.0.
- Ported from the approved prototype (`ruinosus/dna-runtime`, archived, commit d2c0e423) without its Python: every
  error at once (the rules between fields run on a broken spec too), the exact line from the YAML's own positions,
  and a Fluxo arrow between two phases of the same column drawn beside the boxes, never across one; a wide Fluxo fits
  its block.
- The blind test, run again by the Node checker: 25 of 25, as the Python runtime gave.
