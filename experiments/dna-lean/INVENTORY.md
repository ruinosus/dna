# Inventory: how many of today's rules fit `dna-expr/0`?

Question from the roundtable (item 5): of the checks that live as code inside the Kinds, how many could be written in the small language of this pilot (natural numbers, named variables, `add`, truncated `sub`, `le`, `eq`)? If fewer than 60%, the grammar has to change before any `rules:` field reaches the core.

Scope: every rule in `npm/keepforge-kinds/*.mjs` (Fishing, Album, Flow, Quest, Inventory/Mechanic), counted **by hand** from the source on 09/12/2026. One line per `e.push` rule; `unique(...)` counts once per collection. The margin is a few rules either way. The engines under `dev/*` (TypeScript checks of the explainer, way and review engines) were **not** counted.

Classes: **now** = fits `dna-expr/0` as it is. **ext** = fits with one small extension (indexed access, `forall`, `sum`, `length`). **no** = needs something else (ids and references between collections, uniqueness, strings, enums, presence of a field, graph reachability).

| Kind | Rules | now | ext | no | What blocks the «no» ones |
|---|---:|---:|---:|---:|---|
| Fishing | 16 | 0 | 8 | 8 | references (`rarity`, `only`, pool, baits, unlock keys), unique ids, exclusive fields |
| Album | 6 | 0 | 2 | 4 | unique species and page ids, «unlock says nothing», zones overlap |
| Flow | 4 | 0 | 0 | 4 | references (`start`, `next`), «has next or end», reachability in a graph |
| Quest | 1 | 0 | 0 | 1 | presence of a field |
| Inventory (Mechanic) | 13 | 0 | 0 | 13 | enums, string length, presence, references to Kinds and games |
| **Total** | **40** | **0 (0%)** | **10 (25%)** | **30 (75%)** | |

## Reading

- **0% fit as the pilot grammar stands. The grammar must change** before it can carry today's rules. The pilot grammar is enough for what it was built for (arithmetic of a transition, like the shell purchase), not for the checker rules the Kinds have.
- Adding `forall`, `sum`, `length` and list indexing would reach **25%**. The rest (75%) is about **references between files, uniqueness, enums/strings and graph reachability**; a rule language that wants them needs those as first-class operators (`ref`, `unique`, `in`, `reachable`), which is what the CEL-style proposals of Claude and Gemini sketched.
- The two classes of rule are different jobs: **checker rules** (structure of a pack, today's code) and **transition properties** (what the pilot proves). The pilot does not argue that checker rules should become formal proofs. It shows one transition property end to end.
- Not covered: the rules of the TypeScript engines in `dev/*`.
