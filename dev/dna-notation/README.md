# dna-notation

Write short, checkable files in **DNA**: four top keys (`apiVersion`, `kind`, `metadata`, `spec`), a file name that says
the name and the Kind (`pescaria.fluxo.dna.yaml`), and a checker that refuses with every error at once, each on its
line. A file is drawn like Mermaid — a block of text becomes a drawing — without using Mermaid.

```
node skills/dna-notation/scripts/build.mjs pescaria.fluxo.dna.yaml --check     # every error, each with its line
node skills/dna-notation/scripts/build.mjs pescaria.fluxo.dna.yaml --out pages # an offline page
node skills/dna-notation/scripts/build.mjs pescaria.fluxo.dna.yaml --mermaid   # Mermaid text, for GitHub
npx @ruinosus/dna dna-notation pescaria.fluxo.dna.yaml --out pages
```

## The pieces

| Where | What |
|---|---|
| `skills/dna-notation/` | the skill: SKILL.md, the checker and page maker (`scripts/build.mjs`, nothing to install), one example per Kind |
| [`npm/dna-render`](../../npm/dna-render/README.md) | the library: `check`, `checkPack`, `render`, `toMermaid`, `exportDoc`/`exportPack`, `slides`/`present`, `register`/`use`, `run` for a page; a global build (`window.DNA`, draws at load), `dist/demo.html` and the paste-and-see page `play.html` |
| [`npm/keepforge-kinds`](../../npm/keepforge-kinds/README.md) | the game factory's Kinds (`github.com/ruinosus/keepforge/v1`): Mesa, Fluxo, Quest, Pesca, Album, Gdd, Jogo, Mecanica — a pack, outside DNA's core |
| `dev/dna-notation/src` | the sources of the generated files (`npm run assets -w dev/dna-notation/tools`) |
| `dev/dna-notation/teste-cego` | the blind test of the names (30/11/2026), run again by this checker: `node dev/dna-notation/teste-cego/rerun.mjs` |

## The blind test

Four AIs (Claude Code, Claude.ai, ChatGPT, Codex) wrote three files each (a roundtable's minutes, a player's flow, a
quest) from the same skill under two names, DNA and Fita, each in a new chat: 24 of 24 passed the archived Python
runtime the first time, and so did the control without the line that keeps genetics away (`dna-cru`). The skill is
that variant. The Node checker, run again on the 25 answers, gives the same 25 of 25 (`resultados-node.csv`), and
refuses what it must (`npm run check -w dev/dna-notation/tools`).

The Python runtime (`ruinosus/dna-runtime`) stays archived: nothing here depends on it.

## Packs, export and the game's real module (2.8.0)

```
node skills/dna-notation/scripts/build.mjs dev/dna-notation/fixtures/pack --check           # a pack, its files against each other
node skills/dna-notation/scripts/build.mjs dev/dna-notation/fixtures/misticos --export --out x  # what dna-pack.yaml exports
node dev/dna-notation/tools/compare.mjs x/PescaMisticos.luau <the game's Config/PescaMisticos.luau>  # the same data? (lune)
```

The fixtures are made up. A real game's data stays in its own repository (this one is public); the end-to-end proof
with a real game's two mystical spots ran on the owner's machine: exported from DNA, the same 53 values as its module.

## Proposed for keepforge v1.1 (not made yet)

- **Cena** — a scene of the game: where it happens, who is in it, the camera, what the player does, what it opens.
  Cutscenes, a tutorial's beats, the reveal of a caught fish.
- **Receita** — a recipe outside a Pesca: the station, what goes in, what comes out and how many, the level. Today a
  recipe lives inside a rod or a bait; a Receita Kind would hold a workbench's whole book.
- **Fluxo with conditions**: a phase whose time changes by a condition (the wait ×0.5 near a shoal) or by species
  (the fight: 3 s a sardine, 5.5 s a tuna) — the platform's gap (4).

## Ideas

- **A Fluxo as PowerPoint slides**, through visual-pitch: a phase per slide, drawn in its look, exported as .pptx
  (DNA.slides already cuts the slides; visual-pitch's .chalk would draw them).

## The games' inventory (2.9.0)

Each game is a `Jogo`, and each of its mechanics a `Mecanica` (where it lives, which Kind says it, the coverage, the
gaps), written by the game's own squad (`skills/dna-notation/references/inventario.md`).

```
node skills/dna-notation/scripts/build.mjs dev/dna-notation/fixtures/inventario --check --root ilha-do-farol=dev/dna-notation/fixtures/inventario/repo-ilha-do-farol
npx @ruinosus/dna find pesca dev/dna-notation/fixtures/inventario
npx @ruinosus/dna matrix dev/dna-notation/fixtures/inventario --out pages      # and pages/coverage-matrix.html
```

## Expand without touching DNA (2.11.0)

```
npx @ruinosus/dna import dev/dna-notation/fixtures/import/Receitas.luau --out x   # a Config → its Kind + its data, then back, compared
node skills/dna-notation/scripts/build.mjs dev/dna-notation/fixtures/declarado --check   # Kinds a pack declares (kind: Kind), and a Tabela
```

`npm/dna-render/define.mjs` holds the type language of a declared Kind and the Tabela. The importer and its round trip
are `src/import.mjs` and `src/lune.mjs`. Proved on the owner's machine with 172 private Config modules of five games:
133 identical, none different. The rest hold code, `require` other modules or use the engine, and each is told.
