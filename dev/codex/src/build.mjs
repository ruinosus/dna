// codex's command (bundled into skills/codex/scripts/build.mjs by tools/assets.mjs; nothing to install):
//
//   node scripts/build.mjs <name>.codex.dna.yaml [--out dir]   checks the file, reads its sources, writes <name>.html (one offline page)
//                                                              and, for each tale, tales/<tale>.html beside it
//   node scripts/build.mjs <name>.codex.dna.yaml --check        only checks the file and its sources (exit 1 with every error)
//   node scripts/build.mjs --audit <page.html>                  audits a page already made: a statement without a seal, a picture
//                                                              without its label, a section with neither a statement nor a gap
//   [--date YYYY-MM-DD]  the book's date when the file has none (today otherwise)
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check } from '@ruinosus/dna-render'
import { buildBook, gapsOf, statements, SEALS } from './model.mjs'
import { audit, renderPage } from './page.mjs'

const args = process.argv.slice(2)
const value = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined)
const fail = (lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(1) }

if (args.includes('--audit')) {
  const file = value('--audit')
  if (!file || !existsSync(file)) fail('usage: node build.mjs --audit <page.html>')
  const bad = audit(readFileSync(file, 'utf8'))
  if (bad.length) fail(bad.map((b) => `✗ ${b}`))
  console.log(`✓ ${basename(file)}: every statement has its seal, every picture its label, every section a statement or a gap`)
  process.exit(0)
}

const file = args.find((a, i) => !a.startsWith('--') && !['--out', '--date'].includes(args[i - 1]))
if (!file) fail('usage: node build.mjs <name>.codex.dna.yaml [--out <dir>] [--check] [--date YYYY-MM-DD]\n       node build.mjs --audit <page.html>')
const path = resolve(file)
if (!existsSync(path)) fail(`✗ ${file}: no such file`)
const text = readFileSync(path, 'utf8')
const { doc, kind, errors } = check(text, { file: basename(path) })
if (errors.length) fail(errors.map((e) => `✗ ${basename(path)}:${e.line}: ${e.msg}`))
if (kind !== 'Codex') fail(`✗ ${basename(path)}: kind ${kind}, a Codex is expected`)

const out = resolve(value('--out') ?? '.')
const taleBuild = join(dirname(fileURLToPath(import.meta.url)), '../../tale/scripts/build.mjs')
const make = !args.includes('--check')
const tale = (tl) => {
  if (!make) return { ok: true, link: `tales/${tl.name}.html` }
  if (!existsSync(taleBuild)) return { ok: false, why: 'the tale skill is not next to this one' }
  mkdirSync(join(out, 'tales'), { recursive: true })
  const r = spawnSync(process.execPath, [taleBuild, tl.file, '--out', join(out, 'tales')], { encoding: 'utf8' })
  if (r.status !== 0) return { ok: false, why: (r.stderr || r.stdout).split('\n').find((l) => /^ERROR|Error/.test(l)) ?? 'the tale skill failed' }
  return { ok: true, link: `tales/${tl.name}.html` }
}
let book
try {
  book = buildBook(path, doc, { today: value('--date'), tale })
} catch (e) { fail(`✗ ${basename(path)}: ${e.message}`) }

const all = statements(book), gaps = gapsOf(book)
const by = Object.fromEntries(SEALS.map((k) => [k, all.filter((s) => s.seal === k).length]))
const said = `${all.length} statements (${SEALS.map((k) => `${by[k]} ${k}`).join(', ')}), ${gaps.length} gaps, ${book.sections.length} of 14 sections${book.hidden.length ? ` (hidden: ${book.hidden.join(', ')})` : ''}`
if (!make) { console.log(`ok: ${doc.metadata.name} (Codex), ${said}`); process.exit(0) }

mkdirSync(out, { recursive: true })
const html = renderPage(book)
const bad = audit(html)
if (bad.length) fail(bad.map((b) => `✗ ${b}`))
const page = join(out, `${doc.metadata.name}.html`)
writeFileSync(page, html)
console.log(`book: ${said}, ${(html.length / 1e6).toFixed(2)} MB -> ${page}`)
