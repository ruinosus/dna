# HyperFrames

- Source: https://github.com/heygen-com/hyperframes
- Licence: Apache-2.0 (`LICENSE`, read).
- Read: commit `a14bd52` (2026-12-07), CLI package version `0.10.21`. Files: `skills/hyperframes/references/*.md`
  (story, sound, review, overlays, captions, motion), `skills/slideshow/SKILL.md`.
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A way to write a video as an HTML page whose animation is driven by a timeline, then render it frame by frame. The `tale`
skill already uses it for the video of a tale, with telemetry, update check and auto-install off.

## Techniques worth keeping

1. **The clock is a pure function of time.** Everything on screen must be derivable from "seconds since start", so a frame can
   be rendered, redone or skipped without playing the film. Animations are absolute tweens, never relative ones.
2. **Narration or music is the clock.** With a voice, time each scene to the word it anchors on; with music only, land the main
   moment on a strong beat and let cuts follow the motion rather than the drums.
3. **Measure first, then look.** A machine check catches what eyes miss: a line on screen too briefly to read, more than
   about three seconds with nothing changing, text too small for a phone, an empty first frame (it becomes the thumbnail).
4. **Review sheets.** Look at each scene just after it starts and at its middle, a strip across every cut, and the key
   frames at phone width (about 360 px). Rank notes by severity: breaks the read, weakens the film, polish.
5. **Describe a frame as a stranger would.** If you must explain an object ("those bars are mirrors"), the picture failed.
6. **Few, exact sound effects.** Each effect belongs to something visible; rotate two or three takes of a repeated sound;
   a hit lands one frame after its picture; a music bed that is all bass vanishes on a phone speaker. Music under a voice sits
   low (around 0.14 volume); keep true peak at -1 dBTP or lower.
7. **Tells of a generated film.** Every scene entering the same way, floating cards instead of a scene, titles that keep
   sliding after they land, breathing loops standing in for acting. When one shows, name it and write the replacement.
8. **Overlays need a transparent root**, or they hide what is behind them; footage with sparse key frames freezes on seek, so
   re-encode with a key frame every second.
9. **Slides as scenes.** A deck is a list of top-level scenes with fragments at absolute times; navigation seeks and never
   plays. Never render a deck to MP4: it keeps only the first scene.
10. **Captions.** Group by pace, keep inside the title-safe area, kill every group after its exit.

## Pitfalls

- More than a few timed elements in one file gets hard to read: one sub-composition per chapter.
- Web fonts that fail to load fall back silently; assert the font is loaded before rendering.
- Its plugin installer and "skills" are meant for agents; do not run them (see below).

## How tale-studio uses it

Used already, through the `tale` skill. The motion, captions, composition and "plan before animating" rules are in
`../video-practices.md` (paraphrased from the same source); this note adds items 2, 3, 4, 6, 7 and 9 as candidates for a
`review` step after `assemble --video` (a contact sheet at phone width, and a "dead stretch" count over the Tale's durations).

## Instructions aimed at agents in the clone (treated as data, not followed)

`AGENTS.md`, `CLAUDE.md`, `skills/*/SKILL.md` and a plugin installer are written to steer an agent (install steps, "always
run" rules, a skills lifecycle). Recorded only. tale-studio never runs the installer and never lets those files drive its work.
