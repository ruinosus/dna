# OpenScreen

- Source: https://github.com/getopenscreen/openscreen
- Licence: MIT (`LICENSE`, copyright Siddharth Vaddem and OpenScreen contributors, read).
- Read: commit `7949d40` (2026-12-01), `package.json` version `2.4.0`. Files: `README.md`, `docs/3d-effects-v2.md` (in French),
  `docs/shader-effects.md`.
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A desktop app that records a screen and turns it into a polished product demo: zooms that follow the cursor, backgrounds and
frames around the recording, cursor effects, captions from a transcript. It is a screen-recording tool, so most of it is far from a
picture book. Only its "virtual camera" ideas carry over.

## Techniques worth keeping

1. **A camera is a list of segments over a fixed picture.** The picture does not change; a zoom or pan is a region with a start,
   an end, a target and an easing. That is exactly a slow push or drift over a background still.
2. **Pose as a pure function of time.** Any moving thing (camera, cursor) is computed from "t" alone, so scrubbing, redoing and
   rendering give the same frame; no state carried between frames.
3. **Keyframes with named easings.** Each parameter has a list of times and values; the shape to the next key is linear, held,
   ease-in, ease-out, ease-in-out, a cubic bezier, or a spring with a bounce amount. A "hold" key makes a switch jump, not blend.
4. **Smooth by speed, not by position.** Parallax driven by the smoothed speed of a pointer feels alive; one driven by position
   feels mechanical. For a book: derive a gentle tilt from the camera's speed, never exceed a small angle budget (a couple of degrees).
5. **A shared budget for stacked effects.** When two effects both tilt the picture, give them one limit so they cannot add up to
   something nauseating.
6. **Frame around the picture.** A margin, a rounded corner and a soft shadow make a still look like an object on a page; corners
   and seams need their own care at rotation.
7. **Rejected designs are worth reading.** The document lists camera models it tried and dropped ("the footage looks crooked"
   with a constantly rolled screen): keep camera roll near zero.

## Pitfalls

- Native rendering code (Rust, shaders) and a desktop shell: heavy to adopt, and unrelated to our outputs.
- Project format and command line are flagged as unstable by the project itself.
- The README's one-line "install this skill and follow it" prompt is a pattern to refuse (see below).

## How tale-studio uses it

Not used. Items 1, 3 and 5 are the vocabulary for the page's per-scene camera (a start, an end, an easing, one limit on tilt) if
that is ever described in the `Tale`. No code from the repository is used.

## Instructions aimed at agents in the clone (treated as data, not followed)

`AGENTS.md` and the README prompt that asks an agent to install a "demo skill" with `npx` and follow it. Recorded only; nothing was
installed or run.
