---
name: dna-notation
description: Write short, checkable files in DNA, a typed notation where every file says who owns its format, what Kind it is and its name, so a checker can accept or refuse it and a script turns it into a page, a diagram or data. A team declares its own Kinds in a few lines (or uses a Tabela), packs its files so they are checked against each other, imports any JSON into DNA and exports it back. Use when asked to write something "in DNA", to declare a Kind for a team's records (decisions, risks, a catalog), to turn a JSON into checkable DNA, or to fix a DNA file the checker refused.
license: MIT
compatibility: Needs code execution and Node.js 18 or later for the checker and the page; nothing to install. Writing the file alone needs neither.
metadata:
  version: "2.12.0"
---

# DNA

DNA files are YAML. Every file has the same four top-level keys, in this order, and nothing else:

```yaml
apiVersion: github.com/exemplo/equipe/v1   # who owns the Kind
kind: Decisao                              # the Kind, exactly as it was declared
metadata:
  name: decisoes                           # lowercase, digits and hyphens; also the file name
spec:                                      # the Kind's fields, and only those
  ...
```

**File name:** `<metadata.name>.<kind in lowercase>.dna.yaml` — for example `decisoes.decisao.dna.yaml`.

**How to answer:** first line the file name, then the whole file in one ```yaml block.

The checker refuses: a missing or wrong header key, an unknown field (typos count), a missing required field, a
value outside its list or range, a reference to something that is not there. It says the line to fix; fix only that.

**Quote a sentence** that has `: ` or `, ` in it (`porque: "As mudanças cruzadas eram metade dos PRs"`): left bare,
YAML reads the rest as more keys.

## Check, then draw

Paths are relative to this skill's folder. When you can run code, check the file before you give it:

```
node scripts/build.mjs <file.dna.yaml | folder>… --check   # every error at once, each with its line (exit 1)
node scripts/build.mjs <file.dna.yaml | folder>… --out <dir>  # checks, then draws each file as an offline page
node scripts/build.mjs <file.dna.yaml> --export             # the file as data (JSON), on the screen
```

`examples/` is a small pack: a Kind a team declares (`Decisao`), its data, a `Tabela` of risks and the pack's manifest.

## Declare a Kind — a team's own, with no change to DNA

`<name>.kind.dna.yaml`, in the folder of the files that use it (they are read first):

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Kind
metadata:
  name: decisao
spec:
  title: The team's decision record
  nome: Decisao                        # files of it say kind: Decisao
  dono: github.com/exemplo/equipe/v1   # and apiVersion: this
  campos:
    decisoes:
      tipo: lista
      obrigatorio: true
      chave: id                        # each row's id; other files point at it: ref Decisao.decisoes
      de:
        tipo: objeto
        campos:
          id: id*                      # * = required
          titulo: texto*
          status: enum proposta|aceita|substituida*
          substitui: ref Decisao.decisoes
          impacto: {tipo: inteiro, min: 1, max: 5}
  regras: [{unico: decisoes.titulo}]   # also {soma: list.field, igual: 100}
  exporta: {raiz: decisoes}            # what the export gives: this field (else the whole spec but title)
```

Types: `texto inteiro numero booleano id livre`, `enum a|b`, `ref Kind` · `ref Kind.list` · `ref Tabela/name`,
`lista` (`de`, `chave`, `min`), `objeto` (`campos`), `mapa` (`de`, `chave`), and the values an engine has, under
neutral names: `cor` `vetor2` `vetor3` `medida` `medida2` `faixa` `retangulo` `pose` `opcao` `corNomeada` `gradiente`
`curva` (written `{"$cor": [r, g, b]}`; an engine's target translates them). Long form: `{tipo, obrigatorio, min, max,
descricao}`.

## A Tabela — rows that need no Kind of their own

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Tabela
metadata:
  name: riscos
spec:
  title: Riscos do projeto
  de: Risco                            # what a row is
  colunas:
    id: id*
    risco: texto*
    probabilidade: enum baixa|media|alta*
    impacto: {tipo: inteiro, min: 1, max: 5, obrigatorio: true}
  linhas:
    - {id: r1, risco: O fornecedor atrasa a API, probabilidade: media, impacto: 4}
```

Also `chave` (the column that is a row's id, `id` when there is one), `constantes` (single values exported on top),
`regras` (on `linhas.<column>`), `exporta: {forma: lista | mapa}`.

## A pack: many files that point at each other

A folder of `*.dna.yaml` files is a pack. Give the folder instead of a file and each file is also checked against the
others: a reference names something that is there, a declared Kind's files follow it. An optional `dna-pack.yaml`
names the pack, the Kinds' owners it uses and what it exports:

```yaml
apiVersion: github.com/ruinosus/dna/v1
kind: Pack
metadata:
  name: equipe
spec:
  title: A equipe
  uses: [github.com/exemplo/equipe/v1, github.com/ruinosus/dna/v1]
  exports:
    - {file: Decisao/decisoes, to: decisoes.json, target: json}
    - {file: Tabela/*, to: tabelas.json, target: json}
```

`node scripts/build.mjs <folder> --export [--out <dir>]` writes each export. DNA's own target is `json`; an engine's
target (a game engine's module format) comes in that engine's own package.

## Import any JSON

```
node scripts/build.mjs <data.json>… --import --out <folder> [--api github.com/<owner>/v1]
```

It infers the Kind the data's shape declares (lists with their key, maps, required fields) and writes it with the
data, then exports the data back and compares, value by value: the round trip. Read the Kind it writes, rename what
needs a better name, and turn ids into references.

## Games

The factory's game Kinds (Mesa, Fluxo, Quest, Pesca, Album, Gdd, Jogo, Mecanica, `github.com/ruinosus/keepforge/v1`),
the Roblox target and the games' inventory moved to the **keepforge** plugin: skill `keepforge:dna-jogos`, command
`npx @ruinosus/keepforge-dna`. Until DNA 3.0.0 their files still check here, and `--find` and `--matrix` still run,
each with a word that they moved.
