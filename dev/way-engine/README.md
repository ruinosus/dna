# The way engine

The source of what `way-of-working`, `service-blueprint` and `agent-review` read, check and draw with (MIT, like the rest of
the repository). Their `tools/assets.mjs` bundle it into each skill (`scripts/engine.mjs`, `assets/map.html`, the
`playbill.html` and `plot.html` of `agent-review`, `assets/VERSION`).

Only the domain is here: no screens, no calls to a server. A way of working is data; this is what reads it, checks it,
reviews it, turns it into a workbook and back, and lays it out as a map.

| Module | What it is |
|---|---|
| `ways/portable.ts` | the `.way.yaml` / JSON file: reading it with a line for each problem, writing it, the DNA wrapper |
| `ways/wayChanges.ts`, `ways/toolSchemas.ts` | the changes by item (a stage, a gate, a role …) applied on a copy, checked, with the diff |
| `ways/edit.ts` | editing a way coherently (a stage removed takes its gate and its arrows), ids, repairs |
| `ways/review.ts`, `ways/mapWarnings.ts` | the reviewer: what a way lacks (outputs, approvers, a measure, an idle lane) |
| `ways/thread.ts` | what each stage receives and who produces it (the thread of inputs and outputs) |
| `ways/workbook.ts`, `ways/xlsx.ts`, `ways/fromSheets.ts` | the Excel workbook (stages, gates, RACI, outputs, checklist), its writer, and the way back |
| `ways/lesson.ts` | the way as a recipe for the explainer (uses `drawing/`) |
| `murals/way.ts` | the shapes of a way (`WayDef`, stages, gates, KPIs, rituals, agreements) and what is worked out from them |
| `murals/flow.ts`, `murals/tracking.ts`, `murals/flowWarnings.ts` | the grid of the map (lanes × columns), the states of its steps, what it warns about |
| `murals/api.ts`, `copilot/blackboardNotes.ts` | the types the above share (a flow, a post-it); types only |
| `i18n/format.ts` | one number format |
| `drawing/` | a link to `../drawing-engine/drawing`: the recipe, the pieces and the Mermaid kit that `ways/lesson.ts` uses |

`VERSION` holds the version written to `assets/VERSION` (`engine …`). Dependencies are pinned exactly (`yaml`, `zod`): the
generated `scripts/engine.mjs` changes byte by byte with them.

The map's own code (`map.ts`, its page template and style) is not here: it lives in each skill's `tools/` (`map/`, `src/`),
and imports this engine as `@engine/*` (`@lib/*` in `service-blueprint` and `agent-review`).

The engine's source came from a platform where a way of working is also edited on screen and with an assistant; those
parts (React screens, the assistant's tools, the API client) are not part of it. The one name left over from there is the
file format's identifier, `hubs.way/v1` in `ways/portable.ts`: it is written into every `.way.yaml` the skill makes, so it
stays as it is.
