// project.mjs: the project folder and the stages. Every stage reads and writes plain files in the folder:
//   studio.json  settings            script.json  the scenes (STOP 1)          bible.json  style line, characters, places
//   state.json   approvals, picks, what was made, what the deployment accepts    prompts.jsonl  every prompt that left (or would)
//   sheets/ backgrounds/ pieces/ models/ renders/   the pictures                  out/  the Tale, the reduced images, the page
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { basename, dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { alphaReport, cleanEdge, readPng } from './png.mjs'
import { SIZES, provider } from './providers.mjs'
import { loadAllow, loadDeny, privacyProblems, redact } from './safety.mjs'
import { tripo } from './tripo.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const sha = (x) => createHash('sha256').update(x).digest('hex')
const slug = /^[a-z0-9][a-z0-9-]*$/
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))
const writeJson = (f, o) => writeFileSync(f, JSON.stringify(o, null, 2) + '\n')
const fileSha = (f) => (existsSync(f) ? sha(readFileSync(f)) : 'missing')

export const STAGES = ['sheets', 'backgrounds', 'pieces', 'models']
export const NO_TEXT = 'No text, letters, numbers, logos or watermarks anywhere in the image.'
const CUTOUT = 'Isolated on a fully transparent background: no backdrop, no frame, no ground shadow.'
const sentence = (s) => s.trim().replace(/[.\s]*$/, '') + '.'

export function load(dir) {
  dir = resolve(dir)
  const need = (f) => { if (!existsSync(join(dir, f))) throw new Error(`${f} is missing in ${dir} (run init)`); return readJson(join(dir, f)) }
  const state = existsSync(join(dir, 'state.json')) ? readJson(join(dir, 'state.json')) : { approvals: {}, picks: {}, made: {}, capabilities: {} }
  return { dir, studio: need('studio.json'), script: need('script.json'), bible: need('bible.json'), state, save: () => writeJson(join(dir, 'state.json'), state) }
}

// ---------- check ----------
// The Tale reader strips a " #" as a comment even inside quotes: keep it out of every text that reaches the file.
const yamlSafe = (s) => typeof s === 'string' && !/\s#|\n/.test(s)
export function validate({ studio, script, bible }) {
  const err = [], need = (c, m) => { if (!c) err.push(m) }
  need(slug.test(studio.name ?? ''), 'studio.name must be a slug (a-z, 0-9, -)')
  need(['azure', 'fake', 'local', 'none'].includes(studio.provider), 'studio.provider must be azure, fake or local (tripo is used with --stage models)')
  for (const q of [studio.quality, studio.draftQuality]) need(['low', 'medium', 'high'].includes(q), 'studio.quality and studio.draftQuality are low, medium or high')
  need(yamlSafe(bible.styleLine) && bible.styleLine.length > 0 && bible.styleLine.length <= 300, 'bible.styleLine is one line of at most 300 characters, with no " #"')
  const chars = new Set()
  for (const c of bible.characters ?? []) {
    need(slug.test(c.id ?? '') && c.name && yamlSafe(c.name) && yamlSafe(c.description) && c.description, `character ${c.id}: id (slug), name and description (one line, no " #") are required`)
    need(!chars.has(c.id), `character id twice: ${c.id}`); chars.add(c.id)
  }
  const places = new Set((bible.locations ?? []).map((l) => l.id))
  need(script.title && script.pitch && yamlSafe(script.title) && yamlSafe(script.pitch), 'script.title and script.pitch are required (one line, no " #")')
  need(Array.isArray(script.scenes) && script.scenes.length >= 2, 'script.scenes needs at least 2 scenes')
  const sc = new Set()
  for (const s of script.scenes ?? []) {
    const w = `scene ${s.id}`
    need(slug.test(s.id ?? '') && !sc.has(s.id), `${w}: id must be a unique slug`); sc.add(s.id)
    need(s.title && s.background && yamlSafe(s.title) && yamlSafe(s.background) && yamlSafe(s.alt ?? ''), `${w}: title and background (what the picture shows) are required`)
    need(typeof s.duration === 'number' && s.duration > 0, `${w}: duration must be > 0`)
    need(!s.location || places.has(s.location), `${w}: location "${s.location}" is not in bible.locations`)
    for (const c of s.characters ?? []) need(chars.has(c), `${w}: character "${c}" is not in the bible`)
    for (const l of s.lines ?? []) {
      need(yamlSafe(l.text) && l.text, `${w}: a line needs text (one line, no " #")`)
      need(l.by === 'narrator' || chars.has(l.by), `${w}: line by "${l.by}" is not in the bible`)
      need(l.at === undefined || (l.at >= 0 && l.at < s.duration), `${w}: line at must be inside the duration`)
    }
    const ps = new Set()
    for (const p of s.pieces ?? []) {
      need(slug.test(p.id ?? '') && !ps.has(p.id), `${w}: piece id must be a unique slug`); ps.add(p.id)
      need(p.render || (p.prompt && yamlSafe(p.prompt)), `${w}: piece ${p.id} needs a prompt (or render: "<character>:<view>")`)
      need(!p.character || chars.has(p.character), `${w}: piece ${p.id}: character "${p.character}" is not in the bible`)
      need(p.at && typeof p.at.x === 'number' && typeof p.at.y === 'number', `${w}: piece ${p.id}: at {x, y} (0 to 1) is required`)
      need((s.pieces ?? []).length <= 3, `${w}: at most 3 pieces a scene`)
    }
  }
  return err
}

// ---------- approvals (the two stops) ----------
const scriptHash = (c) => sha(readFileSync(join(c.dir, 'script.json')))
const charactersHash = (c) => sha(readFileSync(join(c.dir, 'bible.json')) + (c.bible.characters ?? []).map((x) => fileSha(join(c.dir, 'sheets', `${x.id}.png`))).join())
export function approve(c, what, ownerSaid) {
  if (!ownerSaid || !ownerSaid.trim()) throw new Error('approve records the OWNER\'s yes: pass --owner-said "<what they said>" (never approve for them)')
  const err = validate(c)
  if (err.length) throw new Error('the project does not check yet:\n  ' + err.join('\n  '))
  if (what === 'characters') for (const x of c.bible.characters ?? []) if (!c.state.picks[x.id]) throw new Error(`pick a sheet for «${x.id}» first (pick <dir> ${x.id} <n>)`)
  if (!['script', 'characters'].includes(what)) throw new Error('approve script | characters')
  c.state.approvals[what] = { hash: what === 'script' ? scriptHash(c) : charactersHash(c), at: new Date().toISOString(), ownerSaid: ownerSaid.trim() }
  c.save()
}
function gate(c, stage) {
  const a = c.state.approvals
  const ok = (k, h) => a[k] && a[k].hash === h
  if (!ok('script', scriptHash(c))) throw new Error(`STOP 1: the script is not approved (or changed after it was). Show the scenes to the owner, then: approve ${c.dir} script --owner-said "..."`)
  if (stage !== 'sheets' && !ok('characters', charactersHash(c))) throw new Error(`STOP 2: the character sheets are not approved (or the bible or a sheet changed after it). Make the sheets page, show it to the owner, pick, then: approve ${c.dir} characters --owner-said "..."`)
}
export function pick(c, id, n) {
  const f = join(c.dir, 'sheets', `${id}-${n}.png`)
  if (!existsSync(f)) throw new Error(`no draft ${f}`)
  copyFileSync(f, join(c.dir, 'sheets', `${id}.png`)); c.state.picks[id] = Number(n); c.save()
}

// ---------- prompts and the list of pictures ----------
const character = (c, id) => c.bible.characters.find((x) => x.id === id)
export function items(c, stage, redo = []) {
  const { bible, script, studio, state, dir } = c, style = sentence(bible.styleLine), list = []
  const useEdits = state.capabilities.edits !== false
  if (stage === 'sheets') for (const ch of bible.characters ?? []) for (let n = 1; n <= (studio.drafts ?? 2); n++) {
    const photo = ch.photo ? { path: resolve(dir, ch.photo), role: 'photo' } : null
    list.push({ id: `sheet:${ch.id}:${n}`, kind: 'sheet', file: `sheets/${ch.id}-${n}.png`, size: SIZES.sheet, quality: studio.draftQuality, transparent: true, photo: !!photo, refs: photo ? [photo] : [],
      prompt: () => [style, 'Character reference sheet.', `Subject: ${sentence(ch.description)}`, 'One figure, full body, front view, neutral pose, centered.',
        photo ? 'Image 1 is a photo used only as a loose reference for general features: draw an original illustrated character, not a likeness.' : '', CUTOUT, NO_TEXT].filter(Boolean).join(' ') })
  }
  if (stage === 'backgrounds') for (const s of script.scenes) {
    const place = (bible.locations ?? []).find((l) => l.id === s.location)
    list.push({ id: `background:${s.id}`, kind: 'background', file: `backgrounds/${s.id}.png`, size: SIZES.background, quality: studio.quality, transparent: false, refs: [],
      prompt: () => [style, place ? `Place: ${sentence(place.description)}` : '', `Scene: ${sentence(s.background)}`, 'A wide empty scene with no people and no animals, ready for cut-out pieces to be placed on it.', NO_TEXT].filter(Boolean).join(' ') })
  }
  if (stage === 'pieces') for (const s of script.scenes) for (const p of s.pieces ?? []) {
    if (p.render) continue
    const ch = p.character ? character(c, p.character) : null, sheet = ch ? join(dir, 'sheets', `${ch.id}.png`) : null
    const withRef = !!(ch && useEdits)
    list.push({ id: `piece:${s.id}:${p.id}`, kind: 'piece', file: `pieces/${s.id}-${p.id}.png`, size: SIZES.piece, quality: studio.quality, transparent: true,
      refs: withRef ? [{ path: sheet, role: 'sheet' }] : [], canRef: !!ch, plainOnly: !!ch && !useEdits,
      prompt: (ref = withRef) => [style, ch ? `Subject: ${sentence(ch.description)}` : '', ch ? `Pose and action: ${sentence(p.prompt)}` : `Object: ${sentence(p.prompt)}`,
        ref ? 'Image 1 is the character reference sheet (the subject): keep the same face, outfit, colors and proportions, and change only the pose and action described.' : '', CUTOUT, NO_TEXT].filter(Boolean).join(' ') })
  }
  if (stage === 'models') for (const ch of bible.characters ?? []) list.push({ id: `model:${ch.id}`, kind: 'model', file: `models/${ch.id}.glb`, quality: '-', refs: [{ path: join(dir, 'sheets', `${ch.id}.png`), role: 'sheet' }], prompt: () => `image to 3D model from the approved sheet of ${ch.id}` })
  return list.filter((it) => redo.includes(it.id) || redo.includes(it.file) || !existsSync(join(dir, it.file)))
}
const promptOf = (it, ref) => (ref === undefined ? it.prompt() : it.prompt(ref))

// ---------- plan ----------
export function plan(c, stage, { redo = [] } = {}) {
  if (!STAGES.includes(stage)) throw new Error(`--stage is one of ${STAGES.join(', ')}`)
  const prov = stage === 'models' ? tripo(c.studio.prices?.tripo) : provider(c.studio.provider, c.studio.prices)
  const todo = items(c, stage, redo)
  const rows = todo.map((it) => ({ id: it.id, usd: it.kind === 'model' ? prov.usd() : prov.usd(it) }))
  const usd = rows.reduce((n, r) => n + r.usd, 0), rework = c.studio.rework ?? 0.3
  const photos = todo.filter((it) => it.photo).map((it) => it.refs[0].path)
  const code = sha(JSON.stringify({ stage, p: prov.name, items: todo.map((it) => [it.id, sha(promptOf(it)), it.quality]), usd })).slice(0, 10)
  return { stage, provider: prov.name, external: prov.external, items: todo, count: todo.length, usd, usdWithRework: +(usd * (1 + rework)).toFixed(4), rework, photos, code, prov }
}
export function showPlan(p, log = console.log) {
  const by = {}
  for (const it of p.items) (by[`${it.kind} (${it.quality}${it.transparent ? ', transparent' : ''})`] ??= []).push(it.id)
  log(`PLAN ${p.stage} with ${p.provider}${p.external ? ' (EXTERNAL: the prompts leave this machine)' : ' (nothing leaves this machine)'}`)
  for (const [k, ids] of Object.entries(by)) log(`  ${String(ids.length).padStart(3)} x ${k}`)
  log(`  ${p.count} pictures, estimated US$ ${p.usd.toFixed(2)}; with ${Math.round(p.rework * 100)}% for redoing: US$ ${p.usdWithRework.toFixed(2)} (prices are estimates)`)
  if (p.photos.length) log(`  PHOTOS: ${p.photos.map((f) => basename(f)).join(', ')} would be uploaded to ${p.provider} as references (needs --allow-photo)`)
  log(`  confirmation code: ${p.code}`)
}

// ---------- generate ----------
const logPrompt = (c, entry) => appendFileSync(join(c.dir, 'prompts.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n')
const EDIT_REFUSED = [400, 404, 405, 415, 422]

export async function generate(c, stage, o, log = console.log) {
  const p = plan(c, stage, { redo: o.redo ?? [] })
  showPlan(p, log)
  if (!p.count) { log('nothing to make: every picture of this stage exists (use --redo <id> to make one again)'); return { made: 0 } }
  if (p.photos.length && !o.allowPhoto) throw new Error('a character has a photo reference: it is never used without --allow-photo')
  // privacy first, for ALL prompts, before anything is sent (and also in a dry run)
  const deny = loadDeny(c.dir), allow = loadAllow(c.dir), refused = []
  for (const it of p.items) {
    const text = promptOf(it), problems = it.kind === 'model' ? [] : privacyProblems(text, deny, allow)
    if (problems.length) { refused.push(`${it.id}: ${problems.join('; ')}`); logPrompt(c, { id: it.id, stage, provider: p.provider, refused: true, problems, prompt: text }) }
  }
  if (refused.length) throw new Error(`privacy filter: ${refused.length} prompt(s) refused, nothing was sent:\n  ${refused.join('\n  ')}`)
  if (o.dryRun) {
    for (const it of p.items) { const text = promptOf(it); log(`\n[dry-run] ${it.id}  ${it.size ?? ''} ${it.quality}${it.refs.length ? `  refs: ${it.refs.map((r) => basename(r.path)).join(', ')}` : ''}\n${text}`); logPrompt(c, { id: it.id, stage, provider: p.provider, size: it.size, quality: it.quality, refs: it.refs.map((r) => basename(r.path)), prompt: text, dryRun: true }) }
    log('\n[dry-run] nothing was sent and nothing was spent.'); return { made: 0, dryRun: true }
  }
  gate(c, stage)
  if (!(o.budgetUsd > 0) || !(o.maxImages > 0)) throw new Error('--budget-usd and --max-images are required (a ceiling for the money and for the number of pictures)')
  if (o.confirm !== p.code) throw new Error(`not confirmed: the owner reads the plan above, then you pass --confirm ${p.code} (a changed plan has a new code)`)
  if (p.count > o.maxImages) throw new Error(`the plan needs ${p.count} pictures, above --max-images ${o.maxImages}: nothing was made`)
  if (p.usdWithRework > o.budgetUsd) throw new Error(`the plan costs up to US$ ${p.usdWithRework.toFixed(2)}, above --budget-usd ${o.budgetUsd}: nothing was made`)
  let spent = 0, made = 0
  const prov = p.prov
  for (const it of p.items) {
    mkdirSync(dirname(join(c.dir, it.file)), { recursive: true })
    if (it.kind === 'model') {
      logPrompt(c, { id: it.id, stage, provider: 'tripo', prompt: promptOf(it) })
      const r = await prov.model(it.refs[0].path, join(c.dir, it.file))
      log(`${it.id}: model written; Tripo balance ${r.before} -> ${r.after} (${r.spent} credits spent)`)
      c.state.made[it.id] = { file: it.file, credits: r.spent, at: new Date().toISOString() }; spent += r.spent * (prov.cfg.usdPerCredit); made++; c.save(); continue
    }
    if (spent + prov.usd(it) > o.budgetUsd) throw new Error(`stopped before ${it.id}: the next picture would pass --budget-usd ${o.budgetUsd}`)
    let ref = it.refs.length > 0, text = promptOf(it, it.refs.length ? ref : undefined), result
    for (;;) {
      logPrompt(c, { id: it.id, stage, provider: p.provider, size: it.size, quality: it.quality, transparent: it.transparent, refs: ref ? it.refs.map((r) => basename(r.path)) : [], prompt: text })
      try { result = await prov.image({ ...it, prompt: text, refs: ref ? it.refs : [] }); break }
      catch (e) {
        const msg = redact(e.message)
        if (ref && EDIT_REFUSED.includes(e.status) && it.canRef) { c.state.capabilities.edits = false; c.save(); ref = false; text = promptOf(it, false); log(`${it.id}: the deployment refused an edit with a reference (${msg}); falling back to the text description only: the character will be LESS consistent`); continue }
        throw new Error(`${it.id}: ${msg}`)
      }
    }
    if (ref && it.canRef && c.state.capabilities.edits == null) { c.state.capabilities.edits = true }
    writeFileSync(join(c.dir, it.file), result.png)
    const a = it.transparent ? alphaReport(result.png) : null
    c.state.made[it.id] = { file: it.file, sha: sha(result.png).slice(0, 16), model: result.model, edit: result.edit, alpha: a ? a.ok : null, at: new Date().toISOString() }
    spent += prov.usd(it); made++; c.save()
    log(`${it.id}: ${it.file} (${result.model}${result.edit ? ', with the reference' : ''})${a && !a.ok ? `  WARNING alpha: ${a.why}` : ''}`)
  }
  log(`made ${made} pictures, estimated spend US$ ${spent.toFixed(2)} of the ceiling US$ ${o.budgetUsd}`)
  return { made, spent }
}

// ---------- the owner's page of the sheets (STOP 2) ----------
export function sheetsPage(c) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m])
  const cards = (c.bible.characters ?? []).map((ch) => {
    const drafts = [1, 2, 3, 4, 5, 6].filter((n) => existsSync(join(c.dir, 'sheets', `${ch.id}-${n}.png`)))
    return `<section><h2>${esc(ch.name)} <small>${esc(ch.id)}</small></h2><p>${esc(ch.description)}</p><div class="row">${drafts.map((n) => `<figure><img src="${ch.id}-${n}.png" alt="${esc(ch.name)}, draft ${n}"><figcaption>draft ${n}${c.state.picks[ch.id] === n ? ' (picked)' : ''}</figcaption></figure>`).join('') || '<p>no drafts yet</p>'}</div></section>`
  }).join('')
  const html = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Character sheets</title>
<style>body{font:16px system-ui;margin:2rem;background:#f6f1e7;color:#2b2118}.row{display:flex;gap:1rem;flex-wrap:wrap}figure{margin:0}img{width:240px;height:240px;object-fit:contain;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/20px 20px;border:1px solid #2b2118}small{opacity:.6}</style></head>
<body><h1>Character sheets: choose one per character</h1><p>Style line: ${esc(c.bible.styleLine)}</p>${cards}</body></html>\n`
  mkdirSync(join(c.dir, 'sheets'), { recursive: true }); writeFileSync(join(c.dir, 'sheets', 'index.html'), html)
  return join(c.dir, 'sheets', 'index.html')
}

// ---------- assemble ----------
const hasSips = () => !spawnSync('sips', ['--version']).error
function shrink(src, dstBase, maxW, jpeg, warn) {
  const w = readPng(readFileSync(src))?.w ?? Infinity
  if (!hasSips() || (w <= maxW && !jpeg)) { if (w > maxW) warn(`sips not found: ${basename(src)} was not reduced`); copyFileSync(src, dstBase + '.png'); return dstBase + '.png' }
  const dst = dstBase + (jpeg ? '.jpg' : '.png'), args = [...(w > maxW ? ['--resampleWidth', String(maxW)] : []), ...(jpeg ? ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82'] : []), src, '--out', dst]
  const r = spawnSync('sips', args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`sips failed on ${basename(src)}`)
  return dst
}
const q = JSON.stringify
const pos = (n) => (Math.round(n * 1000) / 1000)

export function assemble(c, { out, video = false, render = false, bg = 960, piece = 360 } = {}, log = console.log) {
  const err = validate(c)
  if (err.length) throw new Error('the project does not check:\n  ' + err.join('\n  '))
  const outDir = resolve(out ?? join(c.dir, 'out')), img = join(outDir, 'images'), problems = []
  mkdirSync(img, { recursive: true })
  const warn = (m) => log('warning: ' + m), file = (rel) => join(c.dir, rel)
  const need = (rel) => { if (!existsSync(file(rel))) problems.push(`missing ${rel}`); return existsSync(file(rel)) }
  const cutout = (rel, label) => { if (!need(rel)) return false; const a = alphaReport(readFileSync(file(rel))); if (!a.ok) problems.push(`${label}: ${a.why} (redo it: generate --redo ${label})`); return a.ok }
  // a cut-out loses its dark or glowing fringe before it is reduced (the project's own file is left as it was made)
  const shrinkClean = (rel, dstBase, w) => {
    const tmp = dstBase + '.clean.png'; writeFileSync(tmp, cleanEdge(readFileSync(file(rel))))
    try { return shrink(tmp, dstBase, w, false, warn) } finally { rmSync(tmp, { force: true }) }
  }
  const cast = (c.bible.characters ?? []).map((ch) => {
    const rel = `sheets/${ch.id}.png`
    if (cutout(rel, `sheet:${ch.id}`)) return { ch, image: `images/${basename(shrinkClean(rel, join(img, `cast-${ch.id}`), piece))}` }
    return { ch }
  })
  const scenes = c.script.scenes.map((s) => {
    const bgRel = `backgrounds/${s.id}.png`
    const background = need(bgRel) ? `images/${basename(shrink(file(bgRel), join(img, `bg-${s.id}`), bg, true, warn))}` : ''
    const layers = (s.pieces ?? []).map((p) => {
      const rel = p.render ? `renders/${p.render.replace(':', '-')}.png` : `pieces/${s.id}-${p.id}.png`
      if (!cutout(rel, p.render ? rel : `piece:${s.id}:${p.id}`)) return null
      return { p, image: `images/${basename(shrinkClean(rel, join(img, `p-${s.id}-${p.id}`), piece))}` }
    }).filter(Boolean)
    return { s, background, layers }
  })
  if (problems.length) throw new Error(`cannot assemble yet:\n  ${[...new Set(problems)].join('\n  ')}`)
  const L = []
  L.push('apiVersion: github.com/ruinosus/dna/v1', 'kind: Tale', 'metadata:', `  name: ${c.studio.name}`, 'spec:', `  title: ${q(c.script.title)}`, `  pitch: ${q(c.script.pitch)}`, '  style:', `    look: ${q(c.bible.styleLine)}`, '  cast:')
  for (const { ch, image } of cast) L.push(`    - {id: ${ch.id}, name: ${q(ch.name)}, image: ${image}, look: ${q(ch.description)}}`)
  L.push('  scenes:')
  for (const { s, background, layers } of scenes) {
    L.push(`    - id: ${s.id}`, `      title: ${q(s.title)}`, `      background: ${background}`, `      duration: ${s.duration}`)
    if (s.transition) L.push(`      transition: ${s.transition}`)
    L.push(`      alt: ${q(s.alt ?? s.background)}`)
    if (layers.length) { L.push('      layers:'); for (const { p, image } of layers) L.push(`        - {image: ${image}, at: {x: ${pos(p.at.x)}, y: ${pos(p.at.y)}}, size: ${p.size ?? 0.3}, animate: ${p.animate ?? 'sway'}, delay: ${p.delay ?? 0.3}}`) }
    if ((s.lines ?? []).length) { L.push('      lines:'); for (const l of s.lines) L.push(`        - {text: ${q(l.text)}, by: ${l.by}, at: ${l.at ?? 0.5}}`) }
  }
  const taleFile = join(outDir, `${c.studio.name}.tale.dna.yaml`)
  writeFileSync(taleFile, L.join('\n') + '\n')
  log(`Tale written: ${taleFile}`)
  const tale = resolve(here, '../../tale/scripts/build.mjs')
  if (!existsSync(tale)) { log('the tale skill is not next to this one: only the Tale file was made (build it with the tale skill)'); return { taleFile } }
  const r = spawnSync(process.execPath, [tale, taleFile, '--out', outDir, ...(video ? ['--video'] : []), ...(render ? ['--render'] : [])], { encoding: 'utf8' })
  log((r.stdout + r.stderr).trim())
  if (r.status !== 0) throw new Error('the tale skill refused the file (see above)')
  return { taleFile, page: join(outDir, `${c.studio.name}.html`) }
}

// ---------- init ----------
export function init(dir, { title, style, name, provider: prov = 'fake' }) {
  dir = resolve(dir); mkdirSync(dir, { recursive: true })
  const put = (f, text) => { if (existsSync(join(dir, f))) throw new Error(`${f} already exists in ${dir}`); writeFileSync(join(dir, f), text) }
  const n = name ?? (title ?? 'tale').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  put('studio.json', JSON.stringify({ name: n, provider: prov, quality: 'medium', draftQuality: 'low', drafts: 2, rework: 0.3 }, null, 2) + '\n')
  put('bible.json', JSON.stringify({ styleLine: style ?? 'One fixed line of style, pasted in every prompt.', characters: [], locations: [] }, null, 2) + '\n')
  put('script.json', JSON.stringify({ title: title ?? 'Title', pitch: 'The tale in one sentence.', scenes: [] }, null, 2) + '\n')
  put('privacy.deny', '# One forbidden term per line. A prompt that holds one is refused before it leaves this machine.\n# Put here the names of people, places, schools, brands and anything that must never reach an outside service.\n# Capitalised words in the middle of a sentence (proper names) are refused as well; privacy.allow lists the exceptions.\n')
  return dir
}
