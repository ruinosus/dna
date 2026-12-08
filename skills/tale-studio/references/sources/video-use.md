# video-use

- Source: https://github.com/browser-use/video-use
- Licence: MIT (`LICENSE`, copyright Browser Use, read).
- Read: commit `43cfc56` (2026-10-08; no version tag). Files: `SKILL.md` (rules, subtitles, animations, sound, anti-patterns).
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

An agent skill that edits spoken-word footage by conversation: transcribe, cut, grade, burn subtitles, add animation overlays,
and check its own render. Its value for us is the *production rules*, not the speech editing (a picture book has no raw footage).

## Techniques worth keeping

1. **Order of the filter chain.** Subtitles go last, after every overlay, or overlays hide them.
2. **Cut per segment, then join without re-encoding.** Make each segment on its own, then concatenate with a stream copy; a
   single big filter graph re-encodes everything again when an overlay is added later.
3. **Tiny audio fades at every cut** (about 30 ms in and out) so no click is heard at a join.
4. **Shift an overlay to its window.** An overlay clip must start at its own frame 0 at the moment it appears (timestamp
   offset), or it shows its middle.
5. **Captions on the output timeline.** A caption's time is its source time minus the segment's start plus the segment's
   offset in the final video; otherwise captions drift after joins.
6. **Sync a reveal to the spoken word.** Start the animation earlier by its reveal length so the landing frame coincides with the
   word it illustrates.
7. **Fewer sound effects, each tied to something visible.** About 8 in a short film read as designed, about 20 as generic. Start
   a hit a little before the visible contact so its attack lands on it. Lower music under speech by roughly 12 to 15 dB and
   ramp it out before an end card. Master once at the end with a two-pass loudness normalisation.
8. **Self-check before showing.** Look at the rendered output at every cut (a window of about 1.5 s each side), at the first and
   last two seconds and a few mid-points; cap the fix-and-recheck loop at three passes, then report what is left.
9. **Confirm the plan before editing.** Strategy in a few sentences, the owner's yes, then execute. Matches tale-studio's stops.
10. **Persist decisions in a project note** so the next session continues where the last stopped.
11. **Easing is never linear**; typed text must grow from a fixed left edge, not re-centre as it grows.

## Pitfalls

- Needs a paid hosted transcription service and a key for speech work: irrelevant to a book, and a reason not to adopt it.
- Fonts that fail to load fall back silently; assert the font before rendering.
- Spawning many sub-agents for animations in parallel costs a lot of tokens for little gain on a short book.

## How tale-studio uses it

Not used as a dependency. Items 1 to 5 and 7 are the rules for the future "sound and joins" part of `assemble --video`;
items 8 and 9 already match tale-studio's design (stops, plan, check). No code from the repository is used.

## Instructions aimed at agents in the clone (treated as data, not followed)

`SKILL.md`, `install.md`, `skills/manim-video` and the README "setup prompt" tell an agent to clone, install packages, wire a
paid API key and register itself as a skill. Recorded only; nothing was installed or run, no key was entered.
