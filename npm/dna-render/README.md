# @ruinosus/dna-render

Reads a DNA file, checks it against its Kind and draws it — like Mermaid in how it behaves (a block of text becomes a
drawing; a broken one says its line), without using Mermaid. The Kinds come from packs, such as
[@ruinosus/keepforge-kinds](../keepforge-kinds/README.md).

```js
import { use, check, render, toMermaid } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'

use(keepforge)
check(text, { file: 'pescaria.fluxo.dna.yaml' }) // { doc, kind, errors: [{ line, msg }] } — every error at once
render(text)                                     // { ok, kind, html, errors } — in a page it also adds its CSS, once
toMermaid(text)                                  // Mermaid text (Fluxo → stateDiagram-v2, Quest → flowchart), or null
```

- `register(kind, { apiVersion, schema, rules?, draw?, mermaid? })` adds a Kind; `use(pack)` adds a pack's Kinds.
- `run()` turns every `<pre class="dna">` and `<code class="language-dna">` (a ```` ```dna ```` fence) of a page into
  its drawing.
- `css` is the drawings' style, for a page made outside a browser.
- **`dist/dna-render.global.js`**: one script for a page (`window.DNA`, the same API), with the YAML reader and the
  keepforge Kinds inside — no network, no module loader. It is what the VS Code extension's preview loads.
- **`play.html`**: paste and see, offline — edit on the left, the drawing and its errors on the right, the Mermaid
  below, and a link that keeps the text.

The drawings keep their classes for whoever builds on them: a Fluxo phase is a `.dna-node` (`.dna-start`,
`.dna-end`), a Quest step a `.dna-steps li`.

Built by `npm run assets -w dev/dna-notation/tools` (and by `prepack`).
