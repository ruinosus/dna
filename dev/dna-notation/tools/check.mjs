// Checks the skill as a person gets it: each example checks clean and draws its page (offline, one per Kind) and its
// Mermaid; a broken file is refused with every error at once, each on its line (exit 1); a wrong file name and a bare
// .dna are said; the generated files are up to date with src/ and the packages; and the blind test of the names, run
// again by this checker, gives what the Python runtime gave (resultados.csv).
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { check, use } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../..')
const skill = join(repo, 'skills/dna-notation')
const build = join(skill, 'scripts/build.mjs')
const release = JSON.parse(readFileSync(join(repo, '.claude-plugin/plugin.json'), 'utf8')).version
let failed = 0
const ok = (cond, what, detail = '') => {
  console.log(`${cond ? '✓' : '✗'} ${what}${!cond && detail ? `\n${detail}` : ''}`)
  if (!cond) failed++
}
const run = (...args) => spawnSync(process.execPath, [build, ...args], { encoding: 'utf8' })
use(keepforge)

checkSkillMd(ok, join(skill, 'SKILL.md'), 'dna-notation')
ok(readFileSync(join(skill, 'SKILL.md'), 'utf8').includes(`version: "${release}"`), `SKILL.md carries the release (${release})`)
ok(!/genetics|A\/C\/G\/T/.test(readFileSync(join(skill, 'SKILL.md'), 'utf8')), 'SKILL.md is the variant without the line on genetics (dna-cru passed the blind test)')

// the generated files are what assets.mjs makes now
{
  const before = ['skills/dna-notation/scripts/build.mjs', 'npm/dna-render/dist/dna-render.global.js', 'npm/dna-render/play.html'].map((f) => readFileSync(join(repo, f), 'utf8'))
  spawnSync(process.execPath, [join(here, 'assets.mjs')], { encoding: 'utf8' })
  const after = ['skills/dna-notation/scripts/build.mjs', 'npm/dna-render/dist/dna-render.global.js', 'npm/dna-render/play.html'].map((f) => readFileSync(join(repo, f), 'utf8'))
  ok(before.every((b, i) => b === after[i]), 'the generated files are up to date (npm run assets -w dev/dna-notation/tools)')
}

// every example: checks clean, draws one offline page, has its Mermaid when its Kind draws one
const examples = readdirSync(join(skill, 'examples')).map((f) => join(skill, 'examples', f))
ok(['Mesa', 'Fluxo', 'Quest'].every((k) => examples.some((f) => f.endsWith(`.${k.toLowerCase()}.dna.yaml`))), 'an example of each Kind (Mesa, Fluxo, Quest)')
const out = mkdtempSync(join(tmpdir(), 'dna-notation-check-'))
const drawn = run(...examples, '--out', out)
const pages = readdirSync(out).filter((f) => f.endsWith('.html'))
ok(drawn.status === 0 && pages.length === examples.length, `the examples check clean and draw (${pages.join(', ')})`, drawn.stdout + drawn.stderr)
const offline = pages.every((p) => { const h = readFileSync(join(out, p), 'utf8'); return /^<!doctype html>/i.test(h) && h.includes('<meta charset="utf-8">') && !/(src|href)="https?:/.test(h) })
ok(offline, 'each page says its charset and loads nothing from the internet')
ok(/<svg class="dna-svg"[\s\S]*class="dna-node/.test(readFileSync(join(out, 'pescaria.fluxo.html'), 'utf8')), 'the Fluxo is drawn as phases (.dna-node), for the present mode of the VS Code extension')
ok((readFileSync(join(out, 'primeira-cioba.quest.html'), 'utf8').match(/<li>/g) || []).length === 3, 'the Quest is drawn as its 3 steps (.dna-steps li)')
const mmd = run(join(skill, 'examples/pescaria.fluxo.dna.yaml'), '--mermaid')
ok(mmd.status === 0 && mmd.stdout.startsWith('stateDiagram-v2') && mmd.stdout.includes('[*] --> lancar'), 'a Fluxo gives its Mermaid (stateDiagram-v2)', mmd.stdout + mmd.stderr)

// a broken file: every error at once, each on its line, exit 1
{
  const r = run(join(here, '../fixtures/pescaria.fluxo.dna.yaml'), '--check')
  const lines = [...r.stdout.matchAll(/^✗ .*?:(\d+) {2}(.*)$/gm)].map((m) => `${m[1]} ${m[2]}`)
  const want = [/^1 file name pescaria\.fluxo\.dna\.yaml: it is pesca\.fluxo\.dna\.yaml/, /^9 .*shot: "drone" is not one of/, /^9 .*fov: at most 120/, /^11 .*secs: "3 a 9" does not fit/,
    /^12 next "fisgda" is the id of no phase/, /^13 .*unknown field `cor`/, /^14 phase "fisgada" is never reached/]
  ok(r.status === 1 && lines.length === want.length && want.every((w, i) => w.test(lines[i])), `a broken Fluxo: its ${want.length} errors at once, each on its line (exit 1)`, r.stdout + r.stderr)
}
const quest = readFileSync(join(skill, 'examples/primeira-cioba.quest.dna.yaml'), 'utf8')
const cases = [
  ['the header out of order', quest.replace(/^kind: Quest\n/m, '').replace(/^metadata:/m, 'kind: Quest\nmetadata:').replace('apiVersion: github.com/ruinosus/keepforge/v1\n', '') + 'apiVersion: github.com/ruinosus/keepforge/v1\n', /the top keys are apiVersion, kind, metadata, spec, in this order/],
  ['another apiVersion', quest.replace('keepforge/v1', 'keepforge/v2'), /apiVersion "github\.com\/ruinosus\/keepforge\/v2": Quest is github\.com\/ruinosus\/keepforge\/v1/],
  ['an unknown kind', quest.replace('kind: Quest', 'kind: Missao'), /kind "Missao": unknown \(the Kinds: Mesa, Fluxo, Quest\)/],
  ['a name in capitals', quest.replace('name: primeira-cioba', 'name: Primeira_Cioba'), /metadata\.name: lowercase/],
  ['a goal outside its list', quest.replace('goal: pescar', 'goal: nadar'), /"nadar" is not one of ir, falar, pescar, coletar, entregar/],
  ['broken YAML', quest.replace('spec:', 'spec: [') , /^YAML: /],
]
for (const [what, text, want] of cases) {
  const { errors } = check(text, { file: 'primeira-cioba.quest.dna.yaml' })
  ok(errors.some((e) => want.test(e.msg) && e.line >= 1), `${what} is refused with its line`, JSON.stringify(errors))
}
ok(check(quest, { file: 'primeira-cioba.dna' }).errors.some((e) => /the bare \.dna is another format/.test(e.msg)), 'a bare .dna file name is told')
ok(!check(quest, { file: 'primeira-cioba.quest.dna.yaml' }).errors.length, 'the right file name passes')

// the blind test of the names, again, by this checker
{
  const r = spawnSync(process.execPath, [join(here, '../teste-cego/rerun.mjs')], { encoding: 'utf8' })
  ok(r.status === 0, `the blind test, again in Node: ${r.stdout.trim().split('\n').pop()}`, r.stdout + r.stderr)
}

if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ dna-notation holds')
