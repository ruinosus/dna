// dna-notation's command (bundled into skills/dna-notation/scripts/build.mjs by tools/assets.mjs; nothing to install):
//
//   node scripts/build.mjs <file.dna.yaml | pack folder>… --check   every error at once, each with its file and line (exit 1);
//                                                                   a folder is a pack: its files are also checked against
//                                                                   each other (an album's species are fish of the Pesca…)
//   node scripts/build.mjs <file | folder>… [--out dir]             checks, then draws each file as an offline page <name>.<kind>.html
//   node scripts/build.mjs <file.dna.yaml> --mermaid                the same drawing as Mermaid text, for GitHub
//   node scripts/build.mjs <file.dna.yaml> --export luau|json [--shape s]  the file as the game's data, on the screen
//                                                                   (a shape picks one of the game's modules: Pesca --shape misticos)
//   node scripts/build.mjs <pack folder> --export [--out dir]       writes the exports dna-pack.yaml lists (to: is from the pack's folder, or --out)
//   … --root <jogo>=<folder>                                       a game's repository: each Mecanica's `onde` files are checked there
//   node scripts/build.mjs <folder>… --find <text|area|kind|coverage>   the mechanics (Mecanica) that have it, across the packs
//   node scripts/build.mjs <folder>… --matrix [--out dir]           areas and Kinds by game, each cell its coverage; and the page coverage-matrix.html
//   node scripts/build.mjs <Config.luau>… --import [--out dir] [--api github.com/<owner>/v1] [--kind Name] [--name name]
//                                                                   a game's data module into DNA: the Kind it declares and its data,
//                                                                   then the round trip (export, compare with the module: the same data?)
// A file's folder may declare Kinds (<name>.kind.dna.yaml, kind: Kind): they are read first.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { check, checkPack, css, declare, esc, exportDoc, exportPack, known, PACK_FILE, render, toMermaid, use, version } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
import { names, toDna } from './import.mjs'
import { find, matrix, matrixPage, matrixText, rows } from './inventory.mjs'
import { diff, diffText, readData, readModule } from './lune.mjs'

use(keepforge)
const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const value = (f) => (args.includes(f) && !String(args[args.indexOf(f) + 1] ?? '--').startsWith('--') ? args[args.indexOf(f) + 1] : undefined)
const out = value('--out')
const format = ['luau', 'json'].includes(value('--export')) ? value('--export') : undefined
const query = value('--find')
// --root <jogo>=<folder>, as many as there are games
const roots = Object.fromEntries(args.flatMap((a, i) => (args[i - 1] === '--root' && a.includes('=') ? [[a.slice(0, a.indexOf('=')), resolve(a.slice(a.indexOf('=') + 1))]] : [])))
const exists = (root, file) => (roots[root] ? existsSync(join(roots[root], file)) : undefined)
const inventory = flag('--matrix') || query !== undefined
const targets = args.filter((a, i) => !a.startsWith('--') && !['--out', '--shape', '--root', '--find', '--api', '--kind', '--name'].includes(args[i - 1]) && !(args[i - 1] === '--export' && a === format))
if (!targets.length) {
  console.error('usage: node scripts/build.mjs <name>.<kind>.dna.yaml | <pack folder>… [--check | --mermaid | --export [luau|json] | --out <folder>]')
  process.exit(1)
}

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? (f === 'node_modules' || f.startsWith('.') ? [] : walk(join(d, f))) : [join(d, f)]))
let bad = 0
const everything = []
const taken = new Set() // the names the importer gave in this run
const page = (doc, text, to) => {
  mkdirSync(dirname(to), { recursive: true })
  writeFileSync(to, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.spec.title ?? doc.metadata.name)}</title>
<meta name="generator" content="dna-render ${version}">
<style>:root{color-scheme:light dark}body{margin:0;padding:24px 16px;background:light-dark(#fff,#0b1a2c);color:light-dark(#0b1a2c,#e8f1fb)}main{max-width:1100px;margin:0 auto}${css}</style>
</head><body><main>${render(text).html}</main></body></html>
`)
}

for (const target of targets) {
  if (!existsSync(target)) { console.error(`✗ ${target}: no such file or folder`); bad++; continue }
  if (flag('--import')) {
    // a game's data module -> the Kind it declares + its data; then export it and compare with the module
    let mod
    try { mod = readModule(target) } catch (e) { console.log(`✗ ${target}: ${e.message}`); bad++; continue }
    const data = mod.value
    if (data === null || data === undefined || typeof data !== 'object') { console.log(`✗ ${target}: it returns ${data === null || data === undefined ? 'nothing' : `a ${typeof data}`}, not a table of data`); bad++; continue }
    // a name already taken — a Kind DNA has (Pesca), or a module of the same name in another folder — gets more of a name
    let n = names(target)
    if (taken.has(n.name)) n = names(`${basename(dirname(target))}-${basename(target)}`)
    if (known().includes(n.kindName) && !taken.has(`kind:${n.kindName}`)) n = { ...n, kindName: `${n.kindName}Config` }
    taken.add(n.name); taken.add(`kind:${n.kindName}`)
    const name = value('--name') ?? n.name, kindName = value('--kind') ?? n.kindName
    const api = value('--api') ?? 'github.com/ruinosus/jogo/v1'
    const dna = toDna(data, { name, kindName, api, source: basename(target), code: mod.code, engine: mod.engine })
    const dir = out ?? '.', kindFile = join(dir, `${name}.kind.dna.yaml`), dataFile = join(dir, `${name}.${kindName.toLowerCase()}.dna.yaml`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(kindFile, dna.kind)
    writeFileSync(dataFile, dna.data)
    const d = declare(dna.kind, { file: kindFile })
    const c = d.errors.length ? d : check(dna.data, { file: dataFile })
    for (const e of c.errors) console.log(`✗ ${d.errors.length ? kindFile : dataFile}:${e.line}  ${e.msg}`)
    if (c.errors.length) { bad++; continue }
    const back = join(mkdtempSync(join(tmpdir(), 'dna-roundtrip-')), `${kindName}.luau`)
    let r
    // one module that cannot come back is told, and the others still go
    try { writeFileSync(back, exportDoc(dna.data, { format: 'luau', file: dataFile }).text); r = diff(readData(back), data) } catch (e) { console.log(`✗ ${target}: the way back failed: ${e.message}`); bad++; continue }
    console.log(`✓ ${target} → ${kindFile} (the Kind ${kindName}) + ${dataFile}`)
    console.log(`  round trip (import, export to Luau, compare with ${basename(target)}): ${diffText(r).split('\n').pop()}`)
    const apart = [...mod.code.map((p) => `code ${p || '(the module)'}`), ...mod.engine.map((p) => `engine ${p || '(the module)'}`)]
    if (apart.length) console.log(`  left out, not data (somenteDocumentar): ${apart.slice(0, 8).join(', ')}${apart.length > 8 ? ` and ${apart.length - 8} more` : ''}`)
    if (r.diffs.length) { console.log(diffText(r)); bad++ }
    continue
  }
  if (statSync(target).isDirectory()) {
    // a pack: every *.dna.yaml under it, and its dna-pack.yaml
    const paths = walk(target).filter((f) => f.endsWith('.dna.yaml') || basename(f) === PACK_FILE).sort()
    const sources = paths.map((f) => ({ file: relative(target, f) || basename(f), text: readFileSync(f, 'utf8') }))
    const { files, errors, manifest } = checkPack(sources, { exists })
    for (const e of errors) console.log(`✗ ${join(target, e.file)}:${e.line}  ${e.msg}`)
    if (errors.length) { bad++; continue }
    const count = files.filter((f) => f.kind !== 'Pack').length
    console.log(`✓ ${target}: ${count} file${count === 1 ? '' : 's'}${manifest ? ` of the pack ${manifest.metadata.name}` : ''} (${[...new Set(files.map((f) => f.kind))].filter((k) => k !== 'Pack').join(', ')}), each checked and checked against the others`)
    if (inventory) { everything.push(...files.map((f) => ({ ...f, file: join(target, f.file) }))); continue }
    if (flag('--check') || flag('--mermaid')) continue
    if (flag('--export')) {
      if (!manifest?.spec.exports?.length) { console.log(`✗ ${target}: ${PACK_FILE} lists no exports`); bad++; continue }
      for (const x of manifest.spec.exports) {
        const to = join(out ?? target, x.to)
        mkdirSync(dirname(to), { recursive: true })
        writeFileSync(to, exportPack(files, x).text)
        console.log(`✓ ${x.file}${x.shape ? ` (${x.shape})` : ''} → ${to} (${x.format})`)
      }
      continue
    }
    for (const f of files.filter((g) => g.kind !== 'Pack')) {
      const to = join(out ?? '.', basename(f.file).replace(/\.dna\.yaml$/, '.html'))
      page(f.doc, sources.find((s) => s.file === f.file).text, to)
      console.log(`  ${f.file} → ${to}`)
    }
    continue
  }
  const text = readFileSync(target, 'utf8')
  // the Kinds its folder declares, first
  for (const k of readdirSync(dirname(target)).filter((f) => f.endsWith('.kind.dna.yaml'))) declare(readFileSync(join(dirname(target), k), 'utf8'), { file: k })
  const { doc, errors } = check(text, { file: target })
  for (const e of errors) console.log(`✗ ${target}:${e.line}  ${e.msg}`)
  if (errors.length) { bad++; continue }
  if (flag('--mermaid')) { console.log(toMermaid(text) ?? `(${doc.kind} has no Mermaid)`); continue }
  if (flag('--export')) { process.stdout.write(exportDoc(text, { format: format ?? 'json', file: target, shape: value('--shape') }).text); continue }
  if (flag('--check')) { console.log(`✓ ${target}: ${doc.kind} ${doc.metadata.name}`); continue }
  const to = join(out ?? '.', basename(target).replace(/\.dna\.yaml$/, '.html'))
  page(doc, text, to)
  console.log(`✓ ${target}: ${doc.kind} ${doc.metadata.name} → ${to}`)
}
if (inventory && !bad) {
  const { games, rows: list } = rows(everything)
  if (query !== undefined) {
    const hits = find(list, query)
    for (const r of hits) console.log(`${r.jogo} · ${r.area} · ${r.kind}${r.proposto ? '*' : ''} · ${r.cobertura} · ${r.title}  (${r.file})${r.lacunas?.length ? `\n    gaps: ${r.lacunas.join('; ')}` : ''}`)
    console.log(`\n${hits.length} mechanic${hits.length === 1 ? '' : 's'} with «${query}» (of ${list.length})`)
  }
  if (flag('--matrix')) {
    console.log(`\n${matrixText(matrix(list, Object.keys(games)))}`)
    const to = join(out ?? '.', 'coverage-matrix.html')
    mkdirSync(dirname(to), { recursive: true })
    writeFileSync(to, matrixPage(list, Object.keys(games), { version }))
    console.log(`\n✓ ${list.length} mechanics of ${Object.keys(games).length} game${Object.keys(games).length === 1 ? '' : 's'} → ${to}`)
  }
}
if (bad) console.log(`\n${bad} refused: fix each line above, then check again.`)
process.exit(bad ? 1 : 0)
