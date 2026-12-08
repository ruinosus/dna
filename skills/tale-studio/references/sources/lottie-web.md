# lottie-web

- Source: https://github.com/airbnb/lottie-web
- Licence: MIT (`LICENSE.md`, "The MIT License (MIT)", copyright Bodymovin, read).
- Read: commit `bede03d` (2024-11-19), `package.json` version `5.13.0`. Files: `docs/json/*` (the animation format schema),
  `index.d.ts` (the player API).
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A web player for animations exported as a small JSON description (layers, shapes, keyframes) from a design tool. It draws to
SVG, canvas or HTML and has a playback API. The repository is mostly the player; the useful part for us is the *format*.

## Techniques worth keeping

1. **An animation is data, not video.** A composition has a frame rate, an in-point, an out-point, a width and height, a list
   of assets and a list of layers. A few hundred bytes describe what a video would need megabytes for, and it stays sharp.
2. **Layer kinds.** Shape, solid, image, pre-composition (a nested animation), null (an invisible parent to move a group) and
   text. The null layer and the pre-composition are the way to move a whole character as one thing.
3. **Parenting.** A layer can name a parent; animate the parent once and every child follows. This matches a cut-out piece
   that must sway together with its group.
4. **Everything is a keyframed property.** Position, scale, rotation and opacity each carry a list of times and values with
   bezier easing handles. Four properties are enough for the book's "slow drift, small sway, one entrance per piece".
5. **Shape trims** (start/end of a stroke) make a line draw itself; a repeater makes copies of a shape.
6. **Playback control.** Go to a frame and stop, play a segment, set speed and direction, loop a number of times, and events
   for loop and completion. A page can show one scene's loop only while it is on screen.
7. **Pick the lightest renderer.** SVG is sharp and light for few layers; canvas is better for many; a "light" build drops
   expression support and is smaller.
8. **Images inside an animation** are assets referenced by path or embedded; for a book, reference the same reduced pieces
   the page already uses so nothing is stored twice.

## Pitfalls

- Expressions and some effects are not supported by every renderer; keep an exported animation to plain transforms.
- Many large raster images inside one animation are heavy; reduce pieces first (the project already does: 360 px PNG).
- The player needs a script on the page; the `tale` page is meant to open offline from one file, so any player would have to
  be inlined (size cost) and is not free to add.
- Animations made in a design tool need that tool; generating the JSON by script is possible but unreviewed here.

## How tale-studio uses it

Not used today. The `tale` page animates pieces with plain CSS transforms, which covers drift, sway and entrances with no
dependency. A Lottie export of one scene's pieces (items 3 and 4) is a possible later "layers, portable" output for other
players; it is not planned until someone needs it, and it would write the JSON from the Tale, not use the player.

## Instructions aimed at agents in the clone

None found in the files read (README, docs, typings).
