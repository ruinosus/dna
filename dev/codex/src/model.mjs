// The book as data: sections of items, every statement with its seal. Reads the sources a Codex names and nothing else.
// No section is left empty: one with nothing to say holds a gap that names what is missing.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { parse } from 'yaml'
import { LABELS } from './labels.mjs'

export const SECTIONS = ['cover', 'vision', 'world', 'beats', 'mechanics', 'economy', 'content', 'tales', 'art', 'screens', 'sound', 'money', 'phases', 'open']
export const SEALS = ['exists', 'unseen', 'planned', 'unsourced']
const REF = /^[A-Z][A-Za-z]+\/[a-z0-9_-]+$/
const MAX_IMAGE = 300 * 1024
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }

/** A seal that is one of the four, and a proof when it says `exists`: the only way a statement is made. */
export function sealed(seal, proof, what = 'a statement') {
  if (!SEALS.includes(seal)) throw new Error(`${what} has no valid seal (${seal === undefined ? 'none' : seal}): one of ${SEALS.join(', ')}`)
  if (seal === 'exists' && !String(proof || '').trim()) throw new Error(`${what} says "exists": say how it was seen (proof)`)
  return { seal, ...(proof ? { proof } : {}) }
}
export const claim = (text, seal, proof, source) => ({ t: 'claim', text, ...sealed(seal, proof, `"${String(text).slice(0, 40)}"`), ...(source ? { source } : {}) })

// ---- reading the sources ------------------------------------------------------------------------------------------
const walk = (dir, out = []) => {
  for (const n of readdirSync(dir).sort()) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const p = join(dir, n), st = statSync(p)
    if (st.isDirectory()) walk(p, out)
    else if (/\.dna\.ya?ml$/.test(n) && !/\.kind\.dna\.ya?ml$/.test(n)) out.push(p)
  }
  return out
}
const docOf = (file) => {
  const d = parse(readFileSync(file, 'utf8'))
  return d && d.kind && d.spec ? { kind: d.kind, name: d.metadata?.name, spec: d.spec, file } : null
}
/** The DNA files of a file or a folder (recursive). A file that does not parse is an error with its name. */
export function readDocs(target) {
  const files = statSync(target).isDirectory() ? walk(target) : [target]
  return files.flatMap((f) => { try { const d = docOf(f); return d ? [d] : [] } catch (e) { throw new Error(`${f}: ${e.message.split('\n')[0]}`) } })
}

export function loadSources(codexFile, spec) {
  const root = dirname(resolve(codexFile))
  let pack
  const find = (ref) => { pack ??= readDocs(root); const [k, n] = ref.split('/'); return pack.find((d) => d.kind === k && d.name === n) }
  const one = (slot, v) => {
    if (!v) return null
    if (REF.test(v)) { const d = find(v); if (!d) throw new Error(`sources.${slot}: no ${v} in ${root}`); return d }
    const p = resolve(root, v)
    if (!existsSync(p)) throw new Error(`sources.${slot}: no such file or folder: ${v}`)
    const docs = readDocs(p)
    if (!docs.length) throw new Error(`sources.${slot}: no DNA file in ${v}`)
    return docs[0]
  }
  const many = (slot, v) => {
    if (!v) return []
    const p = resolve(root, v)
    if (!existsSync(p)) throw new Error(`sources.${slot}: no such file or folder: ${v}`)
    return readDocs(p)
  }
  const s = spec.sources || {}
  const config = s.config ? (() => { const p = resolve(root, s.config); if (!existsSync(p)) throw new Error(`sources.config: no such file: ${s.config}`); return parse(readFileSync(p, 'utf8')) || {} })() : null
  const inv = many('inventory', s.inventory)
  return {
    root,
    gdd: one('gdd', s.gdd)?.spec ?? null,
    atlas: one('atlas', s.atlas),
    tales: (s.tales || []).map((v, i) => one(`tales[${i}]`, v)),
    games: inv.filter((d) => d.kind === 'Game'),
    mechanics: inv.filter((d) => d.kind === 'Mechanic'),
    decisions: many('decisions', s.decisions).filter((d) => d.kind === 'Roundtable').sort((a, b) => String(a.spec.date).localeCompare(String(b.spec.date)) || a.name.localeCompare(b.name)),
    config,
  }
}

// ---- pictures: inline, small, labelled ----------------------------------------------------------------------------
const cache = new Map()
/** A picture as a data URI of at most 300 KB (macOS sips shrinks one that is bigger); null with a reason when it cannot. */
export function inlineImage(file, { opaque = true, width = 640 } = {}) {
  const key = `${file}|${opaque}|${width}`
  if (cache.has(key)) return cache.get(key)
  const done = (r) => { cache.set(key, r); return r }
  if (!existsSync(file)) return done({ why: `no such file: ${basename(file)}` })
  const mime = MIME[extname(file).toLowerCase()]
  if (!mime) return done({ why: `not a picture: ${basename(file)}` })
  let bytes = readFileSync(file)
  if (bytes.length <= MAX_IMAGE && !(opaque && bytes.length > 150 * 1024)) return done({ uri: `data:${mime};base64,${bytes.toString('base64')}`, bytes: bytes.length })
  const dir = mkdtempSync(join(tmpdir(), 'codex-img-'))
  try {
    const out = join(dir, opaque ? 'x.jpg' : 'x.png')
    const args = opaque ? ['-s', 'format', 'jpeg', '-s', 'formatOptions', '60', '--resampleWidth', String(width), file, '--out', out] : ['--resampleWidth', String(Math.min(width, 480)), file, '--out', out]
    execFileSync('sips', args, { stdio: 'ignore' })
    bytes = readFileSync(out)
    if (bytes.length > MAX_IMAGE) return done({ why: `${basename(file)} is ${Math.round(bytes.length / 1024)} KB even reduced (the limit is 300 KB)` })
    return done({ uri: `data:${opaque ? 'image/jpeg' : 'image/png'};base64,${bytes.toString('base64')}`, bytes: bytes.length })
  } catch { return done({ why: `${basename(file)} is above 300 KB and could not be reduced here (sips)` }) } finally { rmSync(dir, { recursive: true, force: true }) }
}
const atlasImage = (atlas, stem) => {
  const base = dirname(atlas.file)
  for (const d of ['pagina/art', 'imagens', 'images', 'art', '.']) for (const e of ['.png', '.jpg', '.jpeg', '.webp']) { const p = join(base, d, stem + e); if (existsSync(p)) return p }
  return null
}

// ---- the book -----------------------------------------------------------------------------------------------------
const GDD_SEAL = { idea: 'planned', planned: 'planned', building: 'unseen', done: 'unseen' }
const STATE_SEAL = { '2d-only': 'planned', concept: 'planned', model: 'unseen', animated: 'unseen', 'in-game': 'unseen' }
const D3 = ['model', 'animated', 'in-game']

export function buildBook(codexFile, doc, { today = new Date().toISOString().slice(0, 10), outDir, tale = () => ({ ok: false, why: 'not built' }) } = {}) {
  const spec = doc.spec
  const L = LABELS[spec.language || 'en']
  const src = loadSources(codexFile, spec)
  const hidden = new Set(spec.hide || [])
  const root = src.root
  const sec = Object.fromEntries(SECTIONS.map((id, n) => [id, { id, n, title: L.sec[id], items: [] }]))
  const add = (id, item) => sec[id].items.push(item)
  const gap = (id, what) => add(id, { t: 'gap', what })
  const table = (id, head, rows, title) => add(id, { t: 'table', title, head, rows: rows.map((r) => ({ ...r, ...sealed(r.seal, r.proof, `a row of "${title || id}"`) })) })
  const labelOf = new Map((spec.images || []).map((x) => [x.file, x]))
  const picture = (x, opts = {}) => {
    const r = inlineImage(resolve(root, x.file), opts)
    return r.uri ? { t: 'image', src: r.uri, label: x.label, caption: x.caption, date: x.date, version: x.version } : { t: 'gap', what: L.g.image(`${x.caption} (${r.why})`) }
  }
  const mechanicByName = new Map(src.mechanics.map((m) => [m.name, m]))

  // 0 cover
  add('cover', claim(spec.pitch, 'planned', undefined, 'codex'))

  // 1 vision and pillars
  if (src.gdd) {
    const g = src.gdd
    add('vision', claim(g.pitch, 'planned', undefined, 'gdd'))
    if (g.soul) add('vision', claim(g.soul, 'planned', undefined, 'gdd'))
    for (const p of g.pillars || []) add('vision', { ...claim(p, 'planned', undefined, 'gdd'), pillar: true })
  }

  // 2 the world
  const atlas = src.atlas
  if (atlas) {
    const a = atlas.spec
    add('world', claim(a.pitch, 'planned', undefined, 'atlas'))
    table('world', [L.t.place, L.t.region, L.t.does], (a.chapters || []).map((c) => ({ cells: [c.name, c.region ?? '', c.feature ?? ''], seal: 'planned' })), L.sec.world)
    const plates = (a.chapters || []).flatMap((c) => { const f = atlasImage(atlas, `${c.id}-plate`); return f ? [{ file: f, c }] : [] })
    if (plates.length) add('world', { t: 'grid', items: plates.map(({ file, c }) => { const r = inlineImage(file, { opaque: true, width: 640 }); return r.uri ? { t: 'image', src: r.uri, label: 'concept', caption: c.name } : { t: 'gap', what: L.g.image(`${c.name} (${r.why})`) } }) })
  }

  // 3 the project in three beats
  if (src.gdd?.loop?.length) src.gdd.loop.forEach((step, i) => add('beats', { ...claim(step, 'planned', undefined, 'gdd'), step: i + 1 }))

  // 4 mechanics: one sheet each
  const sheetsByName = new Map((spec.sheets || []).map((x) => [x.mechanic, x]))
  for (const name of sheetsByName.keys()) if (src.mechanics.length && !mechanicByName.has(name)) throw new Error(`sheets: no Mechanic named ${name} in the inventory`)
  for (const m of src.mechanics) {
    const x = sheetsByName.get(m.name) || {}
    const seal = x.seal ?? (m.spec.status === 'proposed' ? 'planned' : 'unseen')
    const missing = []
    const f = [[L.sheet.does, m.spec.summary]]
    for (const k of ['rule', 'control']) { if (x[k]) f.push([L.sheet[k], x[k]]); else missing.push(L.g.sheet[k]) }
    if (x.proof) f.push([L.sheet.proof, x.proof]); else missing.push(L.g.sheet.proof)
    f.push([L.sheet.where, (m.spec.where || []).join(' · ')])
    if (x.flag) f.push([L.sheet.flag, x.flag]); else missing.push(L.g.sheet.flag)
    let image = null
    if (x.image) image = picture(labelOf.get(x.image)); else missing.push(L.g.sheet.picture)
    add('mechanics', { t: 'sheet', title: m.spec.title || m.name, id: m.name, tag: m.spec.area, ...sealed(seal, x.proof, `the sheet of ${m.name}`), fields: f, missing, image, source: basename(m.file) })
  }

  // 5 economy, 10 sound, 11 money: the config's lists
  const cfg = src.config || {}
  const rowSeal = (r) => sealed(r.seal ?? 'unseen', r.proof, `the row "${r.name}"`)
  const rows = (key, secId, head, cells, title) => {
    if (!Array.isArray(cfg[key]) || !cfg[key].length) return
    cfg[key].forEach((r, i) => { if (!r || typeof r !== 'object' || r.name === undefined) throw new Error(`sources.config: ${key}[${i}] needs a name`) })
    table(secId, head, cfg[key].map((r) => ({ cells: cells(r), ...rowSeal(r) })), title)
  }
  rows('economy', 'economy', [L.t.name, L.t.value, L.t.note], (r) => [r.name, r.value ?? '', r.note ?? ''], L.sec.economy)
  rows('sound', 'sound', [L.t.name, L.t.when, L.t.origin, L.t.license], (r) => [r.name, r.when ?? '', r.origin ?? '', r.license ?? ''], L.sec.sound)
  rows('monetization', 'money', [L.t.name, L.t.value, L.t.onoff], (r) => [r.name, r.value ?? '', r.on === true ? L.t.on : r.on === false ? L.t.off : ''], L.sec.money)

  // 6 content: one sheet per cast member
  if (atlas) {
    const byId = new Map((spec.content || []).map((x) => [x.id, x]))
    const cast = atlas.spec.cast || []
    for (const id of byId.keys()) if (!cast.some((c) => c.id === id)) throw new Error(`content: ${id} is not in the cast of the atlas`)
    for (const c of cast) {
      const x = byId.get(c.id) || {}
      const state = x.state || '2d-only'
      const missing = []
      const f = [[L.sheet.role, c.look ?? ''], [L.sheet.state, state]]
      if (x.triangles) f.push([L.sheet.triangles, String(x.triangles)])
      if (x.origin) f.push([L.sheet.origin, x.origin])
      const file = atlasImage(atlas, `cast-${c.id}`)
      let sheet2d = null
      if (file) { const r = inlineImage(file, { opaque: false }); sheet2d = r.uri ? { t: 'image', src: r.uri, label: 'concept', caption: `${c.name}: ${L.sheet.sheet2d}` } : { t: 'gap', what: L.g.image(`${c.name} (${r.why})`) } } else missing.push(L.g.sheet.picture)
      let model = null
      if (D3.includes(state)) { if (x.model) model = picture(labelOf.get(x.model)); else missing.push(L.g.sheet.model) }
      add('content', { t: 'sheet', title: c.name, id: c.id, tag: state, ...sealed(x.seal ?? STATE_SEAL[state], x.proof, `the sheet of ${c.id}`), fields: f.filter(([, v]) => v), missing, image: sheet2d, image2: model, source: basename(atlas.file) })
    }
  }

  // 7 tales
  for (const tl of src.tales) {
    const t = tl.spec
    const page = tale(tl)
    add('tales', { t: 'tale', title: t.title, pitch: t.pitch, name: tl.name, ...sealed('planned', undefined, `the tale ${tl.name}`), scenes: (t.scenes || []).map((s) => ({ title: s.title, first: (s.lines || [])[0]?.text ?? '', seconds: s.duration })), cast: (t.cast || []).map((c) => c.name), link: page?.ok ? page.link : null, embed: Boolean(spec.embedTales) && page?.ok })
    if (page && !page.ok) gap('tales', L.g.page(tl.name, page.why))
  }

  // 8 art direction
  if (atlas?.spec.style) {
    const st = atlas.spec.style
    if (st.look) add('art', { ...claim(`${L.art.look}: ${st.look}`, 'planned', undefined, 'atlas') })
    if ((st.palette || []).length) add('art', { t: 'swatches', colors: st.palette, title: L.art.palette, ...sealed('planned') })
    if ((st.avoid || []).length) add('art', claim(`${L.art.avoid}: ${st.avoid.join(', ')}`, 'planned', undefined, 'atlas'))
  }

  // 12 phases and what comes next
  if (src.gdd?.systems?.length) table('phases', [L.t.system, L.t.status], src.gdd.systems.map((s) => ({ cells: [s.name, L.status[s.status] ?? s.status], seal: GDD_SEAL[s.status] ?? 'unseen' })), L.sec.phases)
  for (const n of spec.next || []) add('phases', claim(n, 'planned', undefined, 'codex'))

  // 13 decisions, questions, risks
  if (src.decisions.length) {
    let d = 0, q = 0, r = 0
    const D = [], Q = [], R = []
    for (const rt of src.decisions) {
      const s = rt.spec
      D.push({ ...claim(`${s.date} · ${s.title}: ${s.recommendation}`, 'planned', undefined, basename(rt.file)), num: `D${++d}` })
      for (const o of s.owner || []) Q.push({ ...claim(`${o.question} (${L.open.recommended}: ${o.recommended})`, 'unsourced', undefined, basename(rt.file)), num: `Q${++q}` })
      for (const f of s.facts || []) if (f.verdict !== 'ok') R.push({ ...claim(`${f.claim} (${L.open.verdict[f.verdict] ?? f.verdict}) · ${f.source}`, 'unsourced', undefined, basename(rt.file)), num: `R${++r}` })
    }
    for (const o of src.gdd?.open || []) Q.push({ ...claim(`${o.question} (${L.open.recommended}: ${o.recommended})`, 'unsourced', undefined, 'gdd'), num: `Q${++q}` })
    add('open', { t: 'group', title: L.open.decisions, items: D })
    if (Q.length) add('open', { t: 'group', title: L.open.questions, items: Q, fold: Q.length > 8 })
    if (R.length) add('open', { t: 'group', title: L.open.risks, items: R, fold: R.length > 8 })
  }

  // by hand: statements the sources do not hold, pictures, gaps the author knows of
  for (const c of spec.claims || []) add(c.section, claim(c.text, c.seal, c.proof, c.source))
  // a picture a sheet already shows is not drawn twice in the section of the sheets
  for (const x of spec.images || []) if (!(['mechanics', 'content'].includes(x.section) && ((spec.sheets || []).some((s) => s.image === x.file) || (spec.content || []).some((s) => s.model === x.file)))) add(x.section, picture(x))
  for (const g of spec.gaps || []) gap(g.section, g.what)

  // the rule that keeps the book honest: nothing is left empty, a gap says what is missing
  const claimed = (it) => ['claim', 'table', 'sheet', 'swatches', 'tale', 'group'].includes(it.t)
  for (const id of SECTIONS) {
    if (id === 'cover') continue
    if (!sec[id].items.some(claimed)) gap(id, L.g[id])
  }
  if (!(spec.next || []).length && sec.phases.items.some(claimed)) gap('phases', L.g.next)

  const list = SECTIONS.filter((id) => !hidden.has(id)).map((id) => sec[id])
  return { name: doc.metadata.name, title: spec.title, pitch: spec.pitch, version: spec.version, date: spec.date || today, language: spec.language || 'en', L, sections: list, hidden: [...hidden], embedTales: Boolean(spec.embedTales), sourceTales: src.tales }
}

/** Every statement of the book, flattened: [{ seal }]. Rows, sheets, swatches and tales are statements too. */
export function statements(book) {
  const out = []
  const visit = (it) => {
    if (it.t === 'table') it.rows.forEach((r) => out.push(r))
    else if (it.t === 'group') it.items.forEach(visit)
    else if (['claim', 'sheet', 'swatches', 'tale'].includes(it.t)) out.push(it)
  }
  book.sections.forEach((s) => s.items.forEach(visit))
  return out
}
/** The gaps: a section's, and a sheet that lacks fields counts once. */
export const gapsOf = (book) => book.sections.flatMap((s) => s.items.filter((i) => i.t === 'gap' || (i.t === 'sheet' && i.missing.length)))
