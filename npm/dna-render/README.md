# @ruinosus/dna-render

Reads a DNA file, checks it against its Kind and draws it — like Mermaid in how it behaves (a block of text becomes a
drawing; a broken one says its line), without using Mermaid. The Kinds come from packs, such as
[@ruinosus/keepforge-kinds](../keepforge-kinds/README.md).

## In a page, like Mermaid

```html
<pre class="dna" data-present>
apiVersion: github.com/ruinosus/keepforge/v1
kind: Fluxo
…
</pre>
<script src="dna-render.global.js"></script>
```

The global script (`dist/dna-render.global.js`: `window.DNA`, with the YAML reader and the keepforge Kinds inside, no
network) draws every `<pre class="dna">` and `<code class="language-dna">` (a ```` ```dna ```` fence) once the page has
loaded. `window.DNA_AUTORUN = false` (before the script) or `data-autorun="false"` on the script turns that off;
`DNA.run()` draws what comes later. `data-present` on a block adds a **▶ Present** button. `dist/demo.html` is exactly
this: one script tag and one block.

## Present

`DNA.present(el | text | [{ title, text }])` shows a block full screen as slides: the whole drawing, then one Fluxo
phase, Quest step, Album page, Pesca rarity or Gdd system at a time, lit and told below. ← → (space, PageUp/PageDown)
move, **Esc** closes, **F** is full screen, a swipe moves on a phone. It returns `{ show(n), update(blocks), close() }`
— `update` follows an edit. `DNA.slides(blocks)` builds the same slides without a page, and `DNA.paint(el, slide)`
draws one into your own frame (the VS Code extension's panel).

## In code

```js
import { use, check, checkPack, render, toMermaid, exportDoc, exportPack, slides } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'

use(keepforge)
check(text, { file: 'pescaria.fluxo.dna.yaml' }) // { doc, kind, errors: [{ line, msg }] } — every error at once
render(text)                                     // { ok, kind, html, errors } — in a page it also adds its CSS, once
toMermaid(text)                                  // Mermaid text (Fluxo → stateDiagram-v2, Quest → flowchart), or null
checkPack([{ file, text }, …])                   // { files, errors: [{ file, line, msg }], manifest } — files against each other
exportDoc(text, { format: 'luau', shape })       // { data, text } — a file as a game's data
exportPack(files, { file: 'Quest/*', format })   // one export of dna-pack.yaml
```

- `register(kind, { apiVersion, schema, rules?, refs?, ids?, packRules?, draw?, mermaid?, present?, export?, exportAll? })`
  adds a Kind; `use(pack)` adds a pack's Kinds. `refs` and `ids` are what a file says of the others in a pack.
- The core's own Kinds (`github.com/ruinosus/dna/v1`): `Pack` (`dna-pack.yaml`, a pack's manifest), `Kind` (a Kind
  declared in DNA: its fields in a small type language, its rules and export; `declare(text)` registers one, and
  `checkPack` registers a pack's before its other files) and `Tabela` (typed columns and rows). See `define.mjs`.
- `css` is the drawings' style, for a page made outside a browser.
- **`play.html`**: paste and see, offline — edit on the left, the drawing and its errors on the right, the Mermaid
  below, a link that keeps the text, and ▶ Present.

The drawings keep their classes for whoever builds on them: a Fluxo phase is a `.dna-node` (`.dna-start`,
`.dna-end`), a Quest step a `.dna-steps li`; the lit item of a slide gets `.dna-lit` inside `.dna-stepping`.

Built by `npm run assets -w dev/dna-notation/tools` (and by `prepack`).
