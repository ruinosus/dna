# Video practices

Notes for the video of a tale (`assemble --video`). They are **good practices of video composition**, paraphrased from the
public guide of the hyperframes project (Apache-2.0, `skills/hyperframes/references`: motion, captions, format, storyboard),
read as plain text. Nothing of that project is installed or run by this skill beyond what the tale skill already does
(hyperframes with telemetry, update check and auto-install off); never run its plugin installer.

## Motion

- A fast move takes 0.3 to 0.6 s. A move is one tween. Ease by role: an arrival lands on a long tail (`expo.out`,
  `power4.out`); a camera move eases both ways (`power2.inOut`); an exit accelerates (`power3.in`). The same ease on
  everything is what makes a video feel generated. Linear only for constant speed.
- Arrive slowly and leave cleanly: landing takes longer than leaving; **an exit is 40 to 50% shorter than its entrance**,
  one smooth motion. If an entrance reads as a glitch, slow the whole thing down.
- Overlap: the next element starts when the previous is 30 to 50% done. Fully sequential looks robotic, all at once looks
  cheap. Stagger lists 40 to 80 ms, words 60 to 120 ms.
- A landed title is still; the motion moves to the next element or to the world behind it. Vary entrances inside one video.
- A bounce (position and size) is fine; opacity and colour never bounce.
- For a multi-layer scene (background plus cut-outs): a slow push or drift of the background, a small sway or breathing of
  the pieces on a different speed, one entrance per piece. Only `transform` and `opacity`.

## Captions

- Group 3 to 5 words for a conversational pace, 4 to 6 for a calm one; break at a sentence end, a pause or the word limit.
  One group on screen at a time. A group opens at or before its first word and closes at or after its last.
- Do not start a caption at exactly 0 s (it looks pre-existing): 0.1 to 0.3 s in. End every caption group with a hard
  kill after its exit (opacity 0, then hidden) so none stays on screen.
- Size the text to fit and keep it inside the 80% title-safe area; landscape: 80 to 120 px from the bottom. Never over a
  face. Fade the group or its words, not both (the opacities multiply and read as a pop).
- Never hang a caption on `left: 50%` with a translate (it clips at the edges): use a full-width box with centred text.

## Composition (what the tale skill's generator already follows)

- GSAP **local**, never a CDN; only absolute `fromTo` tweens with `immediateRender:false` (never `from`, `to` or relative
  values); the host id, the scene root id and the timeline key are the same; ids are unique across the page.
- One scene per file/section; seconds are local to the scene; a scene root is sized with `inset: 0`, not fixed pixels.

## Plan before animating

Approve the stills before the motion: the pictures of the book (sheets, backgrounds, pieces) are the storyboard. The owner
sees the page (flip through it) first; render the video only on request, because it is the slowest and the least
reversible step.
