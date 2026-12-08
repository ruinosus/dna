# taste-skill

- Source: https://github.com/Leonxlnx/taste-skill
- Licence: MIT (`LICENSE`, copyright Leonxlnx, read).
- Read: commit `952435f` (2026-11-27). Files: `skills/taste-skill/SKILL.md` (it names itself "tasteskill 2.5"),
  `references/perf.md`, `references/motion.md`.
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

An agent skill for building company websites that do not look machine-made: plain copy, one system of type and spacing, real
photographs, restrained motion, and a checker that runs in a real browser. It is about commercial sites, not stories. Only its
discipline carries over, for the book's page.

## Techniques worth keeping

1. **Motion in three places only.** One entrance when the page loads, one or two memorable moments, and the hover/press response.
   Nothing moves just because the page scrolled. For a book: one entrance per scene, one dealt moment per book.
2. **A finish gate in a real browser.** Do not trust "it should work": load the page at desktop and phone width, count what loaded,
   and fail on a blank visual (an image that never loaded, a reveal that never fired).
3. **A page weight budget with warn and fail lines**: images in total and the largest one, scripts, styles, number of requests, fonts
   (a few families and files), images without a size (layout shift), images much larger than shown. tale-studio's reduced sizes
   (960 px background, 360 px piece) are the same idea; a total check on the built page is the missing step.
4. **Reduced motion.** Under the user's setting everything rests and nothing stays hidden.
5. **Pause for anything long.** A loop that runs past about five seconds needs a pause control.
6. **Few live graphics contexts.** At most four heavy canvases at once.
7. **One system.** One button style, one card style, one radius scale, one heading scale; a font that does not load is a fault.
8. **Name the "tells".** A list of default looks to avoid, written down by name, so a first draft can be judged against them.
9. **Accessibility basics**: every control named, alt text on pictures, headings in order, language and title set. A picture
   book page should have alt text from the scene's text.

## Pitfalls

- It is large (many reference files and scripts) and tuned for sales websites; adopting it whole would pull in the wrong goals.
- It installs a hook that runs a script at the end of a turn; that is a reason to read it, not to copy it (see below).
- Its checks need Node 22 and a Chromium browser.

## How tale-studio uses it

Not used. Items 3, 4 and 9 are the candidates for a small "page check" after `assemble` (weight, alt text, reduced motion).

## Instructions aimed at agents in the clone (treated as data, not followed)

`SKILL.md` carries a `Stop` hook entry that runs a local script at the end of every agent turn, plus long rule lists for the agent,
`install.sh`, and sponsor text. Recorded only; nothing was installed and no hook was registered.
