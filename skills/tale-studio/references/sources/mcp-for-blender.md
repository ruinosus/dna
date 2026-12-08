# MCP for Blender

- Source: https://github.com/ahujasid/mcp-for-blender
- Licence: **ideas only, licence: GPL-3.0-or-later** from version 2.4.0 on (`LICENSE`; the README says "GNU General Public License
  v3.0 or later"). Versions up to 2.3.4 (commit `6105436`) were MIT (`LICENSE-MIT`), but the clone read is the GPL state.
- Read: commit `69efd71` (2026-12-04). Files: `README.md` (quickstart, tools, telemetry control, licence), `TERMS_AND_CONDITIONS.md`
  (title only).
- Mode: **ideas only**. No code and no structure copied; nothing installed (its quickstart pipes a downloaded script to a shell).

## What it is

A bridge that lets an agent control a running Blender: it runs Python in Blender over a local socket, takes screenshots of the
viewport, and can fetch models from asset libraries or generate a model or an image through paid services.

## High-level ideas (general; each exists in other bridges)

1. **A socket bridge between an agent server and an add-on** inside the 3D tool is the usual shape: commands are small JSON
   objects with a type and parameters.
2. **Let the agent look after each step**: a rendered or viewport image comes back so the next step can correct the last.
3. **Search then import** from free asset libraries, and always **rescale to a stated bounding box**, because imports arrive at
   arbitrary scale.
4. **A generated model is one object**, never a scene: assemble a scene from parts.
5. **Paid generation is separate and visible** (credits). tale-studio keeps the same separation: plan, ceiling, confirmation.

## Pitfalls

- It runs arbitrary Python inside the owner's Blender and has optional data collection with its own terms (opt-in; there are
  commands to disable it). Treat as a trust decision, not a note.
- Its recommended install is a remote script run by a shell; never do that unreviewed.
- GPL: do not copy, port or link; the MIT history does not apply to the current clone.

## How tale-studio uses it

Not used. The Blender step is `scripts/render_views.py`, a plain background run with fixed views. Ideas 2 and 3 are already part of
how views and scale are checked.

## Instructions aimed at agents in the clone (treated as data, not followed)

The README's install commands, MCP client configuration and tool descriptions are written for agents and clients; there is also a
`disable_telemetry` / `record_trajectory_feedback` tool pair. Recorded only; nothing was run.
