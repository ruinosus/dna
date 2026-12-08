---
name: codex
description: Generates a project book (a "bible") as one offline page from what the project already has - a design document (Gdd), an atlas of its world, tales (Tale), an inventory (Game, Mechanic), the minutes of decisions (Roundtable) and a config - instead of a template filled in by hand. A Codex (`<name>.codex.dna.yaml`) is checked first, every statement on the page wears a seal (exists, never seen, planned, no source yet) and a section with nothing to say stays on the page as a gap that names what is missing. Use when someone wants the whole picture of a project in one place that always tells the truth about what is real ("make the bible of this game", "generate the project book from our files", "which parts of this are only planned?").
license: MIT
compatibility: Needs Node.js 18 or later and nothing to install. A tale on the page needs the tale skill next to this one; pictures above 300 KB are shrunk with macOS sips when it is there.
metadata:
  version: "2.26.0"
---

# Codex: the project book, generated

A **Codex** is a DNA Kind (`kind: Codex`, file `<name>.codex.dna.yaml`): the list of where a project keeps what it knows.
The skill reads those files and writes **one page**: 14 sections, light and dark, readable on a phone. Nothing in the
book is typed twice and nothing is "done" without proof: every statement carries a **seal**.

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Codex
metadata:
  name: harbor
spec:
  title: Harbor Lights
  pitch: "A calm evening in a small harbor: light the lamps before the fog comes in."
  sources:
    gdd: Gdd/harbor              # a file of the pack by Kind/name, or a path
    atlas: Atlas/harbor          # (optional) the world and its inhabitants
    tales: [Tale/harbor-evening]
    inventory: ./inventory       # Game and Mechanic files
    decisions: ./decisions       # Roundtable files
    config: ./config.yaml        # economy, sound, monetization
  hide: [money]                  # sections to leave out (the cover stays)
```

## Make the book

```
node scripts/build.mjs examples/harbor/harbor.codex.dna.yaml --out out     # out/harbor.html (+ out/tales/ for each tale)
node scripts/build.mjs my.codex.dna.yaml --check                           # only check the file and read its sources
node scripts/build.mjs --audit out/harbor.html                             # audit a page: seals, labels, no empty section
npx @ruinosus/dna codex my.codex.dna.yaml --out out                        # the same, from the npm package
```

The checker is the core's (`npx @ruinosus/dna dna-notation <folder> --check` checks the Codex with the rest of the pack:
every error with its line, and `Gdd/harbor` must be a Gdd that is there). `--date YYYY-MM-DD` sets the date when the
file has none. Fields: `references/kind.md`.

## The 14 sections (0 to 13)

| # | Section | Comes from |
|---|---|---|
| 0 | Cover | the Codex (title, pitch, version, date) and the count of statements by seal |
| 1 | Vision and pillars | Gdd: pitch, soul, pillars |
| 2 | The world | Atlas: places and their plates |
| 3 | The project in three beats | Gdd: `loop` |
| 4 | Mechanics | one sheet per Mechanic of the inventory, plus `sheets` |
| 5 | Economy and progression | config: `economy` |
| 6 | Content | Atlas: the cast, one sheet each (a 2D sheet beside the 3D picture), plus `content` |
| 7 | Tales | each Tale: its scenes, a link to its page, optionally the page inside the book (`embedTales`) |
| 8 | Art direction | Atlas: look, palette, what to avoid, plus pictures |
| 9 | Screens and controls | `images` of this section, plus `claims` |
| 10 | Sound and music | config: `sound` |
| 11 | Monetization | config: `monetization` (what is on and off) |
| 12 | Phases and what comes next | Gdd: `systems` with their status, plus `next` |
| 13 | Open decisions and risks | Roundtable: decisions numbered D1, D2…, open questions Q1…, unchecked facts R1… |

`hide` leaves a section out (it is listed in the footer as hidden by the author). Hand-written `claims`, `images` and
`gaps` go into the section they name.

## The seals

| Seal | Means | Where it comes from |
|---|---|---|
| `exists` | seen working | only with a `proof` (a hand-written claim, a sheet, a config row) |
| `unseen` | it is in the code or the data, nobody saw it run | a Mechanic, a config row, a system `building` or `done` |
| `planned` | decided, not done | the design document, the atlas, the tales, the decisions, a proposed Mechanic |
| `unsourced` | no source says it yet | an open question, a fact nobody checked |

A statement without a seal is not drawn: the model refuses it, the page maker stops, and `--audit` fails on a page that
has one. `exists` without a `proof` is refused by the Kind, on its line. A picture is labelled **capture** (the project
running; it says its date and version) or **concept** (reference art): never mixed without the label.

## Gaps

A section with nothing to say does not disappear: it shows **Gap: what is missing** (the source that would fill it). A
mechanic sheet names the fields it does not have (rule, control, proof, picture, switch) the same way. `2d-only` is a
state of a character, not a gap. `language: pt-BR` writes the page's own words in Portuguese; the sources keep theirs.

## Pictures

Pictures are inlined (the page is one file, offline): up to 300 KB each; a bigger one is shrunk with `sips` on macOS, and
when that fails it becomes a gap that says so. Files are looked up next to the Codex (`images:`) and, for an Atlas, in
`pagina/art/`, `imagens/`, `images/` or `art/` beside it (`<chapter>-plate`, `cast-<id>`).

## Test

```
node ../../dev/codex/tools/check.mjs      # from the repository: the example, the seals, the gaps, a broken Codex refused
```
