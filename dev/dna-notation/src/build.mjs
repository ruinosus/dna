// dna-notation's command (bundled into skills/dna-notation/scripts/build.mjs by tools/assets.mjs; nothing to install):
//
//   node scripts/build.mjs <file.dna.yaml>… --check      every error of every file at once, each with its line (exit 1)
//   node scripts/build.mjs <file.dna.yaml>… [--out dir]  checks, then draws each file as an offline page <name>.<kind>.html
//   node scripts/build.mjs <file.dna.yaml> --mermaid     the same drawing as Mermaid text, for GitHub
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { check, css, esc, render, toMermaid, use, version } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'

use(keepforge)
const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const outAt = args.indexOf('--out')
const out = outAt >= 0 ? args[outAt + 1] : '.'
const files = args.filter((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1))
if (!files.length) {
  console.error('usage: node scripts/build.mjs <name>.<kind>.dna.yaml… [--check | --mermaid | --out <folder>]')
  process.exit(1)
}

let bad = 0
for (const f of files) {
  let text
  try { text = readFileSync(f, 'utf8') } catch { console.error(`✗ ${f}: cannot read it`); bad++; continue }
  const { doc, errors } = check(text, { file: f })
  for (const e of errors) console.log(`✗ ${f}:${e.line}  ${e.msg}`)
  if (errors.length) { bad++; continue }
  if (flag('--mermaid')) { console.log(toMermaid(text)); continue }
  if (flag('--check')) { console.log(`✓ ${f}: ${doc.kind} ${doc.metadata.name}`); continue }
  const page = join(out, basename(f).replace(/\.dna\.yaml$/, '.html'))
  mkdirSync(out, { recursive: true })
  writeFileSync(page, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.spec.title ?? doc.metadata.name)}</title>
<meta name="generator" content="dna-render ${version}">
<style>:root{color-scheme:light dark}body{margin:0;padding:24px 16px;background:light-dark(#fff,#0b1a2c);color:light-dark(#0b1a2c,#e8f1fb)}main{max-width:1100px;margin:0 auto}${css}</style>
</head><body><main>${render(text).html}</main></body></html>
`)
  console.log(`✓ ${f}: ${doc.kind} ${doc.metadata.name} → ${page}`)
}
if (bad) console.log(`\n${bad} file${bad > 1 ? 's' : ''} refused: fix each line above, then check again.`)
process.exit(bad ? 1 : 0)
