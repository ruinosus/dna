# Remotion

- Source: https://github.com/remotion-dev/remotion
- Licence: **ideas only, licence: Remotion License** (custom, not an open-source SPDX licence; `LICENSE.md`, read). It is not
  MIT or Apache.
- Read: commit `6bfe51c` (2026-12-07), `packages/core/package.json` version `4.0.549`. Files: `LICENSE.md`, `AGENTS.md`,
  `packages/docs/docs` (delay-render, sequence, series, interpolate, freeze, loop, encoding: titles only plus a short read).
- Mode: **ideas only**. No code, no structure, no API names or docs text copied; nothing installed.

## What the licence restricts (from `LICENSE.md`)

- A **free licence** for: an individual, a for-profit organisation of up to 3 employees, a non-profit, or evaluating without
  commercial use. It allows use, commercial or not, for creating videos and images, and modifying the software for one's own
  use or to contribute back.
- A **company licence** (paid) is required for any other for-profit organisation.
- **Disallowed**: copying or modifying Remotion's code in order to sell, rent, license, relicense or sublicense a derivative.
- The file announces that the terms change slightly in version 5.0.
- Consequence for this repository (MIT, published to npm): Remotion code, text or structure must not be copied or bundled, and
  a dependency on it would put a licence condition on every user. Therefore: ideas only, never a dependency.

## High-level ideas worth keeping (general to the field, in our words)

1. **A video is a function of the frame number.** Describe what the picture looks like at frame N and render all frames: same as
   the pure-clock rule in `hyperframes.md`.
2. **Local time inside a block.** A scene knows only its own start and length; inside it, time restarts at zero. A series is
   scenes laid end to end; a loop repeats a block; a freeze holds one frame.
3. **Interpolate with clamping.** Map a time range to a value range with an easing and stop at the ends, so nothing overshoots
   by accident.
4. **Wait for assets before capturing.** A frame must not be taken until fonts, images and data are loaded; a handle that
   delays the render and releases it (or cancels with an error) is the pattern.
5. **Render in parallel and in pieces.** Split the frame range across workers and join the parts; useful for long books.
6. **Parameterised renders.** The same composition fed by data (a JSON of scenes) gives many videos: this is what a Tale is.

## Pitfalls

- Licence tier depends on the company that *uses* it; a skill that other people install cannot assume they are eligible.
- The terms are changing (5.0), so any note about it ages quickly.

## How tale-studio uses it

Not used and not planned: the `tale` skill renders through HyperFrames (Apache-2.0). Remotion is read only to confirm that the
"pure function of time" and "wait for assets" ideas are common practice in the field.

## Instructions aimed at agents in the clone (treated as data, not followed)

`AGENTS.md` (setup commands with `bun`, coding style, a "use the pr skill" rule) and an `agent-plugin` package. Recorded only.
