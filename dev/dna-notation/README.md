# dna-notation

Write short, checkable files in **DNA**: four top keys (`apiVersion`, `kind`, `metadata`, `spec`), a file name that says
the name and the Kind (`decisions.decision.dna.yaml`), and a checker that refuses with every error at once, each on its
line. A team declares its own Kinds in a few lines of YAML, or uses a `Table`; a folder of files is a pack, checked
against itself; any JSON comes into DNA and goes back out. A file is drawn like Mermaid — a block of text becomes a
drawing — and presented, a row or a step at a time.

```
node skills/dna-notation/scripts/build.mjs skills/dna-notation/examples --check   # a pack: a declared Kind, its data, a Table
node skills/dna-notation/scripts/build.mjs skills/dna-notation/examples --out pages
node skills/dna-notation/scripts/build.mjs skills/dna-notation/examples --export --out x   # what dna-pack.yaml exports (JSON)
npx @ruinosus/dna import dev/dna-notation/fixtures/import-json/service-desk.json --out x  # any JSON → its Kind + its data, and back
npx @ruinosus/dna migrate-names <folder>   # files written before 2.13.0 (Portuguese names) rewritten in English, in place
```

## The pieces

| Where | What |
|---|---|
| `skills/dna-notation/` | the skill: SKILL.md, the command (`scripts/build.mjs`, nothing to install), the examples |
| [`npm/dna-render`](../../npm/dna-render/README.md) | DNA's core, naming no engine: `check`, `checkPack`, `render`, `present`/`slides`, `run`; `Pack`, `Kind` (declared in DNA) and `Table` (`define.mjs`); `infer`/`toDna`/`diff` (`infer.mjs`); targets (`registerTarget`, its own `json`); a global build and the paste-and-see page |
| `dev/dna-notation/src` | the sources of the generated files (`npm run assets -w dev/dna-notation/tools`) |

## Games: in the keepforge plugin

The factory's game Kinds, the Roblox target (Luau, and the importer that reads a game's Config) and the games'
inventory live in **ruinosus/keepforge** (`packages/dna-games`, the skill `keepforge:dna-games`, `npx
@ruinosus/keepforge-dna`). Until DNA 3.0.0 the game Kinds still check here and `find`/`matrix` still run, each with
a word that they moved (`npm/keepforge-kinds`, `src/inventory.mjs`, `fixtures/pack`, `fixtures/inventory`: to be
removed then).

## Ideas

- **A flow as PowerPoint slides**, through visual-pitch: a step per slide, exported as .pptx (DNA.slides already cuts
  the slides).
