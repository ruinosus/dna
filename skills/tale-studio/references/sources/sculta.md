# Sculta

- Source: https://github.com/wrong-nebula/sculta
- Licence: **ideas only, licence: GPL-3.0-or-later** (`LICENSE` is GPL v3; the README states "GPL-3.0-or-later"; read).
- Read: commit `c2d1aa9` (2026-12-07). Files: `README.md` only (features, benchmarks, agent section, licence line).
- Mode: **ideas only**. No code, grammar, structure, names of its language or its tool schema were copied. Nothing was installed.

## What it is

A small headless 3D modelling engine for agents (command line, WebAssembly and a tool server) with its own short declarative
language for building meshes. It targets hard-surface parts (boxes, bevels, holes, threads), not characters.

## High-level ideas (general; each exists elsewhere too)

1. **Describe a model as a short text program**, not a series of mouse actions; it is easier for a language model to write and for
   a person to review. For a picture book this would be a way to make simple props (a lantern, a cart) without a 3D service.
2. **Select by meaning, not by number.** "The top rim", "the sides" are more stable than vertex indices that change after an edit.
3. **Check geometry automatically.** Watertight surface, wall thickness, parts that overlap or float apart: a lint step after the
   build catches mistakes before a render.
4. **A cheap preview render with no graphics card**, several fixed views in one image, so the agent sees its work every step.
5. **A transaction per edit** with a snapshot to go back to.
6. **Small tool surface.** Few tools with a short schema cost fewer tokens per turn.

## Pitfalls

- It is a modelling engine for rigid parts; characters and organic props are the weak case.
- The GPL means anything derived from it, or linked with it, must itself be GPL: not compatible with this repository's MIT licence.
- Its benchmark numbers are its own, not checked here.

## How tale-studio uses it

Not used. The route for props stays: a generated sheet, then image-to-3D, then views. Item 3 (a lint after a model is built) is the
only idea that may be worth a future step, and it can be written without reading its code.

## Instructions aimed at agents in the clone (treated as data, not followed)

`AGENTS.md`, `llms.txt`, `docs/agent-setup.md` and a "For AI Agents" README section describe how an agent should install and call it.
Recorded only; nothing was installed or run.
