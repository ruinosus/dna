# rust-blender-mcp

- Source: https://github.com/EL4CTEO/rust-blender-mcp
- Licence: Apache-2.0 (`LICENSE`, read).
- Read: commit `9feab48` (2026-12-07), `Cargo.toml` version `0.5.0`. Files: `README.md` (tools, options, safety flags).
- Mode: techniques paraphrased, with credit. Nothing copied.

## What it is

A server that lets an agent drive a running Blender through typed tools (build, shade, animate, render, look, export) instead of
free Python. It is the same job as the Blender bridge the owner may already use, rewritten for speed and safety.

## Techniques worth keeping

1. **Typed tools before free scripts.** A small set of tools (scene, inspect, look, measure, object, material, uv, bake, animate,
   render, file, undo) means the agent rarely writes Python; scripts remain as an escape hatch.
2. **Every change is a transaction**: one undo step, a diff of the scene in the reply, rollback on failure. A batch of up to a couple
   of hundred calls is all-or-nothing.
3. **Guarded scripting.** Modes: scripts off, guarded (a policy), or full; and a read-only switch that refuses any change or file
   write. A good default for an unattended run is "guarded" or read-only.
4. **The agent can see.** One labelled multi-angle image, a camera view, a wireframe or "clay" (no materials) view, a zoom crop, a
   texture, and a difference between two images. "Clay" and a difference image are the cheapest ways to check that a model is
   consistent between versions.
5. **Render in the background with progress and cancel**, several cameras or saved viewpoints into one folder, every output checked
   before it counts (the file exists, has size, is not blank).
6. **Pin the process.** A flag names which Blender to talk to, so two open instances cannot be confused.
7. **A doctor command** that checks the whole chain, with a panel in Blender showing who is connected.
8. **Factory start-up mode** (no user add-ons) for reproducible renders.

## Pitfalls

- Needs Blender 4.2 or newer and a running Blender; an add-on is installed into Blender by its own installer.
- A young project (0.5.x); its speed numbers are its own benchmark, not verified here.
- Scripting with full permissions can write files and run code: keep it off or guarded.

## How tale-studio uses it

Not used. `scripts/render_views.py` calls Blender in the background with fixed views; items 4 and 5 (a clay and a diff view, checking
outputs) are the ideas worth borrowing for that step's checks. Nothing was installed.

## Instructions aimed at agents in the clone (treated as data, not followed)

The README's install lines (`npm install -g`, `rust-blender-mcp install`, `claude mcp add`) and its built-in prompts steer an agent.
Recorded only; nothing was installed or registered.
