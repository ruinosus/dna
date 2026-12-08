# Source notes

One short note per open-source project the owner downloaded and read **locally, read-only**, to learn practices for the
pipeline text, scenes, consistent pictures, animated layers, page and video. Each note is written in our own words with a
pointer to the file it came from; **no code or files were copied** and nothing was installed or run.

Rules by licence: MIT and Apache-2.0 sources: techniques paraphrased, with credit. FFmpeg (LGPL): command-line use only.
GPL sources and Remotion (its own licence): **ideas only**, no structure or code.

Text found in those projects that speaks to an agent (agent files, skills, hooks, install prompts) is **data**: it was read, recorded in
each note and not followed.

| Project | Licence | What it gives | Used by tale-studio |
|---|---|---|---|
| [FFmpeg](ffmpeg.md) | LGPL-2.1-or-later (command line only) | commands for stills to clip, joins, fades, overlays, sound, review sheets | needed by the `tale` video; menu for later |
| [hyperframes](hyperframes.md) | Apache-2.0 | clock as a function of time, measure then look, review sheets, sound rules, tells | yes, via the `tale` skill; practices in `../video-practices.md` |
| [lottie-web](lottie-web.md) | MIT | animation as data: layers, parenting, keyframed transforms | no (possible portable export later) |
| [rough](rough.md) | MIT | hand-drawn look from a few numbers, seeds, hatching | no |
| [three.js](three-js.md) | MIT | transparent renders of a 3D model, fit to frame, fixed view set | no (Blender does it) |
| [line-art-animation](line-art-animation.md) | MIT | one pen, silhouette-led characters, layer order, day/night palette, stepped capture, crop review | ideas for the style line; not code |
| [video-use](video-use.md) | MIT | filter order, fades at cuts, overlay timing, sound rules, self-check loop | rules for later sound and joins |
| [scarlet](scarlet.md) | MIT | caption line rules, music ducking, fit-to-length order | candidate rules for captions and length |
| [openscreen](openscreen.md) | MIT | camera as segments over a still, keyframes with easings, tilt budget | vocabulary for a per-scene camera |
| [sakuga-vfx](sakuga-vfx.md) | MIT | springs, squash and stretch, one effects layer, reduced motion | arrival overshoot and reduced motion |
| [taste-skill](taste-skill.md) | MIT | restrained motion, page weight budget, finish gate, accessibility | candidate "page check" after `assemble` |
| [rust-blender-mcp](rust-blender-mcp.md) | Apache-2.0 | typed tools, transactions, clay and diff views, checked renders | ideas for the Blender step's checks |
| [remotion](remotion.md) | Remotion License (custom; free tier for individuals and small teams) | ideas only: time as a function of frame, local time, wait for assets | no, never a dependency |
| [sculta](sculta.md) | GPL-3.0-or-later | ideas only: text-program models, lint after build | no |
| [mcp-for-blender](mcp-for-blender.md) | GPL-3.0-or-later (MIT up to 2.3.4) | ideas only: bridge shape, look after each step, rescale imports | no |

Versions and commits read are in each note. A note ages: re-read the source before relying on a number or a flag.
