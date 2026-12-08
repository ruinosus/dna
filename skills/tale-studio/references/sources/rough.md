# Rough.js

- Source: https://github.com/rough-stuff/rough
- Licence: MIT (`LICENSE`, copyright Preet Shihn, read).
- Read: commit `56a2762` (2023-11-19), `package.json` version `4.6.6`. Files: `README.md`, `src/core.ts` (the options list).
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A small library that draws shapes (lines, rectangles, circles, curves, polygons, SVG paths) so they look sketched by hand,
to canvas or SVG.

## Techniques worth keeping

1. **Hand-drawn feel is a few numbers.** One for how far points wander (roughness), one for how much a line bows, one for
   how many times a stroke is doubled. Low values read as a careful pencil, high ones as a scribble.
2. **A seed makes it repeatable.** The same shape with the same seed is drawn the same way, so a page and a video match and
   a re-render does not "boil". A different seed per piece avoids every shape wobbling identically.
3. **Fill styles are a choice of mood.** Parallel hatching (angle and gap adjustable), cross-hatching, dots, zigzag, dashed
   lines or a flat fill. Hatching is what makes a plain shape feel like an illustration.
4. **Redraw on a slow beat for "boil".** A slightly different seed a few times per second gives the classic hand-animated
   shimmer; it should be slow (about 4 to 8 changes a second) and optional.
5. **SVG path in, sketchy path out.** It can take an existing path and roughen it, with an optional simplification step, so
   clean vector pieces can get a hand-made edge.
6. **Keep vertices when shapes must meet.** An option keeps the corners fixed so neighbouring shapes still touch.

## Pitfalls

- Heavy doubled strokes cost drawing time on big scenes; turn doubling off for long paths.
- Randomness without a seed changes on every redraw (flicker where none was wanted).
- It draws shapes; it does not know characters. Consistency of a character still comes from the sheet, not from this.

## How tale-studio uses it

Not used. The `local` provider draws backgrounds and figures by code as a free draft and does not need a library; items 1 and 2
(roughness plus a stable seed per piece) are the part worth borrowing in words if that draft ever gets a "pencil" look.
No code from the repository is used.

## Instructions aimed at agents in the clone

None found in the files read.
