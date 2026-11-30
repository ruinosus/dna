---
name: dna-notation
description: Write short, checkable files in DNA, a typed notation where every file says who owns its format, what Kind it is and its name, so a checker can accept or refuse it and a script turns it into a page, a diagram or game data. Use when asked to write something "in DNA" (minutes of a roundtable, a player flow, a quest), or to fix a DNA file the checker refused.
license: MIT
compatibility: Needs code execution and Node.js 18 or later for the checker and the page; nothing to install. Writing the file alone needs neither.
metadata:
  version: "2.12.0"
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

**Quote a sentence** that has `: ` or `, ` in it (`recommended: "15 in the test, 25 at launch"`): left bare, YAML
reads the rest as more keys.

## Check, then draw

Paths are relative to this skill's folder. When you can run code, check the file before you give it:

```
node scripts/build.mjs <name>.<kind>.dna.yaml --check      # every error at once, each with its line (exit 1)
node scripts/build.mjs <name>.<kind>.dna.yaml --out <dir>  # checks, then draws it as an offline page <name>.<kind>.html
node scripts/build.mjs <name>.<kind>.dna.yaml --mermaid    # the same drawing as Mermaid text, for GitHub
```

Fix every line it gives and check again. `examples/` has one file of each Kind.

## A pack: many files that point at each other

A folder of `*.dna.yaml` files is a pack. Give the folder instead of a file and each file is also checked against
the others: a quest's `requires` names a quest that is there, an album's species are fish of its Pesca, a page's
zones are where its fish bite, a mystical spot's baits and fish exist, a Gdd's `files` are there.

An optional `dna-pack.yaml` in the folder names the pack, the Kinds' owners it uses and what it exports for the game:

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Pack
metadata:
  name: my-game
spec:
  title: My game
  uses: [github.com/ruinosus/keepforge/v1]
  exports:
    - {file: Pesca/fishing, shape: misticos, to: Config/PescaMisticos.luau, format: luau}
    - {file: Quest/*, to: Config/Quests.luau, format: luau}
```

```
node scripts/build.mjs <folder> --check                     # every file, and what each says of the others
node scripts/build.mjs <folder> --export [--out <dir>]      # writes each export, `to:` from the folder (or --out)
node scripts/build.mjs <file> --export luau|json [--shape s] # one file as the game's data, on the screen
```

`Kind/*` exports every file of the Kind (the quests as the game's chain, each after the ones it requires). Fields only
the engine reads (a localization key, a glow) go under `game:` and are exported as they are.

## A game's data: import it, declare a Kind, or use a Tabela

**Import** a game's data module and get its Kind and its data in DNA, then the round trip — exported back to Luau and
compared with the module, value by value (needs lune; Roblox types such as `Color3` and `Enum` are kept):

```
node scripts/build.mjs <Config.luau>… --import --out <folder> [--api github.com/<owner>/v1]
```

A module runs where the game places it (its Rojo `default.project.json`, else its folders), so a `require` of a
sibling or a shared package resolves. What is not data is left out and told with where — code (a function) and the
engine (`game:GetService…`) — and stays in the game's code (`somenteDocumentar`). A value computed at load (a price
times a rate) comes in as its result. Read the Kind it writes, rename what needs a better name, and turn ids into
references (`ref Item.itens`).

**Declare a Kind** in a pack, with no change to DNA — `<name>.kind.dna.yaml`:

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Kind
metadata:
  name: receita
spec:
  title: The workbench's recipes
  nome: Receita                      # files of it say kind: Receita
  dono: github.com/<owner>/v1        # and apiVersion: this
  campos:
    receitas:
      tipo: lista
      chave: id                      # each row's id; other files point at it: ref Receita.receitas
      obrigatorio: true
      de:
        tipo: objeto
        campos:
          id: id*                    # * = required
          faz: ref Item.itens*       # an id of the list `itens` of an Item file
          custo: {tipo: mapa, de: inteiro, chave: ref Item.itens}
          estacao: enum Bancada|Forja*
          nivel: {tipo: inteiro, min: 1}
  regras: [{unico: receitas.faz}]    # also {soma: list.field, igual: 100}
  exporta: {raiz: receitas}          # what the game reads: this field (else the whole spec but title)
```

Types: `texto inteiro numero booleano id livre`, `enum a|b`, `ref Kind` · `ref Kind.list` · `ref Tabela/name`,
`lista` (`de`, `chave`, `min`), `objeto` (`campos`), `mapa` (`de`, `chave`), and Roblox's `Color3 Vector3 Vector2 UDim
UDim2 NumberRange Rect CFrame BrickColor ColorSequence NumberSequence EnumItem`. Long form: `{tipo, obrigatorio, min,
max, descricao}`.

**A Tabela** (`kind: Tabela`, `apiVersion: github.com/ruinosus/dna/v1`) is for a table that needs no Kind of its own:
`de` (what a row is: Item, Sorteio…), `colunas` (each a type), `linhas`, `chave`, `constantes` (single values exported
on top, a guarantee, a cap), `regras`, `exporta: {forma: lista | mapa}`.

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
| `steps`* | list of `{goal*, target*, count: integer ≥ 1, event, filter}` |
| `goal` | `ir \| falar \| pescar \| coletar \| entregar \| reparar \| derrotar \| minerar \| fisgar \| terminar` |
| `event` | the game event that counts it, as the game names it (`FishCaught`, `NodeDepleted`, `TutorialEnd`) |
| `filter` | only the events whose data holds these values: `{nodeType: IronOre}` (needs `event`) |
| `reward`* | `{xp*: integer ≥ 0, coins, shells: integer ≥ 0, item, teaches: the id of a skill it teaches}` |

### Pesca — a game's fishing: rarities, fish, rods, baits, special areas, the fishing level
Every part is optional but `title`: a file may hold only the areas, whose fish are in another Pesca of the pack.

| field | type |
|---|---|
| `title`* | a name |
| `rarities` | list of `{id*, chance*: percent, resistance: 0–1, color: [r, g, b]}`; the chances add up to 100 |
| `fish` | list of `{id*, rarity*: a rarity's id, weight*: kg, price*: integer, item, zones: [names], hour: day \| night \| any, kind: normal \| fantastic \| extra \| encantado, only: the id of the one area where it bites}` |
| `rods` | list of `{id*, reach*, zone*, luck*, level, recipe}`, at most the `caps: {reach, zone, luck}` |
| `baits` | list of `{id*, boosts*: {fish or item: multiplier}, storm: {…}, level, recipe}` |
| `recipe` | `{station*, cost*: {item: count}, level, makes}` |
| `areas` | list of `{id*, center*: {x, z}, radius*, type: mistico \| recife \| zona, name, level, boost, pity, when, pool: [fish ids], unlock: {albumComplete, level}}` |
| `when` | `{hour, weathers: [clear \| fog \| storm \| warning], afterStorm: true, baits: [bait ids] or crafted: true}` |
| `level` | `{max*, milestones*: [1, …] rising, xpByRarity: one per rarity, unlocks: {rod, bait or area id: level}}` |
| `game` | fields only the engine reads, exported as they are (also on an area) |

### Album — a sticker album: one page per region, a sticker per species
| field | type |
|---|---|
| `title`* | a name |
| `pesca` | the `metadata.name` of the Pesca its species come from |
| `pageSize` | how many stickers a page holds |
| `hints` | which hints a sticker gives: `[zone, hour, bait]` |
| `pages`* | list of `{id*, species*: [fish ids], title, zones: [names], reward: {title}}`; the sticker numbers (#01…) are the order |
| `locked` | tabs that open later: `{id*, unlock*: {albumComplete: true, level}, title, species, slots}` |

### Gdd — a game design document
| field | type |
|---|---|
| `title`*, `pitch`* | a name, and the game in one sentence |
| `soul` | where the game comes from |
| `pillars`* | list of sentences |
| `loop` | the moves the player repeats, at least 2 |
| `systems` | list of `{id*, name*, status*: idea \| planned \| building \| done, files: ["<Kind>/<metadata.name>"]}` |
| `open` | list of `{question*, recommended*}` |

### Jogo and Mecanica — the inventory of a game, written by the squad that owns it
The factory searches every game in one language: each game is a `Jogo`, and each of its mechanics (or sets of data)
is one `Mecanica` file saying where it lives, which Kind says it and how much. Step by step for a squad:
`references/inventario.md`.

| Jogo field | type |
|---|---|
| `title`*, `repo`*, `squad`* | the game's name, its repository (`owner/name`), the squad that owns it |
| `state`* | `ativo \| pausado \| prototipo` |
| `private`, `base`, `data` | the repository is private; what it is built on; its data folders |

| Mecanica field | type |
|---|---|
| `title`*, `jogo`* | a name; the `metadata.name` of its Jogo |
| `area`* | `pesca receita construcao coleta combate economia progressao npc quest interface clima mapa save flags monetizacao texto som arte` |
| `resumo`* | two lines at most |
| `onde`* | the files, from the root of the game's repository (checked with `--root <jogo>=<folder>`) |
| `kind`*, `proposto` | the DNA Kind that says it; `proposto: true` for a Kind that does not exist yet |
| `cobertura`* | `nenhuma \| parcial \| completa`; `parcial` lists its `lacunas`, `completa` has none |
| `entradas`, `campos`, `lacunas`, `exporta`, `dono`, `compartilhada` | how many entries; main fields; what the Kind does not say; the file it exports; the owning squad; the other games that share it |
| `fonte`, `somenteLeitura` | whose data: `jogo \| base \| ferramenta`; the game cannot change it (a base's: a change is a patch, the game reads a mirror) |
| `status` | `proposta \| aprovado`: its numbers are a proposal or approved |
| `hardcoded` | constants in code, outside the data: to move to data first |
| `volume`, `gerado` | its size in words (`"126 flags"`); made by a tool (DNA would read it, or become its source) |
| `naoCobrir` | `{motivo*}`: never to be covered (a tool's output, a save schema, personal data); then `cobertura: nenhuma` and no `kind` |
| `somenteDocumentar` | code or behaviour (a camera, a screen, an AI): documented, never data; `cobertura: nenhuma` and no `kind` |
| `extensoes` | the fields an existing Kind needs to say it: `[{kind*, campos*: [...]}]` |

A Mecanica's name is unique inside its game. Across games:

```
npx @ruinosus/dna find <text | area | Kind | coverage> <folder…>   # the mechanics that have it
npx @ruinosus/dna matrix <folder…> [--out <dir>]                   # areas and Kinds × games, and coverage-matrix.html
```

## Example

```yaml
apiVersion: github.com/ruinosus/keepforge/v1
kind: Pesca
metadata:
  name: recife
spec:
  title: Recife
  rarities:
    - {id: common, chance: 90}
    - {id: rare, chance: 10}
  fish:
    - {id: saramunete, rarity: common, weight: 0.4, price: 6, zones: [Reef]}
    - {id: cioba, rarity: rare, weight: 3, price: 25, zones: [Reef], hour: night}
```
File name: `recife.pesca.dna.yaml`
