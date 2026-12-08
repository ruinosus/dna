# three.js

- Source: https://github.com/mrdoob/three.js
- Licence: MIT (`LICENSE`, "The MIT License", copyright three.js authors, read).
- Read: commit `b0de39f` (2026-12-07), `package.json` version `0.187.0`. Files: `docs/pages/WebGLRenderer.html`,
  `docs/llms.txt`, `examples/jsm/loaders/` and `examples/jsm/exporters/` (names only).
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

The most used JavaScript library for 3D in the browser: scene, camera, lights, materials, loaders for glTF/GLB and others,
and exporters. For a picture book its role would be "turn an approved 3D model into several 2D views", the job Blender does today.

## Techniques worth keeping

1. **glTF/GLB is the interchange format.** One loader reads it with its materials and, optionally, compressed meshes and
   textures; one exporter writes it back. Models from an image-to-3D service arrive as GLB.
2. **Transparent output.** A renderer can be asked for an alpha channel and a clear colour with zero alpha; with
   premultiplied alpha settled correctly, a render is already a cut-out piece. This is what a "piece" needs.
3. **Read the picture back.** Rendering to a canvas needs the drawing buffer kept (or a read right after the render), then a
   PNG is taken from the canvas. Rendering into an off-screen target avoids a window.
4. **Fit the model to the frame.** Compute the model's bounding box, centre it, and set the camera distance from the box and
   the field of view, so every view of every model has the same margin. An orthographic camera removes perspective when a
   flat, "drawn" look is wanted.
5. **Fixed view set.** Front, three-quarter left and right, back, and a high angle, each with the same light rig (one key, one
   soft fill, an ambient), give the same set for every character: easier to compare for drift.
6. **Toon or flat shading** (a stepped light ramp plus an outline pass) makes 3D read as a drawing; it fits a picture-book style.
7. **Clean up.** Textures, geometries and materials must be disposed by hand when a model is replaced, or memory grows over a
   batch.
8. **Pose an animated model.** Skinned models carry animation clips; a mixer can set a clip to an exact time, which gives a
   key pose per scene (not a playing animation).

## Pitfalls

- A headless browser is needed to render without a screen; GPU-less (software) rendering is slow and its shading differs a
  little from a real GPU, so views from two machines may not match.
- Colour management and tone mapping change the look; fix them once in the project and never per view.
- Large GLB files with huge textures need reducing before they are loaded.
- The library is big; a page that only plays 2D layers should not include it.

## How tale-studio uses it

Not used. The 3D-to-piece step is `scripts/render_views.py` (Blender, fixed views, transparent background). three.js is a
possible second route for machines without Blender (items 2, 4 and 5 describe what it would have to do), but it would add a
browser dependency and is not planned.

## Instructions aimed at agents in the clone (treated as data, not followed)

`AGENTS.md` and `docs/llms.txt` are written for agents (coding rules, an index of documentation). Recorded only; nothing in them
drives tale-studio.
