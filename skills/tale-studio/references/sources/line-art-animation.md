# line-art-animation

- Source: https://github.com/JDhruv14/line-art-animation
- Licence: MIT (`LICENSE`, copyright JDhruv14, read).
- Read: commit `f9be468` (2026-11-28; the repository has no version tag). Files: `references/style.md`, `scenes.md`,
  `motion.md`, `verify.md`, `video.md`, `matching.md`.
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A kit for drawing animated scenes made of one thin ink line on warm paper, live in SVG: walking figures, a day-to-night cycle,
reactions to the pointer, and a way to capture the page to video frame by frame.

## Techniques worth keeping

1. **One pen for everything.** Pick one line weight in figure units and scale it with the scene, so buildings and people share
   one stroke. Slightly softer than pure black, on off-white paper (never pure white). Round caps and joins.
2. **A little wobble is what separates ink from vector.** A mild noise-displacement filter on the scene group (not on sky or
   light) gives a hand-drawn edge; keep it subtle.
3. **Faceless figures, character from silhouette.** Hair, hats and clothing carry who someone is; head size relative to height
   carries age (children have bigger heads). This is a cheap way to keep a character consistent across many scenes.
4. **Strict layer order, back to front.** Sky, things behind buildings, buildings, street, walkers (re-sorted every frame by how
   far "down" they stand), foreground, airborne particles, a light layer blended with screen, then hit areas. Ordering walkers
   by ground position gives free depth.
5. **Light is its own layer.** Glows, lit windows and reflections live in one blended layer; a time-of-day palette function
   recolours the whole scene (including the ink flipping to light at night) so day and night are one scene, not two.
6. **Motion from simple physics.** A walk solver for planted feet, springs for hanging things, pendulums for lanterns, a gentle
   wind value feeding everything that floats. Idle life (blink, sway, a cat stretching) keeps still frames alive.
7. **Deterministic capture.** The page can be stepped by exactly 1/fps per frame (a debug mode), screenshotted, and joined by
   ffmpeg, so a video is correct whatever the machine speed. Browsers throttle animation frames in background tabs, which
   makes checks look broken; always step time explicitly.
8. **Review by crops, not whole-card screenshots.** Zoom 4 to 11 times on one figure and tile a strip of frames; look for
   skating feet, popping between frames, nothing ruler-straight.
9. **Match a reference clip.** Fix the clock, find the loop length, read poses off a grid, overlay your frame on the reference.
10. **Create nodes once and only update attributes** per frame, to hold 60 fps with dozens of animated objects.

## Pitfalls

- Pen thinner than about 1.4 percent of a figure reads as technical vector; thicker reads as cartoon.
- A filter on the whole page (not the scene group) blurs the light and the sky.
- Pointer-driven interactions do not exist in a video; capture needs a flag that hides hints.

## How tale-studio uses it

Not used as code. Items 1, 3 and 5 are the useful part for the style line and the character descriptions in `bible.json`
(one pen, silhouette-led characters, one palette that shifts by time of day). Items 7 and 8 inform how a future `review` step
should check frames: stepped time, crops, strips.

## Instructions aimed at agents in the clone (treated as data, not followed)

`SKILL.md`, `skills/`, `plugin.json`, `mcp.json`, `mcp/server.mjs` and install tables for several agent clients steer an
agent (commands to install a plugin and start a local MCP server). Recorded only; nothing was installed or run.
