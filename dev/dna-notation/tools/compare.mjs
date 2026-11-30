// Compares what the DNA exported with a game's real module, field by field: are they the same data?
//
//   node dev/dna-notation/tools/compare.mjs <exported .luau | .json> <the game's .luau>
//
// Each .luau is run by lune (Luau outside Roblox; LUNE=<path>, or found on PATH or in ~/.rokit) and read back as JSON,
// so a type cast, a comment or the order of the keys never counts: only the data. Lists of rows with an `id` are
// matched by id. Prints each difference with its path (exit 1), or that they hold the same data (exit 0); exit 2
// when there is no lune. A module that requires another (require("./Pier")) is out of reach for now.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const [mine, theirs] = process.argv.slice(2)
if (!mine || !theirs) { console.error('usage: node compare.mjs <exported .luau | .json> <the game\'s .luau>'); process.exit(1) }

function lune() {
  if (process.env.LUNE) return process.env.LUNE
  // rokit's own copy first: the `lune` on PATH may be rokit's shim, which runs only inside a project that lists it
  const store = join(homedir(), '.rokit/tool-storage/lune-org/lune')
  if (existsSync(store)) { const v = readdirSync(store).sort().pop(); if (v && existsSync(join(store, v, 'lune'))) return join(store, v, 'lune') }
  try { return execFileSync('which', ['lune'], { encoding: 'utf8' }).trim() || null } catch { return null }
}
function read(file) {
  if (file.endsWith('.json')) return JSON.parse(readFileSync(file, 'utf8'))
  const bin = lune()
  if (!bin) { console.error('✗ no lune to run the Luau (install it with rokit, or set LUNE=<path>)'); process.exit(2) }
  const dir = mkdtempSync(join(tmpdir(), 'dna-compare-'))
  copyFileSync(file, join(dir, 'target.luau'))
  writeFileSync(join(dir, 'dump.luau'), 'local serde = require("@lune/serde")\nprint(serde.encode("json", require("./target")))\n')
  return JSON.parse(execFileSync(bin, ['run', join(dir, 'dump.luau')], { encoding: 'utf8' }))
}

const diffs = []
let same = 0
const kind = (v) => (Array.isArray(v) ? 'list' : v === null ? 'nil' : typeof v)
function walk(a, b, path) {
  if (kind(a) !== kind(b)) return diffs.push({ path, dna: a, game: b })
  if (Array.isArray(a)) {
    const byId = a.every((x) => x && typeof x === 'object' && 'id' in x) && b.every((x) => x && typeof x === 'object' && 'id' in x)
    if (byId) {
      const ids = [...new Set([...a.map((x) => x.id), ...b.map((x) => x.id)])]
      for (const id of ids) walk(a.find((x) => x.id === id), b.find((x) => x.id === id), `${path}[${id}]`)
      if (a.map((x) => x.id).join() !== b.filter((x) => a.some((y) => y.id === x.id)).map((x) => x.id).join()) diffs.push({ path, note: `the order differs: DNA ${a.map((x) => x.id).join(', ')} · game ${b.map((x) => x.id).join(', ')}` })
      return
    }
    for (let i = 0; i < Math.max(a.length, b.length); i++) walk(a[i], b[i], `${path}[${i + 1}]`)
    return
  }
  if (a && typeof a === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], path ? `${path}.${k}` : k)
    return
  }
  if (a === undefined || b === undefined) return diffs.push({ path, dna: a, game: b })
  if (typeof a === 'number' ? Math.abs(a - b) < 1e-9 : a === b) same++
  else diffs.push({ path, dna: a, game: b })
}
walk(read(mine), read(theirs), '')

const show = (v) => (v === undefined ? '—' : JSON.stringify(v))
for (const d of diffs) console.log(d.note ? `✗ ${d.path}: ${d.note}` : d.dna === undefined ? `✗ ${d.path}: only in the game (${show(d.game)})` : d.game === undefined ? `✗ ${d.path}: only in the DNA (${show(d.dna)})` : `✗ ${d.path}: DNA ${show(d.dna)} · game ${show(d.game)}`)
console.log(diffs.length ? `\n${diffs.length} difference${diffs.length > 1 ? 's' : ''}, ${same} values the same` : `✓ the same data: ${same} values, none differs`)
process.exit(diffs.length ? 1 : 0)
