// Checks the tale skill as a person gets it: SKILL.md, the example (a page is made from it, offline, with the captions'
// timing from the one place), a broken Tale refused with every error, no file above 5 MB, no node_modules or clone of
// hyperframes inside the skill, the video's composition when hyperframes is installed (it is not part of the repository).
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const skill = join(repo, 'skills/tale')
const build = join(skill, 'scripts/build.mjs')
const example = join(skill, 'examples/beach/three-islands.tale.dna.yaml')
const release = JSON.parse(readFileSync(join(repo, '.claude-plugin/plugin.json'), 'utf8')).version
let failed = 0
const ok = (cond, what, detail = '') => {
  console.log(`${cond ? '✓' : '✗'} ${what}${!cond && detail ? `\n${detail}` : ''}`)
  if (!cond) failed++
}
const run = (...args) => spawnSync(process.execPath, [build, ...args], { encoding: 'utf8' })

checkSkillMd(ok, join(skill, 'SKILL.md'), 'tale')
ok(readFileSync(join(skill, 'SKILL.md'), 'utf8').includes(`version: "${release}"`), `SKILL.md carries the release (${release})`)
ok(/not a user story/i.test(readFileSync(join(skill, 'SKILL.md'), 'utf8')) && /not a user story/i.test(readFileSync(join(skill, 'references/kind.md'), 'utf8')), 'the skill and the Kind say a Tale is not a user story')

const all = readdirSync(skill, { recursive: true }).map((f) => join(skill, f)).filter((f) => statSync(f).isFile())
ok(!all.some((f) => statSync(f).size > 5 * 1048576), `no file of the skill is above 5 MB (${(all.reduce((n, f) => n + statSync(f).size, 0) / 1048576).toFixed(1)} MB in ${all.length} files)`)
ok(!all.some((f) => /node_modules|hyperframes-teste|\.mp4$/.test(f)), 'no node_modules, hyperframes clone or video inside the skill')
ok(!all.filter((f) => /\.(mjs|yaml)$/.test(f) && !f.endsWith('rough.min.js')).some((f) => /\bStory\b|\.story\./.test(readFileSync(f, 'utf8'))), 'the old name (Story) is nowhere in the scripts or the example')

const work = mkdtempSync(join(tmpdir(), 'tale-check-'))
const good = run(example, '--check')
ok(good.status === 0 && /three-islands \(Tale\), 4 in the cast, 3 scenes/.test(good.stdout), 'the example checks', good.stdout + good.stderr)
const made = run(example, '--out', work)
const page = join(work, 'three-islands.html')
const html = existsSync(page) ? readFileSync(page, 'utf8') : ''
ok(made.status === 0 && /^<!doctype html>/i.test(html) && /<meta charset="utf-8">/i.test(html), 'the page is made from the example (doctype and charset)', made.stdout + made.stderr)
ok(!/<script[^>]+src=|<link[^>]+href=/i.test(html), 'the page loads nothing from the network')
ok(/transition:opacity 0\.8s/.test(html) && /transition:opacity 0\.5s/.test(html), 'the page fades a caption in 0.5 s and out in 0.8 s')

// a broken tale: refused, with the reason
const src = readFileSync(example, 'utf8')
const broken = (text) => {
  const f = join(work, 'broken.tale.dna.yaml')
  writeFileSync(f, text)
  return spawnSync(process.execPath, [build, f, '--check'], { encoding: 'utf8', cwd: join(skill, 'examples/beach') })
}
for (const [what, text, want] of [
  ['a line by someone not in the cast', src.replace('by: fisher', 'by: ghost'), /line by "ghost" is not in cast/],
  ['a line outside the scene\'s duration', src.replace('at: 3.5, voice', 'at: 9, voice'), /line at must be inside the duration/],
  ['a scene id twice', src.replace('id: lighthouse', 'id: beach'), /scene id twice: beach/],
  ['the wrong Kind', src.replace('kind: Tale', 'kind: Story'), /kind must be Tale/],
]) {
  const r = broken(text)
  ok(r.status === 1 && want.test(r.stderr), `${what} is refused`, r.stdout + r.stderr)
}

// the video's composition (hyperframes and GSAP are installed on demand, outside the repository)
const HF = process.env.TALE_HYPERFRAMES_DIR || join(homedir(), '.cache/dna-tale/hyperframes')
if (existsSync(join(HF, 'node_modules/gsap/dist/gsap.min.js'))) {
  const v = run(example, '--out', work, '--video')
  const idx = join(work, 'video/index.html')
  const comp = existsSync(idx) ? readFileSync(idx, 'utf8') : ''
  ok(v.status === 0 && /duration:0\.8,immediateRender:false/.test(comp) && !/y:"-=/.test(comp) && /src="\.\/gsap\.min\.js"/.test(comp), 'the video composition: caption out in 0.8 s, GSAP local, only absolute tweens', v.stdout + v.stderr)
} else console.log('• hyperframes and GSAP are not installed here: the video composition was not checked')
rmSync(work, { recursive: true, force: true })

if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ tale holds')
