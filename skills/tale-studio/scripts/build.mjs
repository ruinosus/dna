#!/usr/bin/env node
// build.mjs <command> ...: the tale-studio pipeline, one command per stage (see SKILL.md).
//   init <dir> --title T --style "line" [--name slug] [--provider azure|fake|local]
//   check <dir>                       bible <dir>                       status <dir>
//   approve <dir> script|characters --owner-said "what the owner said"
//   plan <dir> --stage sheets|backgrounds|pieces|models
//   generate <dir> --stage S --budget-usd N --max-images N --confirm CODE [--dry-run] [--redo id,id] [--allow-photo]
//   sheets-page <dir>                 pick <dir> <character> <n>
//   render <dir> [--views front,three-quarter,side,back]     (2D views of the Tripo models, with Blender)
//   assemble <dir> [--out dir] [--video] [--render]
//   demo --out <dir>                  the whole pipeline with the fake provider (free), from the example
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { STAGES, approve, assemble, generate, init, items, load, pick, plan, sheetsPage, showPlan, validate } from './project.mjs'
import { redact } from './safety.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const [cmd, ...rest] = process.argv.slice(2)
const BOOL = new Set(['dry-run', 'allow-photo', 'video', 'render'])
const pos = [], opt = {}
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) { const k = rest[i].slice(2); opt[k] = BOOL.has(k) ? true : rest[++i] } else pos.push(rest[i])
}
const csv = (s) => (s ? String(s).split(',').map((x) => x.trim()).filter(Boolean) : [])

async function main() {
  if (!cmd || cmd === '--help') {
    console.error('usage: build.mjs init|check|bible|status|approve|plan|generate|sheets-page|pick|render|assemble|demo <project> [options]  (see SKILL.md)')
    process.exit(cmd ? 0 : 2)
  }
  if (cmd === 'init') { console.log('project created: ' + init(pos[0], { title: opt.title, style: opt.style, name: opt.name, provider: opt.provider })); return }
  if (cmd === 'demo') return demo(resolve(opt.out ?? '.'))
  const c = load(pos[0])
  if (cmd === 'check') {
    const err = validate(c)
    if (err.length) { err.forEach((e) => console.error('ERROR ' + e)); process.exit(1) }
    console.log(`ok: ${c.studio.name}, ${c.script.scenes.length} scenes, ${c.bible.characters.length} characters, ${c.script.scenes.reduce((n, s) => n + (s.pieces ?? []).length, 0)} pieces`)
  } else if (cmd === 'bible') {
    const err = validate(c); if (err.length) { err.forEach((e) => console.error('ERROR ' + e)); process.exit(1) }
    const md = [`# Bible: ${c.script.title}`, '', `**Style line (pasted in every prompt):** ${c.bible.styleLine}`, '', '## Characters', ...c.bible.characters.map((x) => `- **${x.name}** (${x.id}): ${x.description}`), '', '## Places', ...(c.bible.locations ?? []).map((x) => `- ${x.id}: ${x.description}`), ''].join('\n')
    const { writeFileSync } = await import('node:fs'); writeFileSync(join(c.dir, 'bible.md'), md); console.log('bible.md written')
  } else if (cmd === 'status') {
    const a = c.state.approvals
    console.log(`script approved: ${a.script ? a.script.at : 'NO'}\ncharacters approved: ${a.characters ? a.characters.at : 'NO'}\npicks: ${JSON.stringify(c.state.picks)}\nedits with a reference: ${c.state.capabilities.edits ?? 'not tried'}`)
    for (const s of STAGES) console.log(`${s}: ${items(c, s).length} to make`)
  } else if (cmd === 'approve') { approve(c, pos[1], opt['owner-said']); console.log(`${pos[1]} approved (recorded with the owner's words; a change to it asks again)`) }
  else if (cmd === 'pick') { pick(c, pos[1], pos[2]); console.log(`${pos[1]}: draft ${pos[2]} picked`) }
  else if (cmd === 'sheets-page') console.log('page: ' + sheetsPage(c))
  else if (cmd === 'plan') showPlan(plan(c, opt.stage, { redo: csv(opt.redo) }))
  else if (cmd === 'generate') await generate(c, opt.stage, { budgetUsd: Number(opt['budget-usd']), maxImages: Number(opt['max-images']), confirm: opt.confirm, dryRun: !!opt['dry-run'], allowPhoto: !!opt['allow-photo'], redo: csv(opt.redo) })
  else if (cmd === 'assemble') assemble(c, { out: opt.out, video: !!opt.video, render: !!opt.render })
  else if (cmd === 'render') {
    const models = existsSync(join(c.dir, 'models')) ? readdirSync(join(c.dir, 'models')).filter((f) => f.endsWith('.glb')) : []
    if (!models.length) throw new Error('no models: make them with generate --stage models first')
    const blender = spawnSync('blender', ['--version'], { encoding: 'utf8' })
    if (blender.error) throw new Error('Blender is not in the PATH. Render the views with the Blender MCP instead (references/tripo.md) and save them as renders/<character>-<view>.png')
    mkdirSync(join(c.dir, 'renders'), { recursive: true })
    for (const m of models) {
      const r = spawnSync('blender', ['-b', '-P', join(here, 'render_views.py'), '--', join(c.dir, 'models', m), join(c.dir, 'renders'), m.replace(/\.glb$/, ''), csv(opt.views ?? 'front,three-quarter,side,back').join(',')], { encoding: 'utf8' })
      console.log(`${m}: ${r.status === 0 ? 'views written to renders/' : 'blender failed: ' + (r.stderr || r.stdout).slice(-300)}`)
    }
  } else throw new Error(`no command «${cmd}»`)
}

// The whole pipeline from the example with the FAKE provider: real gates, real plan and confirmation, no spend, nothing sent.
async function demo(out) {
  const dir = join(out, 'project')
  mkdirSync(out, { recursive: true })
  cpSync(resolve(here, '../examples/lantern'), dir, { recursive: true })
  let c = load(dir)
  const quiet = () => {}
  const run = async (stage) => { const p = plan(c, stage); await generate(c, stage, { budgetUsd: 5, maxImages: 200, confirm: p.code }, quiet) }
  approve(c, 'script', 'demo run'); await run('sheets')
  for (const ch of c.bible.characters) pick(c, ch.id, 1)
  approve(c, 'characters', 'demo run'); sheetsPage(c)
  await run('backgrounds'); await run('pieces')
  assemble(c, { out: join(out, 'tale') })
  console.log(`demo done (fake provider: nothing was spent or sent): ${join(out, 'tale')}`)
  // the page copy next to the project, so `npx @ruinosus/dna tale-studio demo --out <dir>` leaves an html in <dir>
  const { copyFileSync } = await import('node:fs'); copyFileSync(join(out, 'tale', `${c.studio.name}.html`), join(out, `${c.studio.name}.html`))
}

main().catch((e) => { console.error('ERROR ' + redact(e.message)); process.exit(1) })
