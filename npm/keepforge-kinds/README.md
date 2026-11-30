# @ruinosus/keepforge-kinds

The game factory's Kinds for DNA, under its own namespace (`github.com/ruinosus/keepforge/v1`) — a pack outside DNA's
core: the schemas are data, the drawings are the pack's own.

| Kind | What | Drawn as |
|---|---|---|
| `Mesa` | the minutes of a roundtable between AIs: positions by round, what all agree, facts checked, the owner's decisions | checked (no drawing yet) |
| `Fluxo` | the phases of a player's move, each with its time, input and camera, and the phases that follow | phases and arrows; Mermaid `stateDiagram-v2` |
| `Quest` | who gives it, the quests before it, its steps and its reward | a card with the steps; Mermaid `flowchart` |

A Fluxo also holds what a schema cannot say: `start` and every `next` name a phase that exists, every phase has `next`
or `end: true`, and every phase is reached from `start`.

```js
import { use } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
use(keepforge)
```
