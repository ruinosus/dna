# @ruinosus/keepforge-kinds

> **Moved** to [ruinosus/keepforge](https://github.com/ruinosus/keepforge) (`packages/dna-games/kinds`), which
> publishes it. This copy is **frozen** at 0.7 (DNA 2.13.0's game Kinds): it only serves DNA 2.x's games alias, gets no
> new Kind, and leaves with DNA 3.0.0. The game Kinds that came after live only in keepforge.

The game factory's Kinds for DNA, under its own namespace (`github.com/ruinosus/keepforge/v1`) — a pack outside DNA's
core: the schemas are data, the drawings are the pack's own.

| Kind | What | Drawn as · presented by | Export |
|---|---|---|---|
| `Roundtable` | the minutes of a roundtable between AIs: positions by round, what all agree, facts checked, the owner's decisions | checked (no drawing yet) | its spec |
| `Flow` | the phases of a player's move, each with its time, input and camera, and the phases that follow | phases and arrows · a phase; Mermaid `stateDiagram-v2` | its spec |
| `Quest` | who gives it, the quests before it, its steps (each with the game `event` that counts it and its `filter`) and its reward (`xp`, `shells`, the skill it `teaches`) | a card with the steps · a step; Mermaid `flowchart` | the game's row; `Quest/*` the chain |
| `Fishing` | a game's fishing: rarities and chances, fish by zone and hour, rods, baits and recipes, special areas with their rule, the fishing level | a table by rarity, cards · a rarity | by shape: `all`, `fish-table`, `rods`, `baits`, `mystic-spots`, `level` |
| `Album` | a sticker album: pages by region, stickers numbered by order, hints, rewards, tabs that open later | pages of stickers · a page | the album's pages |
| `Gdd` | a design document: pitch, pillars, loop, systems pointing at the pack's files, open questions | pillars, loop, systems · a system | its spec |
| `Game` | a game of the factory: repository, state, owning squad, base, data folders | a card | its spec |
| `Mechanic` | one mechanic of a game: area, where it lives (`where`), the Kind that says it, coverage, gaps, owner, shared with | a card with its coverage | its spec |

What a schema cannot say is checked too: a Flow's `next` names a phase and every phase is reached; a Fishing's chances
add up to 100, its rods stay under the caps, its milestones rise, every id is there once; an Album's species are each
a sticker once. In a pack: a Quest's `requires` and the fish it asks for, an Album's species and its pages' zones, a
spot's baits and fish, a Gdd's files.

```js
import { use } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
use(keepforge)
```

Since 0.7.0 every name is English; the pack also carries the old names' migration (`renamed`, `migrate`), which
`keepforge-dna --migrate` (dna migrate-names) applies to a folder.
