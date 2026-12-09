---
name: dna-notation
description: Write short, checkable files in DNA, a typed notation where every file says who owns its format, what Kind it is and its name, so a checker can accept or refuse it and a script turns it into a page, a diagram or data. A team declares its own Kinds in a few lines (or uses a Table), packs its files so they are checked against each other, imports any JSON into DNA and exports it back. Use when asked to write something "in DNA", to declare a Kind for a team's records (decisions, risks, a catalog), to turn a JSON into checkable DNA, or to fix a DNA file the checker refused.
license: MIT
compatibility: Needs code execution and Node.js 18 or later for the checker and the page; nothing to install. Writing the file alone needs neither.
metadata:
  version: "2.27.0"
---

# DNA

DNA files are YAML. Every file has the same four top-level keys, in this order, and nothing else:

```yaml
apiVersion: github.com/example/team/v1     # who owns the Kind
kind: Decision                             # the Kind, exactly as it was declared
metadata:
  name: decisions                          # lowercase, digits and hyphens; also the file name
spec:                                      # the Kind's fields, and only those
  ...
```

**File name:** `<metadata.name>.<kind in lowercase>.dna.yaml` — for example `decisions.decision.dna.yaml`; a Kind of
several words puts a hyphen between them (`RiskReview` → `q4.risk-review.dna.yaml`).

**How to answer:** first line the file name, then the whole file in one ```yaml block.

The checker refuses: a missing or wrong header key, an unknown field (typos count), a missing required field, a
value outside its list or range, a reference to something that is not there. It says the line to fix; fix only that.

**Quote a sentence** that has `: ` or `, ` in it (`why: "Changes across repositories were half of the pull requests"`):
left bare, YAML reads the rest as more keys.

DNA's names are English. The text a file holds (titles, rows, notes) stays in its team's language.

## Check, then draw

Paths are relative to this skill's folder. When you can run code, check the file before you give it:

```
node scripts/build.mjs <file.dna.yaml | folder>… --check   # every error at once, each with its line (exit 1)
node scripts/build.mjs <file.dna.yaml | folder>… --out <dir>  # checks, then draws each file as an offline page
node scripts/build.mjs <file.dna.yaml> --export             # the file as data (JSON), on the screen
```

`examples/` is a small pack: a Kind a team declares (`Decision`), its data, a `Table` of risks and the pack's manifest.

## Declare a Kind — a team's own, with no change to DNA

`<name>.kind.dna.yaml`, in the folder of the files that use it (they are read first):

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Kind
metadata:
  name: decision
spec:
  title: The team's decision record
  name: Decision                       # files of it say kind: Decision
  owner: github.com/example/team/v1    # and apiVersion: this
  fields:
    decisions:
      type: list
      required: true
      key: id                          # each row's id; other files point at it: ref Decision.decisions
      of:
        type: object
        fields:
          id: id*                      # * = required
          title: text*
          status: enum proposed|accepted|superseded*
          supersedes: ref Decision.decisions
          impact: {type: integer, min: 1, max: 5}
          effort: {type: number, unit: h}               # shown as 4 h; not converted
          reversible: {type: enum, values: {yes: undone in a day, no: a one-way door}}
          follows: ref .decisions                       # a decision of this same file
  rules: [{unique: decisions.title}]   # also {sum: list.field, equals: 100}
  export: {root: decisions}            # what the export gives: this field (else the whole spec but title)
```

Types: `text integer number boolean id any`, `enum a|b`, `ref Kind` · `ref Kind.list` · `ref Kind/name.list` ·
`ref .list` (this file's list) · `ref Table/name`, `list` (`of`, `key`, `min`, `max`), `object` (`fields`), `map` (`of`,
`key`), and the values an engine has, under neutral names: `color` `vector2` `vector3` `measure` `measure2` `range`
`rect` `pose` `option` `namedColor` `gradient` `curve` (written `{"$color": [r, g, b]}`; an engine's target translates
them). Long form: `{type, required, min, max, description}`; a number or an integer may say its `unit` (`deg`, `s`,
`%`: shown beside the value and in its errors, never converted); an enum may say what each value means, `values:
{value: meaning}` — the error and the page show the meaning, and whoever reads the file knows what to write.

A ref finds the id in the pack: `ref Kind.list` takes any file of that Kind, and an id two of them hold is refused —
name the file (`ref Rig/r15.joints`) or, for the same file, write `ref .list`. Only a list with a `key` (or a map) at a
Kind's top gives its ids. A name that is another Kind's file is told so (`there is a Clip named "cast"`).

## A Table — rows that need no Kind of their own

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Table
metadata:
  name: risks
spec:
  title: Project risks
  of: Risk                             # what a row is
  columns:
    id: id*
    risk: text*
    likelihood: enum low|medium|high*
    impact: {type: integer, min: 1, max: 5, required: true}
  rows:
    - {id: r1, risk: The vendor delays the API, likelihood: medium, impact: 4}
```

Also `key` (the column that is a row's id, `id` when there is one), `constants` (single values exported on top),
`rules` (on `rows.<column>`), `export: {as: list | map}`. As a map, `keys: [lang, key]` files each row under those columns
in order and `value: text` makes the value that column: a map of flags `{darkMode: true}` is `keys: [key], value: value`;
texts by language `{pt: {hi: oi}}` are `keys: [lang, key], value: text`. `export.comments` and `export.types`
(`{field: text}`, a path a.b of the exported data), `export.header`, `export.order: source | alpha` and `export.name` go to a
target that can write them (a comment line, a type annotation, the file's top, a named local); a declared Kind's export takes
them too. A column `ref Table/<name>` points at another Table's rows.

**The code holds it.** `code: {root: <name>, files: [paths]}` and a column `{type: id, inCode: true}`: each value
(a flag, a key) must be in one of those files; a row marked `proposed: true` (a `proposed: boolean` column) is not
in the code yet and is not looked for. It is checked when the root is given:
`node scripts/build.mjs <folder> --check --root <name>=<the repository>`.

## A pack: many files that point at each other

A folder of `*.dna.yaml` files is a pack. Give the folder instead of a file and each file is also checked against the
others: a reference names something that is there, a declared Kind's files follow it. An optional `dna-pack.yaml`
names the pack, the Kinds' owners it uses and what it exports:

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Pack
metadata:
  name: team
spec:
  title: The team
  uses: [github.com/example/team/v1, github.com/ruinosus/dna/v1]
  exports:
    - {file: Decision/decisions, to: decisions.json, target: json}
    - {file: Table/*, to: tables.json, target: json}
```

**Another team's folder.** When a file points at one that lives in another folder (a team's items at a Game kept
elsewhere), give that folder with `--with`: its files are read so the references find them, and only the folder you
check is reported (a file refused there is its team's):
`node scripts/build.mjs <my folder> --check --with <their folder> [--with <another>]`.

`node scripts/build.mjs <folder> --export [--out <dir>]` writes each export. DNA's own target is `json`; an engine's
target (a game engine's module format) comes in that engine's own package.

## Import any JSON

```
node scripts/build.mjs <data.json>… --import --out <folder> [--api github.com/<owner>/v1]
```

It infers the Kind the data's shape declares (lists with their key, maps, required fields) and writes it with the
data, then exports the data back and compares, value by value: the round trip. Read the Kind it writes, rename what
needs a better name, and turn ids into references.

## A Method — how to make something with a tool

`<name>.method.dna.yaml` (`kind: Method`, `apiVersion: github.com/ruinosus/dna/v1`): so another team can do it again
without asking. `title`, `makes`, `tool: {service, model, route}`, `needs`, `params`, `promptTemplate`, `prompts: {worked,
failed}`, `inputs`, `outputs`, `steps`, `script: {file, language, included}`, `cost: {perItem, currency, cap: {items, total}}`,
`key: {where: keychain | env | secret-store | none, name}` (its NAME, never its value), `license: {scope, confirmedBy}`,
`pitfalls`, `verify`, `platforms`, `notIncluded`, `testedBy: {who, when}`, `version`. A method that costs money needs a
total cap; a script that does not travel is named in `notIncluded`.

## A WorkItem — a piece of work with a state

`<name>.workitem.dna.yaml` (`kind: WorkItem`): a ticket, a story, a task or a bug. Where an issue tracker is the source of
truth it stays so; the WorkItem holds what the tracker does not check. `title`, `type: ticket | story | task | bug`,
`status: new | ready | doing | blocked | done | dropped`, `from`, `owner`, `target`, `happened`, `workaround`, `proposal`,
`evidence`, `acceptance: [{text, met}]`, `links: [{rel: blocks | blockedBy | dup | relates, to}]`, `history: [{status, when}]`,
`severity` 1–3, `value` and `effort` 1–5. A ticket needs evidence; a bug says what happened; ready, doing and done need a
criterion, done needs them all met; a duplicate is dropped. In a pack: a link names an item that is there (a URL or #123
is outside), a `blocks` loop is refused, and the history's moves are checked (new → ready → doing → done…).

## A Tale: a tale told in scenes

`<name>.tale.dna.yaml` (`kind: Tale`): a `title`, a `pitch`, a `style` (`look`, `palette`, `avoid`), a `cast` (`id`, `name`,
`image`) and at least two `scenes` (`id`, `title`, `background`, `alt`, `duration`, `transition: turn | fade | slide`,
`layers`, `characters`, `lines: [{text, by, at}]`, `music`, `next`). **It is not a user story** (Jira, Azure DevOps): it
is a narrated tale. The `tale` skill turns it into a page and a video.

## A Codex: a project book, generated

`<name>.codex.dna.yaml` (`kind: Codex`): a `title`, a `pitch` and `sources` that point to other files of the pack
(`gdd: Gdd/<name>`, `atlas: Atlas/<name>`, `tales: [Tale/<name>]`, or paths; `inventory`, `decisions` and `config` are
paths), `hide` to leave a section out, and what the sources cannot say: `claims`, `sheets`, `content`, `images`, `next`,
`gaps`. Every statement has a `seal` (`exists`, `unseen`, `planned`, `unsourced`; `exists` needs a `proof`) and a capture
says its date and version. The `codex` skill turns it into one page of 14 sections where a gap stays in the open.

**No key or token in any file.** The checker refuses, in every Kind, a value shaped like one (`sk-…`, `Bearer …`, `ghp_…`,
a private key…): name where it lives instead. A long hexadecimal id (a commit's) is not taken for one.

**A Kind's JSON Schema**, for a validator or an AI outside DNA (the rules between fields stay in DNA):
```
node scripts/build.mjs --schema Method            # or any Kind; --schema <Kind> <folder> for a Kind the folder declares
```

## Files written before 2.13.0

Before 2.13.0 DNA's names were Portuguese (`Tabela`, `campos`, `tipo: lista`, `$cor`…). The checker refuses them and
says so; one command rewrites a folder in place, comments and layout kept, file names too (a second run changes
nothing):

```
node scripts/build.mjs <folder | file>… --migrate         # also: npx @ruinosus/dna migrate-names <folder>
```

## Games

The factory's game Kinds (Roundtable, Flow, Quest, Fishing, Album, Gdd, Game, Mechanic,
`github.com/ruinosus/keepforge/v1`), the Roblox target and the games' inventory moved to the **keepforge** plugin:
skill `keepforge:dna-games`, command `npx @ruinosus/keepforge-dna`. Until DNA 3.0.0 their files still check here, and
`--find` and `--matrix` still run, each with a word that they moved.
