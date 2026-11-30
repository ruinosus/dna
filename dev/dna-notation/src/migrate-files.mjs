// dna migrate-names: every DNA file under a folder (or one file) rewritten with DNA's English names, in place —
// kinds, fields and values (the core's and the packs' in use), comments and layout kept — and a file whose name
// carries an old Kind renamed with it (x.mesa.dna.yaml -> x.roundtable.dna.yaml). Idempotent: a second run changes
// nothing.
import { readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { parse } from 'yaml'
import { kebab, migrate, PACK_FILE } from '@ruinosus/dna-render'

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? (f === 'node_modules' || f.startsWith('.') ? [] : walk(join(d, f))) : [join(d, f)]))

/** -> { files, rewritten: [path], renamed: [[from, to]] } */
export function migrateFiles(input) {
  const files = statSync(input).isDirectory() ? walk(input).filter((f) => f.endsWith('.dna.yaml') || basename(f) === PACK_FILE).sort() : [input]
  const rewritten = [], renamed = []
  for (const f of files) {
    const before = readFileSync(f, 'utf8')
    const r = migrate(before)
    if (r.changed) { writeFileSync(f, r.text); rewritten.push(f) }
    // the file's name says its kind: <name>.<kind>.dna.yaml — an old kind there goes too
    const m = /^([a-z0-9-]+)\.([a-z0-9-]+)\.dna\.yaml$/.exec(basename(f))
    let doc
    try { doc = parse(r.text) } catch { continue }
    const kind = String(doc?.kind ?? '').toLowerCase()
    if (m && kind && m[2] !== kind && m[2] !== kebab(doc.kind)) {
      const to = join(dirname(f), `${m[1]}.${kind}.dna.yaml`)
      renameSync(f, to)
      renamed.push([f, to])
    }
  }
  return { files: files.length, rewritten, renamed }
}
