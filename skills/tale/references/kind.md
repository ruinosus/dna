# Tale — a tale told in scenes

**A Tale is not a user story.** It has nothing to do with Jira or Azure DevOps work items ("As a ..., I want ..."): it is a narrated tale, a short sequence of scenes with a cast, images, lines and music, that becomes a page and a video. The name `Tale` was chosen because `Story` collides with that agile term.

Same family as Atlas: `style` and `cast` are the same shape, so an Atlas can be turned into a Tale (each chapter becomes a scene, `plate` becomes `background`, `fold` becomes `layers`, `story` becomes a narrator line). Example: `examples/beach/three-islands.tale.dna.yaml`.

| field | type |
|---|---|
| `title`*, `pitch`* | a name; the tale in one sentence |
| `style` | `{look: art direction in one sentence, palette: 2-8 hex colors, avoid: [..]}` (as in Atlas) |
| `cast`* | list of `{id*, name*, image*: a picture of who it is, look: how to draw it, voice: how it sounds}` |
| `scenes`* | at least 2: `{id*, title*, background*: the image under everything, alt*: the scene for a screen reader, duration*: seconds, transition: turn \| fade \| slide, layers, characters, lines, music, next}` |
| scene `layers` | list of `{image*, at*: {x, y} (0..1), size: width as a fraction of the scene, animate: none \| bob \| sway \| rise \| pulse, delay: seconds}` (Atlas `fold` pieces) |
| scene `characters` | list of `{cast*: a cast id, at*: {x, y}, size, animate: none \| bob \| sway \| rise \| pulse, enter: none \| left \| right \| bottom \| top \| fade}` |
| scene `lines` | list of `{text*, by*: a cast id or `narrator`, at: second it appears (inside `duration`), voice: audio file}` |
| scene `music`, `next` | an audio file for the scene; the id of the scene that follows when the order is not the list's (branches, later) |

Scene `music` and line `voice` are paths to audio files (the checker refuses a missing file); the video mixes them (hyperframes `<audio>`), the page does not play them yet. Transitions `turn`, `fade`, `slide` apply to the scene that comes in, in both targets.

The checker refuses a cast or scene id twice, a `lines.by` or `characters.cast` not in the cast, a `lines.at` outside the scene's `duration`, and fewer than 2 scenes. (The checker lives in `scripts/dna-tale.mjs`, shared by the page, the video and the converter; `dna.mjs` does not know `Tale` yet.)

**Atlas to Tale** (`scripts/atlas-to-tale.mjs`): every `chapter` becomes a `scene` (`plate` -> `background`, `fold` -> `layers` with `at.z` as `y`, `cast` -> `characters`, `story`/`lesson`/`solved` (the Atlas fields) -> three lines: narrator, first cast, last cast; `duration` from the text length). `task`, `stamp` and `short` are not carried over. One command per Tale: `scripts/build.mjs` (page + video).
