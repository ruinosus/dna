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
| [`npm/dna-render`](../../npm/dna-render/README.md) | the library: `check`, `render`, `toMermaid`, `register`/`use`, `run` for a page; a global build (`window.DNA`) and the paste-and-see page `play.html` |
| [`npm/keepforge-kinds`](../../npm/keepforge-kinds/README.md) | the game factory's Kinds (`github.com/ruinosus/keepforge/v1`): Mesa, Fluxo, Quest — a pack, outside DNA's core |
| `dev/dna-notation/src` | the sources of the generated files (`npm run assets -w dev/dna-notation/tools`) |
| `dev/dna-notation/teste-cego` | the blind test of the names (30/11/2026), run again by this checker: `node dev/dna-notation/teste-cego/rerun.mjs` |

## The blind test

Four AIs (Claude Code, Claude.ai, ChatGPT, Codex) wrote three files each (a roundtable's minutes, a player's flow, a
quest) from the same skill under two names, DNA and Fita, each in a new chat: 24 of 24 passed the archived Python
runtime the first time, and so did the control without the line that keeps genetics away (`dna-cru`). The skill is
that variant. The Node checker, run again on the 25 answers, gives the same 25 of 25 (`resultados-node.csv`), and
refuses what it must (`npm run check -w dev/dna-notation/tools`).

The Python runtime (`ruinosus/dna-runtime`) stays archived: nothing here depends on it.
