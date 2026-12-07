# @ruinosus/dna-render

DNA's core: reads a DNA file, checks it against its Kind and draws it — like Mermaid in how it behaves (a block of text
becomes a drawing; a broken one says its line), without using Mermaid. It names no engine: Kinds come from packs or
are declared in DNA, and an engine's file format is a *target* in that engine's own package.

## In a page, like Mermaid

```html
<pre class="dna" data-present>
apiVersion: github.com/ruinosus/dna/v1
kind: Table
…
</pre>
<script src="dna-render.global.js"></script>
```

The global script (`dist/dna-render.global.js`: `window.DNA`, with the YAML reader inside, no network) draws every
`<pre class="dna">` and `<code class="language-dna">` (a ```` ```dna ```` fence) once the page has loaded.
`window.DNA_AUTORUN = false` (before the script) or `data-autorun="false"` on the script turns that off; `DNA.run()`
draws what comes later. `data-present` on a block adds a **▶ Present** button. `dist/demo.html` is exactly this. A pack
of Kinds adds itself after it (for the factory's games: keepforge's `keepforge-dna.global.js`).

## Present

`DNA.present(el | text | [{ title, text }])` shows a block full screen as slides: the whole drawing, then one item at
a time — a Table's row, or what a pack's Kind tells (`present: { items, selector, say }`) — lit and told below. ← →
(space, PageUp/PageDown) move, **Esc** closes, **F** is full screen, a swipe moves on a phone. It returns
`{ show(n), update(blocks), close() }`. `DNA.slides(blocks)` builds the same slides without a page, and
`DNA.paint(el, slide)` draws one into your own frame.

## In code

```js
import { check, checkPack, declare, render, exportDoc, exportPack, toDna, diff, registerTarget, use } from '@ruinosus/dna-render'

check(text, { file: 'risks.table.dna.yaml' })      // { doc, kind, errors: [{ line, msg }] } — every error at once
render(text)                                       // { ok, kind, html, errors } — in a page it also adds its CSS, once
checkPack([{ file, text }, …], { exists, read })   // { files, errors: [{ file, line, msg }], manifest } — files against each other (and the code)
declare(kindText)                                  // registers the Kind a `kind: Kind` file declares
exportDoc(text, { target: 'json' })                // { data, text } — a file as data, for a target
toDna(value, { name, kindName, api, source })      // { kind, data } — any data into DNA: its Kind inferred, and its data
diff(a, b)                                         // { same, diffs } — two data, field by field
```

- **The core's Kinds** (`github.com/ruinosus/dna/v1`): `Pack` (`dna-pack.yaml`, a pack's manifest), `Kind` (a Kind
  declared in DNA: typed fields, references, rules, export; see `define.mjs`) and `Table` (typed columns and rows).
- **A Table, further** (2.14–2.17):
  - a column `ref Table/<name>` points at another Table's rows; `ref <Kind>.<list>` at a Kind's list or map;
  - `code: {root, files}` and a column `{type: id, inCode: true}`: each value is looked for in the code, when
    `checkPack` is given `read(root, file)` (a row marked `proposed: true` is not, the code has it not yet);
  - `export: {as: map, keys: [lang, key], value: text}` files the rows back into a nested map (or `keys: [key],
    value: value` for a map of scalars); two rows under the same keys are refused;
  - `export.comments`, `export.types` (`{a.b: text}`, paths of the exported data), `export.header`, `export.order:
    source | alpha` and `export.name` reach the target as `notes`, for it to write what it can.
- **References, units, meanings** (2.18): `ref .<list>` is an id of a keyed list of the same file (checked file by
  file); `ref <Kind>.<list>` naming no file refuses an id two files hold (`"torso" is in 2 Rig files (r15, r6): write
  ref Rig/<name>.joints`); a name that is a file of another Kind says so (`(there is a Clip named "cast")`). Only a
  keyed list (or a map) at a Kind's top gives its ids to refs. `{type: number, unit: deg}`: the page shows `90 deg`
  and an error says the unit; nothing is converted. `{type: enum, values: {light: …, heavy: carries the weight}}`:
  the error and the page say what each value means (`enum a|b` still holds). A list's `max` is its most items.
- **`Method`** (2.19.0): how to make something with a tool — the tool, the steps, the cost and its cap, the key by its
  NAME, the license and who confirmed it, the pitfalls, who tested it (`method.mjs`).
- **`WorkItem`** (2.20.0): a piece of work with a state — a ticket, a story, a task, a bug — with its acceptance criteria,
  its links across the pack (a `blocks` loop refused) and its status history (each move checked) (`workitem.mjs`).
- **`Tale`** (2.22.0): a tale told in scenes: a cast, and scenes with a background, layers, characters, lines and music, which
  the `tale` skill turns into a page and a video (`tale.mjs`). **Not a user story** (Jira, Azure DevOps).
- **`Codex`** (2.23.0): a project book, generated: where a project keeps what it knows (a design document, an atlas, tales,
  an inventory, decisions, a config) and what those cannot say. Every statement has a seal (`exists` needs a proof), a
  capture says its date and version, and a source named `Kind/name` is checked in the pack; the `codex` skill makes the
  page (`codex.mjs`). Names no engine and no game.
- **No secret in any file**: `check` refuses, in every Kind, a value shaped like a key or a token (`secrets(spec)`).
- **`schemaOf(kind)`**: a Kind's JSON Schema, of the whole file, for a validator or an AI outside DNA.
- A Kind of several words names its files with a hyphen between them (`RiskReview` → `q4.risk-review.dna.yaml`).
- **Targets**: `registerTarget({ name, extension, serialize(data, { from, version, notes }) })`; `notes` = `{ comments, types, header, order,
  name }` from an export, for a target that can write them. The core has `json`; an
  engine's target lives in its own package (Roblox's: `@ruinosus/keepforge-roblox`). Godot and Unreal fit the same.
- **Neutral types** for what an engine has: `color vector2 vector3 measure measure2 range rect pose option namedColor
  gradient curve`, written `{"$color": [r, g, b]}`; a target translates them.
- `register(kind, { apiVersion, schema, rules?, refs?, ids?, packRules?, key?, paths?, mentions?, draw?, mermaid?, present?,
  export?, exportAll? })` adds a Kind; `use(pack)` adds a pack's Kinds (and its old names' migration).
- **`migrate(text)`** → `{ text, changed }`: a file written with DNA's names before 2.13.0 (Portuguese: `Tabela`,
  `campos`, `$cor`…, and a pack's) rewritten in English, comments and layout kept; idempotent. The checker refuses an old
  name and says `run dna migrate-names`.
- `css` is the drawings' style, for a page made outside a browser. **`play.html`**: paste and see, offline.

Built by `npm run assets -w dev/dna-notation/tools` (and by `prepack`).
