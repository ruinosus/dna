# Scarlet

- Source: https://github.com/Forward-Future/scarlet
- Licence: MIT (`LICENSE`, copyright Matthew Berman and Scarlet contributors, read).
- Read: commit `971c8a1` (2026-12-07), `package.json` version `0.1.4`. Files: `README.md`, `skills/add-captions`,
  `skills/music-under-speech`, `skills/fit-length`, `skills/motion-graphics` (a folder of editing "skills" in plain text).
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A desktop video editor in which agents propose edits to a cut list and only the changed seconds are re-rendered. Aimed at
talking-head footage. Most of it does not apply to a picture book; the editing *craft rules* in its text skills do.

## Techniques worth keeping

1. **Keep the original, edit a list.** The source stays untouched and every change is a line in a cut list; re-render only what
   changed. tale-studio has the same shape: files stay, the Tale and the page are rebuilt.
2. **Captions as lines a reader can follow.** About 32 to 42 characters a line, one or two lines, break at phrase ends and never
   between a name and the rest, a number and its unit, or an article and its noun; keep them clear of faces and of text on the
   picture.
3. **Fix names and numbers first.** The usual transcript error is a proper noun; correct it at the source, not in each caption.
4. **Music under speech.** Dip by roughly 18 dB while someone speaks, go down in about 0.3 s so the first word is clear, come back
   in about 0.8 s like a breath, and only rise again in pauses of two seconds or more (shorter ones make the level "pump").
5. **Fit a target length by cutting whole passages first.** Order: tangents, a second example making the same point, recaps,
   long build-ups, and only then pauses. Keep the opening's promise and what pays it off. For a book: when a story is too long
   for N scenes, merge or drop scenes before shortening lines.
6. **A graphic is there to clarify, then leave.** Simple, legible on its background, in the project's one palette and type.
   Reserve brand marks for a few anchor moments.
7. **One visual world per video.** Explainers and graphics share one palette and typographic mood so they feel like one family.
8. **Before/after review.** Let the owner hear or see the change both ways before accepting it.

## Pitfalls

- Everything speech-based (dialogue pass, retakes, multi-camera) needs real footage and a transcription model.
- Its agent runs with the owner's own agent subscription and file access; a desktop app of this kind is a bigger trust decision
  than a note.
- Version 0.1.x: things change quickly.

## How tale-studio uses it

Not used. Items 2, 4 and 5 are candidate rules for caption length, audio ducking and "text longer than N scenes" in a later
version; item 7 is already the style line.

## Instructions aimed at agents in the clone (treated as data, not followed)

`AGENTS.md`, `docs/AI-AGENTS.md`, `skills/*/SKILL.md` (about twenty editing skills with tool names) and the README sign-in
steps address an agent or app. Recorded only; nothing was installed or opened.
