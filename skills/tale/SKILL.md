---
name: tale
description: Turns a short DNA file (a Tale, `<name>.tale.dna.yaml`) into a tale told in scenes - one offline page you flip through (arrows, touch, auto) and, on demand, a narrated video with music and voices. A Tale is a cast and scenes (background, layers, characters, lines, music), checked before anything is drawn. It is NOT a user story (Jira, Azure DevOps). Also converts an Atlas into a Tale. Use when someone wants to show a world, a journey, a product story or a game's lore as a picture book or a short video from a text they can edit ("make a picture book from this", "turn this atlas into a video", "check my tale file").
license: MIT
compatibility: The page and the check need Node.js 18 or later and nothing to install. The video needs ffmpeg and hyperframes with GSAP, installed on demand outside the repository (see "The video"). The Atlas converter uses macOS sips.
metadata:
  version: "2.25.0"
---

# Tale: a tale told in scenes

A **Tale** is a DNA Kind (`kind: Tale`, file `<name>.tale.dna.yaml`): a cast and at least two scenes. **It is not a user
story** (the "As a ..., I want ..." item of Jira or Azure DevOps): it is a narrated tale, a short sequence of scenes
with pictures, lines and music. It becomes a **page** and a **video** from the same text.

The fields are in `references/kind.md`; a complete example, with its images and audio, is `examples/beach/`.

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Tale
metadata:
  name: three-islands
spec:
  title: Three Islands
  pitch: "A short trip through three islands."
  cast:
    - {id: fisher, name: Fisher, image: images/fisher.png}
  scenes:
    - {id: beach, title: The Beach, background: images/beach.jpg, alt: "A beach seen from above.", duration: 7,
       lines: [{text: "It all starts on the beach.", by: narrator, at: 0.5}]}
    - {id: hill, title: The Hill, background: images/hill.jpg, alt: "A green hill.", duration: 6}
```

## Make the page

```
node scripts/build.mjs examples/beach/three-islands.tale.dna.yaml --out out        # out/three-islands.html, offline, one file
node scripts/build.mjs my.tale.dna.yaml --check                            # only check: every error at once
npx @ruinosus/dna tale my.tale.dna.yaml --out out                          # the same, from the npm package
```

The checker refuses a cast or scene id twice, a line `by` or a character `cast` that is not in the cast, a line `at`
outside the scene's `duration`, a `next` that is no scene, fewer than two scenes, and a missing image or audio file.
The core (`npx @ruinosus/dna dna-notation my.tale.dna.yaml --check`) checks the same fields with the line of each error.

## The video

`--video` writes a hyperframes composition (`out/video/`); `--render` also renders `out/video/saida.mp4`.
hyperframes and GSAP are **not** part of this skill (GSAP has its own license: read it before you sell the result).
Install them once, outside the repository:

```
npm install --prefix "$HOME/.cache/dna-tale/hyperframes" hyperframes@0.10.21 gsap     # or add --install to build.mjs
```

(`TALE_HYPERFRAMES_DIR` picks another folder.) Always run hyperframes with its telemetry, update check and auto-install
off; the script does it for you, and so should any command you type by hand:

```
HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_NO_AUTO_INSTALL=1
```

The composition uses GSAP **local** (copied beside `index.html`, never loaded from a CDN) and only absolute
`fromTo` tweens with `immediateRender:false`: never `from`, `to` or relative values such as `y:"-=10"`.

Caption timing (fade in 0.5 s, fade out 0.8 s, at least 0.5 s on screen) lives in one place, `CAPTION` in
`scripts/dna-tale.mjs`: the page, the video and the video test all read it.

## Test the result

```
node scripts/test-video.mjs out/video/saida.mp4 --tale my.tale.dna.yaml   # frames at 6 fps; fails if a jump passes 2.0
node scripts/test-page.mjs out/my-tale.html                               # arrows, swipe, buttons, auto, offline, no errors
```

`test-video` ignores the windows the Tale itself declares (a scene coming in, a title, a caption in or out), so a cut
that should not be there is the failure. `test-page` needs the installed hyperframes (it uses its puppeteer) and a
headless Chrome in `~/.cache/puppeteer`.

## An Atlas into a Tale

```
node scripts/atlas-to-tale.mjs mar.atlas.dna.yaml --out out [--art <folder with the Atlas images>] [--bg 960] [--piece 360]
```

Every chapter becomes a scene (`plate` is the `background`, `fold` the `layers`, `cast` the `characters`, the chapter's
`story`, `lesson` and `solved` three lines), with reduced copies of the images; `task`, `stamp` and `short` are not
carried over. Then `build.mjs` on the file it wrote.

Images over a few hundred KB make the page heavy (they are inlined as base64): reduce them first, as the converter does.
