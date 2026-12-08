# Sakuga VFX

- Source: https://github.com/finktheartist/sakuga-vfx
- Licence: MIT (`LICENSE`, copyright Justin Finkelman, read).
- Read: commit `58e1fae` (2026-11-28; no version tag). Files: `README.md`, `core.js` (header and spring helper), `llms.txt`,
  `making-of/README.md`.
- Mode: techniques paraphrased, with credit. Nothing copied. Its lettering and painted frames are the author's artwork and are
  not reused.

## What it is

Twelve plain interface controls (button, toggle, slider...) that react like anime: they squash and overshoot on springs and throw
drawn effects (smoke puffs, bursts, slashes, splashes) with sound-effect lettering, all painted on one canvas over the page.

## Techniques worth keeping

1. **Spring, not tween.** A value with a target, a stiffness and a damping overshoots and settles; it gives "life" to an arrival
   with three numbers. Step it in small sub-steps so a long frame does not blow it up.
2. **Squash and stretch on events.** Press squashes, release overshoots, a fast drag stretches the shape into a teardrop and lags
   behind. For a book: a piece that lands on a page can squash a little on arrival.
3. **One effects layer over the page.** A single full-screen canvas that ignores pointer events draws every burst, so no element
   carries its own effect and the cost is one canvas.
4. **Effects as short drawn sequences.** A smoke puff, an impact burst, a crescent swipe, a ring: each is a few frames of simple
   shapes with two tones and one line colour. Limited colours keep them looking like one hand drew them.
5. **A one-frame inversion for impact.** A single frame in inverted colours sells a hit; it must be exactly one frame.
6. **Two-tone plus one accent palette**, exposed as CSS custom properties so the page can override it.
7. **Respect reduced motion.** It checks the user's reduced-motion setting and calms the effects; a book page should do the same.
8. **Self-contained files.** Each component carries its own copy of the shared core, so any single file works alone.

## Pitfalls

- A fullscreen canvas above everything needs the highest stacking order and no pointer capture, or it blocks the page.
- Random effects must be seeded for a video, or two renders differ.
- Effects for interface controls would be wrong in a quiet story; use them only for a deliberate comic beat.

## How tale-studio uses it

Not used. Items 1, 2 and 7 are good practice for the `tale` page's piece entrances (arrive with a small overshoot, honour the reduced-motion
setting). Anime-style impact effects do not fit the picture-book tone by default.

## Instructions aimed at agents in the clone (treated as data, not followed)

`llms.txt` tells an agent to drop the files in unchanged, "not rewrite or split" them, and gives install commands (`npx shadcn add`).
Recorded only; nothing was installed.
