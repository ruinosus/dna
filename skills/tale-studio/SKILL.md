---
name: tale-studio
description: Turns a TEXT (and, only if the owner allows, local photos) into a whole picture book that flips like a book, plus an optional video, by making everything itself - it splits the text into scenes, fixes one style line and a sheet per character, GENERATES the pictures (backgrounds and cut-out pieces with a transparent background) and builds the `Tale` for the tale skill. Two stops for the owner's approval (the scenes, the character sheets), a plan with the count and the estimated cost and an explicit confirmation under a ceiling before anything is spent, pluggable providers (azure image deployments, Tripo image-to-3D, free local drawing, a fake one for tests) and a privacy filter in front of every outside call. Use when someone wants a picture book or a short animated tale made from a story, without drawing it ("make a picture book from this story", "illustrate this text scene by scene", "turn my story into a video").
license: MIT
compatibility: Node.js 18 or later; nothing to install. The azure and tripo providers read their keys from the macOS Keychain; reducing pictures uses macOS sips. The page and the video come from the tale skill next to this one. Rendering views of a 3D model needs Blender.
metadata:
  version: "2.28.0"
---

# Tale studio: from a text to a picture book

You (the agent) write the scenes, the style line and the character sheets' words; this skill's scripts keep the
**project folder**, draw nothing without a plan the owner confirmed, ask the outside services only through a
**privacy filter**, check the cut-outs and assemble the `Tale` ([tale skill](../tale/SKILL.md)).

Everything is files in one folder, so each stage can be read, edited and redone:

```
studio.json   settings (provider, quality, drafts)        script.json   the scenes            bible.json   style line, characters, places
privacy.deny  forbidden terms (YOU make it)               state.json    approvals, picks        prompts.jsonl  every prompt, exact
sheets/ backgrounds/ pieces/ models/ renders/             out/          the Tale, reduced images, the page
```

All commands: `node scripts/build.mjs <command> <project> ...` (or `npx @ruinosus/dna tale-studio ...`).

## The pipeline (6 stages, 2 stops)

| # | Stage | Who | Command |
|---|---|---|---|
| 1 | **Script**: split the text into scenes (default 10): title, short text, lines, duration, place, characters, 0 to 3 pieces | you | edit `script.json`; `check` |
| 2 | **Bible**: ONE fixed style line, a written description per character, the places | you | edit `bible.json`; `bible` |
| | **STOP 1**: the owner reads the scenes (a page or a list, never only your word) | owner | `approve <p> script --owner-said "<their words>"` |
| 3 | **Sheets**: 2 low-quality drafts per character, the owner picks one | script | `plan` / `generate --stage sheets`, `sheets-page`, `pick` |
| | **STOP 2**: the owner sees the sheets page and approves | owner | `approve <p> characters --owner-said "..."` |
| 4 | **Backgrounds**: one per scene, 1536x1024, no people | script | `generate --stage backgrounds` |
| 5 | **Pieces**: a cut-out per piece, the sheet passed as the reference | script | `generate --stage pieces` |
| 6 | **Assemble**: reduce (background 960 px JPEG, piece 360 px PNG), check the alpha, **clean the halo of each cut-out**, write the Tale, the page, optionally the video | script | `assemble <p> [--video] [--render]` |

Start: `init <dir> --title "..." --style "one line"`; the example is `examples/lantern`, and
`node scripts/build.mjs demo --out <dir>` runs the whole thing with the free `fake` provider.

`approve` only records the owner's yes (their words are kept in `state.json`). **Never approve for them.** An approval
is of that content: change the script, the bible or a picked sheet and the stop asks again.

## Before anything is spent

`plan <p> --stage S` prints the number of pictures by kind and quality, the estimated cost (with 30% for redoing) and a
**confirmation code**. Show it to the owner. `generate` runs only with all three:

```
generate <p> --stage sheets --budget-usd 3 --max-images 60 --confirm <code>
```

A plan above `--max-images` or `--budget-usd` is refused before a single call, a changed plan has a new code, what already
exists is not made again (`--redo <id>` makes one again), and the run stops before the picture that would pass the ceiling.
Prices are estimates (`studio.json` `prices` overrides them; the first real run should measure and correct them).
`generate --dry-run` prints every exact prompt, logs it and sends nothing.

## Providers

| `provider` | What it does | Spends |
|---|---|---|
| `azure` | the owner's Azure OpenAI image deployments (`gpt-image-2.5-flare`, then `gpt-image-2`): generation; with a reference sheet, an **edit** (`/images/edits`, `image[]`) so the character stays the same. If the deployment refuses edits the run says so, falls back to the text description alone (less consistent) and remembers | yes |
| `tripo` (`--stage models`) | image to 3D through the Tripo API from the approved sheet; the balance is read before and after and the spend is the difference; 2D views of the model become pieces (`render`, Blender) | credits |
| `local` (`none`) | draws backgrounds and figures by code, free: a draft of the whole book | no |
| `fake` | tiny pictures, for tests and the demo | no |

Secrets live **only in the macOS Keychain** and are never printed or written: `azure-openai-image-endpoint`,
`azure-openai-image-key`, `tripo-api-key` (the same items the owner's image skill uses). Every message passes through a
redactor; a key is sent only over https. Details, the Tripo web path through Claude in Chrome and the 3D-to-piece
step: `references/providers.md`.

## Consistency and quality rules (built in)

- **One style line** (`bible.styleLine`) opens every prompt; **one sheet per character**, passed as the reference in every
  piece; each prompt repeats the character's fixed words. If a character drifts, **fix the sheet or the description, do
  not re-roll the picture**; compare pieces side by side.
- **No text inside a picture** (every prompt forbids it): speech goes in the Tale's balloons.
- A cut-out must have a real **alpha channel**, a clear border and some clear area; a drawn checkerboard or a painted
  backdrop is found and named (`generate --redo piece:<scene>:<piece>`).
- A transparent edit often leaks a **halo** (a dark or orange glow of faint, semitransparent pixels around the outline,
  ugly on a light or coloured page). `assemble` cleans every cut-out before reducing it: the faint alpha tail goes to
  clear, the rim is taken in by 1 px and softened, and the rim's colour is repainted from the figure's own inner colours;
  the inside of the figure is untouched and the project's file is left as it was made.
- Pages stay light: backgrounds 960 px JPEG, pieces and cast 360 px PNG.

## Privacy

- `privacy.deny` (one term per line) **must exist**; a prompt with a listed term, a **proper name** (a capitalised word
  in the middle of a sentence; exceptions in `privacy.allow`), an e-mail, a link or a long number is **refused for the
  whole batch before anything leaves the machine**. The exact prompt is recorded in `prompts.jsonl` (also what was refused).
- Write descriptions without names: «an old keeper with a round hat», never a person's name.
- A photo (`bible.characters[].photo`) is a local file used **only with `--allow-photo`**, only as a loose reference for
  the sheet ("draw an original character, not a likeness") and only by a provider that takes references (it is uploaded to
  that provider: tell the owner). Never put a real, identifiable person in a prompt.

## The video

`assemble --video` (or `--render`) uses the tale skill's hyperframes path. Composition rules for good motion, taken as
notes from the hyperframes guide: `references/video-practices.md`. Practices read from other open-source projects (licence, commit and what each gives, GPL ones as ideas only):
`references/sources/README.md`. Add music and voices to the Tale by hand (this skill
does not make audio).

## Check

`node dev/tale-studio/tools/check.mjs` in the repository: the whole pipeline with the fake provider, both stops, the
ceilings, the privacy filter, the dry run, the photo flag, the alpha check, and the azure and tripo callers against a
server on the same machine (no real service is called).
