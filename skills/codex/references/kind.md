# Codex: a project book, generated

A Codex does not hold the book's text. It points to where the project keeps it (other Kinds of the pack, or paths) and
adds only what those sources cannot say. The page is made from them, so it is always as true as they are.

| field | type |
|---|---|
| `title`*, `pitch`* | the project's name; the project in one sentence |
| `version`, `date`, `language` | shown on the cover; `date` is `YYYY-MM-DD` (today when absent); `language`: `en` (default) or `pt-BR` (the page's own words) |
| `sources` | `{gdd, atlas, tales: [..], inventory, decisions, config}`: `gdd`, `atlas` and each tale are `Kind/name` (a file of the pack: it must be there, of that Kind) or a path from the Codex's folder; `inventory` and `decisions` are folders; `config` is a YAML file |
| `hide` | section ids to leave out: `vision world beats mechanics economy content tales art screens sound money phases open` (not `cover`) |
| `embedTales` | the tale page inside the book (a frame) instead of a link |
| `claims` | `[{section*, text*, seal*, proof, source}]`: a statement the sources do not hold; `seal: exists` needs `proof` |
| `sheets` | `[{mechanic*, seal, proof, rule, control, image, flag}]`: what the inventory does not say about a Mechanic (`image` is a file of `images`) |
| `content` | `[{id*, state, model, triangles, origin, seal, proof}]`: what the Atlas does not say about a cast member (`state`: `2d-only concept model animated in-game`; a model needs `triangles` and `origin`) |
| `images` | `[{section*, file*, label*, caption*, date, version}]`: `label` is `capture` (needs `date` and `version`) or `concept` |
| `next` | the next steps (section 12) |
| `gaps` | `[{section*, what*}]`: a gap you know of |

`seal` is one of `exists unseen planned unsourced`. The checker refuses: `exists` without `proof`; a capture without date and
version; a claim, picture or gap for a hidden section; a sheet or content entry twice; an `image` that is not in `images`; a
model without triangles and origin; a source `Kind/name` of the wrong Kind (`gdd` is a `Gdd`, `atlas` an `Atlas`, a tale a
`Tale`).

**config** (a YAML file): `economy`, `sound` and `monetization`, each a list of `{name, value, note, when, origin, license, on, seal, proof}`
(only `name` is required; the seal is `unseen` unless the row says otherwise, and `exists` needs a `proof`).

The seals of what the generator derives: Gdd, Atlas and Tale text and every Roundtable decision are `planned`; a Mechanic,
a config row and a Gdd system `building` or `done` are `unseen` (a Mechanic with `status: proposed` is `planned`); an open
question and an unchecked fact are `unsourced`. Only a `proof` written in the Codex makes something `exists`.

The generator is `scripts/build.mjs` (generated from `dev/codex/src`; the Kind is `npm/dna-render/codex.mjs`). The Kind
names no engine and no game: Gdd, Atlas, Tale, Game, Mechanic and Roundtable are the Kinds it reads by name.
