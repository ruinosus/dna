# A squad's guide: your game's inventory in DNA

> **Moved** to the keepforge plugin (skill `keepforge:dna-games`, `npx @ruinosus/keepforge-dna`); this copy stays until
> DNA 3.0.0. Here the command is `node scripts/build.mjs`, which still checks, finds and draws the matrix.

Every game of the factory has an **inventory**: what it has (mechanics and sets of data), where each lives in the
repository, and how much of it DNA can already say. The squad that owns the game knows it best: it writes its own
game's inventory, in a folder of its own. All of it in DNA, so the factory searches every game in one language.

## 1. Read the game's repository

Open the (private) repository and list what is data and mechanics: the config folders, the tables, the texts, the
flags. A mechanic is what a game designer would call by name: «the 3-beat fishing», «the album», «the captain's
quests», «the save», «the flags». A large set of data (all the items, all the texts) counts as one too.

## 2. Write the Game (one file)

`<game>.game.dna.yaml`, in your game's inventory folder:

```yaml
apiVersion: github.com/ruinosus/keepforge/v1
kind: Game
metadata:
  name: my-game
spec:
  title: My Game
  repo: owner/my-game
  private: true
  state: active           # active | paused | prototype
  squad: my-game-squad
  base: the-kit-used      # optional: the base the game is built on
  data: [src/shared/Config]
```

## 3. Write one Mechanic per mechanic (one file each)

`<mechanic>.mechanic.dna.yaml`, in the same folder. Its text (title, summary, gaps) is in the game's language:

```yaml
apiVersion: github.com/ruinosus/keepforge/v1
kind: Mechanic
metadata:
  name: fish-rarities
spec:
  title: Peixes e raridades
  game: my-game
  area: fishing           # fishing recipe construction gathering combat economy progression npc quest
                          # interface weather map save flags monetization text sound art
  summary: Os peixes por raridade, zona e hora, e a chance de cada um.   # two lines at most
  where: [src/shared/Config/Peixes.luau]                                 # paths from the root of the repository
  entries: 32
  fields: [id, tier, baseWeight, basePrice, zones]
  kind: Fishing           # the DNA Kind that says it; a new Kind: write its name and `proposed: true`
  coverage: partial       # none | partial | complete
  gaps: [a mutação por clima]      # what the Kind does not say; required when partial
  exports: src/shared/Config/Peixes.luau
  owner: my-game-squad
  sharedWith: [other-game]         # other games that use the same mechanic
  source: game            # game | base | tool: whose data it is
  status: proposed        # proposed | approved: are the numbers still (p)?
  extensions:             # the fields an existing Kind needs to say all of it
    - {kind: Fishing, fields: [mutations, zoneHalf]}
```

- **The base's data** (a kit the game is built on, read-only): `source: base` and `readOnly: true`. A change is a
  patch, and the game reads a mirror, which goes in `exports`.
- **A constant in code**, outside the Config: `hardcoded: true`. It is the first thing to move to data.
- **Large or generated**: `volume: "126 flags"` says its size, and `generated: true` says a tool makes it (the art, a
  converter).
- **Never to be covered**: `doNotCover: {reason: …}`, with `coverage: none` and no `kind`. For a tool's output, a
  save schema and **personal data**, such as testers' ids, which never go to DNA. The matrix counts these apart, not
  as a gap.
- **Code or behaviour** (a camera, screens, an AI): `documentOnly: true`, with `coverage: none` and no `kind`.
- **Tables of data** (items, recipes, shops, texts, flags): instead of writing them by hand, import the Config.
  `node scripts/build.mjs --import src/shared/Config/Itens.luau --out <folder> --api github.com/<owner>/v1` writes the
  Kind and the data, and checks the round trip. Then the Mechanic says `kind:` with the Kind the importer wrote.

- **coverage**: `complete` when the Kind says all of it (and then there are no gaps); `partial` says what is missing
  in `gaps`; `none` when it is not written in DNA yet or there is no Kind.
- **No Kind for the mechanic?** Propose one: `kind: Weather`, `proposed: true`, `coverage: none`. The matrix shows
  the proposed Kinds with `*`: the list of what the language needs to gain.
- **Real data stays private.** The inventory says *where* and *how much*. It does not copy the data.
- **Written before DNA 2.13.0** (`kind: Mecanica`, `cobertura`…)? `node scripts/build.mjs <folder> --migrate` rewrites
  the old names in place, file names too.

## 4. Check

```
node scripts/build.mjs <inventory-folder> --check --root my-game=<root of the game's repository>
```

The checker refuses, each error on its line: a game that is not there, a Kind DNA does not know (without
`proposed`), a file of `where` not in the repository, complete coverage with gaps, partial without gaps, an area
outside the list. Fix them and check again.

## 5. See the matrix

```
node scripts/build.mjs <inventory-folder> --matrix [--out <folder>]   # areas and Kinds × games, and the page coverage-matrix.html
node scripts/build.mjs <inventory-folder> --find fishing               # by area, Kind, coverage, game or a text
```

With the whole factory's folder (one subfolder per game), the matrix crosses every game and also checks
`sharedWith`. The page opens offline: the filter searches by text, coverage and game, and a click on a cell shows
that area's mechanics.
