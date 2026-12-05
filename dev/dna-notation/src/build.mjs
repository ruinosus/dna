// dna-notation's command (bundled into skills/dna-notation/scripts/build.mjs by tools/assets.mjs; nothing to install):
//
//   node scripts/build.mjs <file.dna.yaml | pack folder>… --check   every error at once, each with its file and line (exit 1);
//                                                                   a folder is a pack: its files are also checked against each other
//   node scripts/build.mjs <file | folder>… [--out dir]             checks, then draws each file as an offline page <name>.<kind>.html
//   node scripts/build.mjs <file.dna.yaml> --mermaid                the same drawing as Mermaid text, for GitHub
//   node scripts/build.mjs <file.dna.yaml> --export [--shape s]     the file as data (JSON), on the screen
//   node scripts/build.mjs <pack folder> --export [--out dir]       writes the exports dna-pack.yaml lists (to: is from the pack's folder, or --out)
//   node scripts/build.mjs <data.json>… --import [--out dir] [--api github.com/<owner>/v1] [--kind Name] [--name name]
//                                                                   any JSON into DNA: the Kind its shape declares and its data,
//                                                                   then the round trip (export, compare: the same data?)
//   node scripts/build.mjs --schema <Kind> [<folder>]            the Kind's JSON Schema (a folder's declared Kinds first)
//   node scripts/build.mjs <folder | file>… --migrate                 dna migrate-names: rewrites the names DNA had before 2.13.0
//                                                                   (Portuguese) in place — kinds, fields, values, file names; idempotent
// A file's folder may declare Kinds (<name>.kind.dna.yaml, kind: Kind): they are read first.
//
// Until 3.0.0, for the factory's games (they moved to the keepforge plugin, skill keepforge:dna-games, and
// npx @ruinosus/keepforge-dna): the game Kinds (github.com/ruinosus/keepforge/v1) still check here, and --find /
// --matrix (with --root) still run, each with a word that they moved. A game's Luau is read there, not here.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { check, checkPack, css, declare, diff, diffText, esc, exportDoc, exportPack, known, names, PACK_FILE, render, schemaOf, toDna, toMermaid, use, version } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
import { find, matrix, matrixPage, matrixText, rows } from './inventory.mjs'
import { migrateFiles } from './migrate-files.mjs'

use(keepforge) // until 3.0.0: the games' Kinds, moved to keepforge
const MOVED = 'moved to the keepforge plugin (skill keepforge:dna-games, npx @ruinosus/keepforge-dna); still here until DNA 3.0.0'
const GAMES = keepforge.apiVersion
let told = false
const tell = (what) => { if (!told) console.log(`• ${what}: ${MOVED}`); told = true }

const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const value = (f) => (args.includes(f) && !String(args[args.indexOf(f) + 1] ?? '--').startsWith('--') ? args[args.indexOf(f) + 1] : undefined)
const out = value('--out')
const legacy = ['luau', 'json'].includes(value('--export')) ? value('--export') : undefined
const target = value('--target') ?? (legacy === 'luau' ? 'roblox' : 'json')
const query = value('--find')
// --root <jogo>=<folder>, as many as there are games
const roots = Object.fromEntries(args.flatMap((a, i) => (args[i - 1] === '--root' && a.includes('=') ? [[a.slice(0, a.indexOf('=')), resolve(a.slice(a.indexOf('=') + 1))]] : [])))
const exists = (root, file) => (roots[root] ? existsSync(join(roots[root], file)) : undefined)
const read = (root, file) => (roots[root] && existsSync(join(roots[root], file)) ? readFileSync(join(roots[root], file), 'utf8') : undefined)
const withs = args.flatMap((a, i) => (args[i - 1] === '--with' ? [a] : []))
for (const w of withs) if (!existsSync(w) || !statSync(w).isDirectory()) { console.error(`✗ --with ${w}: no such folder`); process.exit(1) }
const inventory = flag('--matrix') || query !== undefined
const inputs = args.filter((a, i) => !a.startsWith('--') && !['--out', '--shape', '--root', '--find', '--api', '--kind', '--name', '--target', '--schema', '--with'].includes(args[i - 1]) && !(args[i - 1] === '--export' && a === legacy))
// --schema <Kind> [<folder>…]: the Kind's JSON Schema (a folder's declared Kinds are read first), for a validator or an AI
if (value('--schema') !== undefined) {
  for (const dir of inputs.filter((p) => existsSync(p) && statSync(p).isDirectory())) for (const k of readdirSync(dir).filter((f) => f.endsWith('.kind.dna.yaml'))) declare(readFileSync(join(dir, k), 'utf8'), { file: k })
  try { console.log(JSON.stringify(schemaOf(value('--schema')), null, 2)); process.exit(0) } catch (e) { console.error(`✗ ${e.message}`); process.exit(1) }
}
if (!inputs.length) {
  console.error('usage: node scripts/build.mjs <name>.<kind>.dna.yaml | <pack folder> | <data.json>… [--check | --mermaid | --export | --import | --migrate | --out <folder>]')
  process.exit(1)
}
if (target !== 'json') {
  console.error(`✗ the target ${target} is an engine's: ${target === 'roblox' ? `Roblox (Luau) ${MOVED.replace('; still here until DNA 3.0.0', '')}` : 'it comes in its own package'}. DNA's own target is json.`)
  process.exit(1)
}
if (inventory) tell('--find and --matrix (the games\' inventory)')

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

for (const input of inputs) {
  if (!existsSync(input)) { console.error(`✗ ${input}: no such file or folder`); bad++; continue }
  if (flag('--migrate')) {
    const m = migrateFiles(input)
    for (const f of m.rewritten) console.log(`✓ ${f}: English names`)
    for (const [a, b] of m.renamed) console.log(`✓ ${a} → ${basename(b)}`)
    console.log(`${input}: ${m.rewritten.length} of ${m.files} files rewritten, ${m.renamed.length} renamed${m.rewritten.length || m.renamed.length ? '' : ' (already in English)'}`)
    continue
  }
  if (flag('--import')) {
    if (!/\.json$/i.test(input)) { console.log(`✗ ${input}: DNA imports JSON. ${/\.luau?$/i.test(input) ? `A game's Luau (target roblox) is ${MOVED.replace('; still here until DNA 3.0.0', '')}.` : 'Another engine\'s file comes through its target\'s package.'}`); bad++; continue }
    // any JSON -> the Kind it declares + its data; then export it to JSON and compare
    let data
    try { data = JSON.parse(readFileSync(input, 'utf8')) } catch (e) { console.log(`✗ ${input}: not JSON: ${e.message}`); bad++; continue }
    if (data === null || typeof data !== 'object') { console.log(`✗ ${input}: it holds a ${data === null ? 'null' : typeof data}, not a table of data`); bad++; continue }
    // a name already taken — a Kind DNA has, or a file of the same name in another folder — gets more of a name
    let n = names(input)
    if (taken.has(n.name)) n = names(`${basename(dirname(input))}-${basename(input)}`)
    if (known().includes(n.kindName) && !taken.has(`kind:${n.kindName}`)) n = { ...n, kindName: `${n.kindName}Dados` }
    taken.add(n.name); taken.add(`kind:${n.kindName}`)
    const name = value('--name') ?? n.name, kindName = value('--kind') ?? n.kindName
    const api = value('--api') ?? 'github.com/exemplo/dados/v1'
    const dna = toDna(data, { name, kindName, api, source: basename(input) })
    const dir = out ?? '.', kindFile = join(dir, `${name}.kind.dna.yaml`), dataFile = join(dir, `${name}.${kindName.toLowerCase()}.dna.yaml`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(kindFile, dna.kind)
    writeFileSync(dataFile, dna.data)
    const d = declare(dna.kind, { file: kindFile })
    const c = d.errors.length ? d : check(dna.data, { file: dataFile })
    for (const e of c.errors) console.log(`✗ ${d.errors.length ? kindFile : dataFile}:${e.line}  ${e.msg}`)
    if (c.errors.length) { bad++; continue }
    const back = join(mkdtempSync(join(tmpdir(), 'dna-roundtrip-')), `${kindName}.json`)
    writeFileSync(back, exportDoc(dna.data, { target: 'json', file: dataFile }).text)
    const r = diff(JSON.parse(readFileSync(back, 'utf8')), data)
    console.log(`✓ ${input} → ${kindFile} (the Kind ${kindName}) + ${dataFile}`)
    console.log(`  round trip (import, export, compare with ${basename(input)}): ${diffText(r).split('\n').pop()}`)
    if (r.diffs.length) { console.log(diffText(r)); bad++ }
    continue
  }
  if (statSync(input).isDirectory()) {
    // a pack: every *.dna.yaml under it, and its dna-pack.yaml
    const paths = walk(input).filter((f) => f.endsWith('.dna.yaml') || basename(f) === PACK_FILE).sort()
    const sources = paths.map((f) => ({ file: relative(input, f) || basename(f), text: readFileSync(f, 'utf8') }))
    // --with <folder>: files another team owns, read so this pack's references find them; their own errors are theirs
    const others = withs.flatMap((d) => walk(d)).filter((f) => f.endsWith('.dna.yaml') && !paths.some((p) => resolve(p) === resolve(f)))
    const theirs = new Set(others.map((f) => relative(input, f)))
    const all = checkPack([...sources, ...[...new Set(others)].map((f) => ({ file: relative(input, f), text: readFileSync(f, 'utf8') }))], { exists, read })
    const files = all.files.filter((f) => !theirs.has(f.file)), errors = all.errors.filter((e) => !theirs.has(e.file)), manifest = all.manifest
    for (const e of errors) console.log(`✗ ${join(input, e.file)}:${e.line}  ${e.msg}`)
    if (errors.length) { bad++; continue }
    if (files.some((f) => f.doc.apiVersion === GAMES)) tell(`the games' Kinds (${GAMES})`)
    const count = files.filter((f) => f.kind !== 'Pack').length
    console.log(`✓ ${input}: ${count} file${count === 1 ? '' : 's'}${manifest ? ` of the pack ${manifest.metadata.name}` : ''} (${[...new Set(files.map((f) => f.kind))].filter((k) => k !== 'Pack').join(', ')}), each checked and checked against the others${others.length ? ` and against ${all.files.length - files.length} of ${withs.join(', ')} (read, not checked)` : ''}`)
    if (inventory) { everything.push(...files.map((f) => ({ ...f, file: join(input, f.file) }))); continue }
    if (flag('--check') || flag('--mermaid')) continue
    if (flag('--export')) {
      if (!manifest?.spec.exports?.length) { console.log(`✗ ${input}: ${PACK_FILE} lists no exports`); bad++; continue }
      for (const x of manifest.spec.exports) {
        const to = join(out ?? input, x.to)
        try { const t = exportPack(files, x).text; mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, t) } catch (e) { console.log(`✗ ${x.file}: ${e.message}`); bad++; continue }
        console.log(`✓ ${x.file}${x.shape ? ` (${x.shape})` : ''} → ${to} (${x.target ?? x.format ?? 'json'})`)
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
  const text = readFileSync(input, 'utf8')
  // the Kinds its folder declares, first
  for (const k of readdirSync(dirname(input)).filter((f) => f.endsWith('.kind.dna.yaml'))) declare(readFileSync(join(dirname(input), k), 'utf8'), { file: k })
  const { doc, errors } = check(text, { file: input })
  for (const e of errors) console.log(`✗ ${input}:${e.line}  ${e.msg}`)
  if (errors.length) { bad++; continue }
  if (doc.apiVersion === GAMES) tell(`the games' Kinds (${GAMES})`)
  if (flag('--mermaid')) { console.log(toMermaid(text) ?? `(${doc.kind} has no Mermaid)`); continue }
  if (flag('--export')) { process.stdout.write(exportDoc(text, { target: 'json', file: input, shape: value('--shape') }).text); continue }
  if (flag('--check')) { console.log(`✓ ${input}: ${doc.kind} ${doc.metadata.name}`); continue }
  const to = join(out ?? '.', basename(input).replace(/\.dna\.yaml$/, '.html'))
  page(doc, text, to)
  console.log(`✓ ${input}: ${doc.kind} ${doc.metadata.name} → ${to}`)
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
