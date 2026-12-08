# Providers

## azure (image generation and edit)

- Keychain items (the same ones the owner's personal image skill reads; this skill never copies their values):
  `azure-openai-image-endpoint` (the base URL, `https`), `azure-openai-image-key`.
- Generation: `POST <endpoint>/images/generations`, JSON `{model, prompt, size, quality, n: 1, output_format: "png"}`, plus
  `background: "transparent"` for a cut-out (the prompt also says so, because the model paints a backdrop when it hears
  "icon" or "sticker"). Header `api-key`. Models tried in order: `gpt-image-2.5-flare`, `gpt-image-2`.
- Edit (to keep the same character): `POST <endpoint>/images/edits`, multipart with the same fields and the reference
  pictures as `image[]`. The prompt numbers each input and gives its role ("Image 1 is the character reference sheet").
  Do not send `input_fidelity` (the new models do not take it).
- **Not known until tried:** whether the owner's deployment accepts edits. The first piece with a reference tries it; a
  400/404/405/415/422 sets `capabilities.edits = false` in `state.json`, the run says the consistency is lower and uses the
  description alone for the rest. Decide then (plan B: generate whole scenes with the character in them, and animate only
  by a slow pan).
- Prices in `providers.mjs` are estimates (medium about US$ 0.01 on the owner's resource; low and high not measured).

## tripo (image to 3D) through the API

- Keychain item `tripo-api-key`. The API balance is separate from the website plan and is bought by the owner.
- `generate <p> --stage models`: for each approved sheet, upload, `image_to_model` (texture off), poll, download the GLB to
  `models/<character>.glb`. The balance is read before (it refuses if it cannot pay) and after; the printed spend is the
  difference. About 15 credits (HD model, no texture), about US$ 0.01 a credit: measured on a first real use.
- `render <p>`: 2D views of each model (front, three-quarter, side, back) with Blender headless (`scripts/render_views.py`,
  transparent background) into `renders/<character>-<view>.png`. In the script, a piece with `"render": "<character>:<view>"`
  uses that view instead of a generated picture. Without Blender in the PATH, render the views through the Blender MCP.
- The HTTP routes follow Tripo's public OpenAPI and have not been run against the real service by this skill's authors:
  the first real run is one model, with the balance read by hand before and after.

## tripo through Claude in Chrome (assisted path, no API balance)

For the agent, when the owner prefers the website plan:

1. Load the Chrome tools (ToolSearch, one call), open `https://www.tripo3d.ai` in a new tab and check that the owner is
   **already signed in**. If not, stop and ask them to sign in themselves. **Never type a password, never automate the
   login, never click Upgrade, purchases or Share.**
2. Copy the approved sheet (`sheets/<character>.png`) to the session's scratchpad (the connector uploads only from there)
   and use `file_upload` on the page's image input ("create from an image").
3. Settings that worked before: HD model, texture off, 20,000 polygons. Read the credit balance on the page before and
   after and report the difference.
4. Wait with a bounded check, export GLB, move it from Downloads into `models/<character>.glb`, then `render`.

## none / local / fake

`local` draws a sky, hills, a sun and a simple figure by code (free; a rough draft that proves the pipeline and the page).
`fake` draws tiny pictures and is for tests. Neither reads a secret or opens a connection.
