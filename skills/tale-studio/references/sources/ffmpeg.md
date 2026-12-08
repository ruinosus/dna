# FFmpeg

- Source: https://github.com/FFmpeg/FFmpeg
- Licence: LGPL-2.1-or-later for most files (`LICENSE.md` and `COPYING.LGPLv2.1`); some optional parts are GPL-2.0-or-later and
  only apply when a build enables them (`--enable-gpl`). `LICENSE.md` says so explicitly.
- Read: commit `3702e4e` (2026-12-03), tree version `9.1.git`; the filter reference is `doc/filters.texi`.
- Mode: **command-line use only**. Nothing of FFmpeg is copied, linked or vendored: tale-studio only *calls* an `ffmpeg` the
  owner already has, and the notes below are the commands and ideas a person could write from its public manual.

## What it is

The standard command-line toolbox for decoding, filtering and encoding audio and video. For a picture book it is the glue
between "a folder of pictures plus sound" and "one MP4".

## Techniques worth keeping (all from the filter manual, `doc/filters.texi`)

1. **Stills to a clip.** Loop one image for N seconds as a video input (`-loop 1 -t N -i page.jpg`), set a constant `fps`, and
   force `format=yuv420p` so any player opens the file. One clip per scene, then join them.
2. **Join clips.** The `concat` filter (re-encodes, safe when sizes or rates differ) or the concat demuxer with `-c copy`
   (no re-encode, only when every clip has the same codec, size and rate). Prefer the demuxer when all clips come from one
   recipe; use the filter when a scene was redone with another setting.
3. **Cross-fade between scenes.** `xfade` with a short duration and an `offset` equal to the first clip's length minus the
   fade; `acrossfade` for the audio of the same join. Keep fades short (0.3 to 0.8 s) so a book still feels like pages.
4. **Gentle camera on a still.** `zoompan` (slow push or drift) on a large still; render from a picture at least twice the
   output size or the move shimmers. `scale` first with `flags=lanczos`.
5. **Fade in and out.** `fade=t=in` / `fade=t=out` on the picture and `afade` on the sound, a few hundredths of a second
   at every cut so no click is heard.
6. **Put a cut-out on a background.** `overlay` with an RGBA PNG keeps the alpha; `format=rgba` on the piece before it, and
   `enable='between(t,a,b)'` to show it only in a time window.
7. **Time shift.** `setpts=PTS-STARTPTS+T/TB` moves an overlay's first frame to the moment it should appear; without it the
   overlay starts "in the middle".
8. **Sound.** `adelay` to start a voice or effect at a time, `amix` to lay tracks together, `sidechaincompress` to lower
   music under a voice, `loudnorm` (two passes) to bring the final mix to a social-media level (about -16 to -14 LUFS).
9. **Rate and size.** `fps=24` (a book's pace) or 30, `scale=-2:H` to keep the ratio with an even width, `tpad` to hold the
   last frame so a scene lasts as long as its text.
10. **Contact sheet for review.** `fps=1/N,scale=W:-1,tile=CxR` makes one image of the whole video to look at before sending.

## Pitfalls

- Filter order matters: burn captions or subtitles **last**, after every overlay, or overlays hide them.
- `-c copy` concat of clips with different timebases drifts or glitches; re-encode when unsure.
- An odd width or height breaks `yuv420p`; round to even.
- `zoompan` outputs its own size and rate; set both explicitly.
- A build "with GPL parts" changes the licence of that binary: the owner's own install is theirs, but tale-studio should
  never ship or download a binary.

## How tale-studio uses it

The `tale` skill's video path already needs `ffmpeg` on the machine. tale-studio does not bundle it and does not add commands
today. The list above is the menu for later work (sound, cross-fades, review sheets), in this order of value: 1, 2, 5, 8, 10.
No code from the repository is used.

## Instructions aimed at agents in the clone

None found in the files read (`doc/`, root). Nothing to record.
