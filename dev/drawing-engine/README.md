# The drawing engine

The source of what `visual-explainer` draws with (MIT, like the rest of the repository). The player imports it as
`@engine/*`; `dev/visual-explainer/tools/assets.mjs` bundles it into the skill (`assets/player.html`,
`scripts/contract.mjs`, `scripts/mermaid.mjs`, the npm package's files).

| Module (`drawing/`) | What it is |
|---|---|
| `recipe.ts` | the recipe: its shape, `validateScene`, chapters, default values |
| `text.ts` | the chalk text format (`parseChalk`, `printChalk`) |
| `expr.ts` | the small expression language (`interpolate`, `formatNumber`) |
| `props.ts`, `pieces.ts` | the closed library of drawn things and the arithmetic of the pieces |
| `renderer.ts` | the hand-drawn SVG renderer (Rough.js) and the animation |
| `review.ts`, `purpose.ts` | the reviewer (overlaps, text on a drawing) and the back-of-napkin warnings |
| `record.ts` | the SVG, PNG, GIF and WebM exports |
| `mermaid*.ts` | Mermaid to a recipe |
| `scenes/` | the three examples the skill publishes |

`VERSION` holds the versions written to `assets/VERSION`. `dev/drawing-engine-guide/` holds the recipe guide, the molds
and the hooks that become `references/`. The engine has no React and no server code; a browser (or linkedom, for Mermaid in
Node) is all it needs.

The dependencies are pinned exactly, including Mermaid's own (`d3-*`, `uuid`, `cytoscape`, …): the generated
`scripts/mermaid.mjs` is a 4.6 MB bundle and changes byte by byte with any of them.
