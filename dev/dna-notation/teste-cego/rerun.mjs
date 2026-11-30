// The blind test of the names (30/11/2026: 4 AIs × DNA/Fita × 3 tasks, plus «dna-cru», DNA without the line that keeps
// genetics away), checked again by the Node checker in place of the archived Python runtime (conferir.py +
// `dna instance apply --dry-run`). Same reading as conferir.py: the file name is the answer's first line, the file is
// its first ```yaml block; the text must hold no A/C/G/T sequence. A Fita answer is the same notation under another
// extension: its .fita.yaml is read as .dna.yaml. Writes resultados-node.csv; exit 1 when it disagrees with
// resultados.csv (the Python run).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check, use } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'

use(keepforge)
const here = dirname(fileURLToPath(import.meta.url))
const EXT = { dna: 'dna', 'dna-cru': 'dna', fita: 'fita' }

function read(text) {
  const first = text.split('\n').find((l) => l.trim()) ?? ''
  const name = first.trim().replace(/[`*#>]|^(file( name)?|arquivo|nome do arquivo)\s*:\s*/gi, '').trim()
  return { name, body: /```ya?ml\s*\n([\s\S]*?)```/.exec(text)?.[1] ?? null }
}

const rows = [['ia', 'variante', 'tarefa', 'rodada', 'extensao', 'cabecalho', 'atcg', 'passou', 'erros']]
const python = Object.fromEntries(readFileSync(join(here, 'resultados.csv'), 'utf8').trim().split('\n').slice(1)
  .map((l) => l.split(',')).map((c) => [`${c[0]}-${c[1]}-${c[2]}-r${c[3]}`, c[7] === 'True']))
let differ = 0
for (const f of readdirSync(join(here, 'respostas')).filter((f) => f.endsWith('.txt')).sort()) {
  const [, ia, v, t, r] = /^(.+)-(dna-cru|dna|fita)-(T\d)-r(\d)\.txt$/.exec(f)
  const text = readFileSync(join(here, 'respostas', f), 'utf8')
  const { name, body } = read(text)
  const atcg = /\b[ACGT]{12,}\b/.test(text)
  const extOk = new RegExp(`^[a-z0-9-]+\\.(mesa|fluxo|quest)\\.${EXT[v]}\\.yaml$`).test(name)
  const errors = []
  if (atcg) errors.push('the text holds a biological DNA sequence (ATCG)')
  if (!extOk) errors.push(`file name ${name}: expected <name>.<kind>.${EXT[v]}.yaml`)
  let header = false
  if (body === null) errors.push('no ```yaml block in the answer')
  else {
    const res = check(body, { file: name.replace(/\.fita\.yaml$/, '.dna.yaml') })
    header = !res.errors.some((e) => /top keys|apiVersion|kind |metadata\.name|file name/.test(e.msg))
    errors.push(...res.errors.map((e) => `line ${e.line}: ${e.msg}`))
  }
  const passed = !errors.length
  rows.push([ia, v, t, r, extOk, header, atcg, passed, errors.join(' | ')].map((x) => (typeof x === 'boolean' ? (x ? 'True' : 'False') : x)))
  const key = `${ia}-${v}-${t}-r${r}`
  const same = python[key] === passed
  if (!same) differ++
  console.log(`${passed ? '✓' : '✗'} ${key}${same ? '' : `  ≠ Python (${python[key]})`}${errors.length ? `\n    ${errors.join('\n    ')}` : ''}`)
}
writeFileSync(join(here, 'resultados-node.csv'), rows.map((r) => r.map((c) => (/[,"]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(',')).join('\n') + '\n')
const passed = rows.slice(1).filter((r) => r[7] === 'True').length
console.log(`\n${passed}/${rows.length - 1} passed in Node; ${differ ? `${differ} differ from` : 'the same as'} the Python run (resultados.csv)`)
process.exit(differ ? 1 : 0)
