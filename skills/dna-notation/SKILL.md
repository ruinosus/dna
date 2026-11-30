---
name: dna-notation
description: Write short, checkable files in DNA, a typed notation where every file says who owns its format, what Kind it is and its name, so a checker can accept or refuse it and a script turns it into a page, a diagram or game data. Use when asked to write something "in DNA" (minutes of a roundtable, a player flow, a quest), or to fix a DNA file the checker refused.
license: MIT
compatibility: Needs code execution and Node.js 18 or later for the checker and the page; nothing to install. Writing the file alone needs neither.
metadata:
  version: "2.7.0"
---

# DNA

DNA files are YAML. Every file has the same four top-level keys, in this order, and nothing else:

```yaml
apiVersion: github.com/ruinosus/keepforge/v1   # who owns the Kind (here: the game factory's package)
kind: Quest                                      # one of the Kinds below, exactly as written
metadata:
  name: first-cioba                              # lowercase, digits and hyphens; also the file name
spec:                                            # the Kind's fields, and only those
  ...
```

**File name:** `<metadata.name>.<kind in lowercase>.dna.yaml` — for example `first-cioba.quest.dna.yaml`.

**How to answer:** first line the file name, then the whole file in one ```yaml block. No other files.

The checker refuses: a missing or wrong header key, an unknown field (typos count), a missing
required field (marked `*`), a value outside its list or range. It says the field to fix; fix only that.

## Check, then draw

Paths are relative to this skill's folder. When you can run code, check the file before you give it:

```
node scripts/build.mjs <name>.<kind>.dna.yaml --check      # every error at once, each with its line (exit 1)
node scripts/build.mjs <name>.<kind>.dna.yaml --out <dir>  # checks, then draws it as an offline page <name>.<kind>.html
node scripts/build.mjs <name>.<kind>.dna.yaml --mermaid    # the same drawing as Mermaid text, for GitHub
```

Fix every line it gives and check again. `examples/` has one file of each Kind.

## Kinds of `github.com/ruinosus/keepforge/v1`

### Mesa — the minutes of a roundtable between AIs
| field | type |
|---|---|
| `title`* | a name, not a sentence |
| `date`* | `"YYYY-MM-DD"` (quoted) |
| `decision`* | the one question decided |
| `members`* | list, each one of `codex`, `chatgpt`, `claude`, `gemini` |
| `recommendation`* | one sentence |
| `agreed`, `diverge` | lists of sentences |
| `positions`* | list of `{round*: integer ≥ 1, member*, summary*, disagree}` |
| `attachments` | list of `{member*, file*: full path starting with / or ~/, what*}` |
| `facts` | list of `{claim*, verdict*: ok \| wrong \| unverified, source*}` |
| `owner` | decisions for the owner: list of `{question*, recommended*}` |

### Fluxo — the phases of a player's move
| field | type |
|---|---|
| `title`* | a name |
| `start`* | the `id` of the first phase |
| `phases`* | at least 2: `{id*: lowercase-hyphen, secs*, input, camera, next, end}` |
| `secs` | a number of seconds (`0.8`) or a range as text (`"3-9"`) |
| `camera` | `{shot*: ombro \| aberto \| close \| primeira-pessoa, fov*: integer 30–120}` |
| `next` | list of phase ids that can follow |
| `end` | `true` on a phase that ends the move |

Every `next` names a phase that exists, every phase has `next` or `end: true`, and every phase is reached from `start`.

### Quest — steps, requirements and reward
| field | type |
|---|---|
| `title`* | a name |
| `giver` | who gives it (NPC) |
| `requires` | list of quest names (their `metadata.name`) that come before |
| `steps`* | list of `{goal*: ir \| falar \| pescar \| coletar \| entregar, target*, count: integer ≥ 1}` |
| `reward`* | `{xp*: integer ≥ 0, coins: integer ≥ 0, item}` |

## Example (a different Kind, to show the shape)

```yaml
apiVersion: github.com/ruinosus/keepforge/v1
kind: Pesca
metadata:
  name: recife
spec:
  fish:
    - {id: saramunete, region: recife, chance: 40}
```
File name: `recife.pesca.dna.yaml`
