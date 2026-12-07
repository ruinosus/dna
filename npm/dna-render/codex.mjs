// Codex — a project book, generated: a "bible" of a project (a game, a product, anything that needs one) made from what
// the project already has (a design document, an atlas of its world, tales, an inventory, decisions, a config, pictures)
// instead of a template filled in by hand. Every statement in it wears a SEAL that says how far it is from real, and a
// section with nothing to say stays on the page as a gap that names what is missing (skills/codex).
// It names no engine and no game: the sources are other Kinds of the pack (Gdd, Atlas, Tale, Game, Mechanic,
// Roundtable…), or paths. File: <name>.codex.dna.yaml
const str = { type: 'string', minLength: 1 }
const list = (items, more) => ({ type: 'array', items, ...more })
const obj = (required, properties, more) => ({ type: 'object', additionalProperties: false, required, properties, ...more })

/** The 14 sections, in order, numbered 0 to 13: [id, title]. */
export const SECTIONS = [
  ['cover', 'Cover'], ['vision', 'Vision and pillars'], ['world', 'The world'], ['beats', 'The project in three beats'],
  ['mechanics', 'Mechanics'], ['economy', 'Economy and progression'], ['content', 'Content'], ['tales', 'Tales'],
  ['art', 'Art direction'], ['screens', 'Screens and controls'], ['sound', 'Sound and music'], ['money', 'Monetization'],
  ['phases', 'Phases and what comes next'], ['open', 'Open decisions and risks'],
]
export const SECTION_IDS = SECTIONS.map(([id]) => id)
/** The seals: how far a statement is from real. `exists` needs a proof. */
export const SEALS = ['exists', 'unseen', 'planned', 'unsourced']
export const CONTENT_STATES = ['2d-only', 'concept', 'model', 'animated', 'in-game']
const SEAL = { type: 'string', enum: SEALS, description: 'exists: seen working (needs proof) · unseen: it is in the code or data, nobody saw it run · planned: decided, not done · unsourced: no source yet' }
const section = { type: 'string', enum: SECTION_IDS }
const REF = /^[A-Z][A-Za-z]+\/[a-z0-9_-]+$/ // <Kind>/<metadata.name>: another file of the pack
const SLOTS = { gdd: 'Gdd', atlas: 'Atlas' } // a ref in this slot is of this Kind; `tales` are Tale; the rest are paths

export const Codex = {
  schema: obj(['title', 'pitch'], {
    title: { ...str, description: 'the name of the project' },
    pitch: { ...str, description: 'the project in one sentence' },
    version: { type: 'string', description: 'the version the book describes (shown on the cover)' },
    date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'the date of the book; today when absent' },
    language: { type: 'string', enum: ['en', 'pt-BR'], description: 'the words of the page itself (the sources keep theirs); en when absent' },
    sources: obj([], {
      gdd: { ...str, description: 'the design document: a Gdd (Gdd/<name>) or a path' },
      atlas: { ...str, description: 'the world and its inhabitants: an Atlas (Atlas/<name>) or a path' },
      tales: list(str, { description: 'tales, each a Tale (Tale/<name>) or a path' }),
      inventory: { ...str, description: 'a folder with what exists (Game and Mechanic files)' },
      decisions: { ...str, description: 'a folder with the minutes of decisions (Roundtable files)' },
      config: { ...str, description: 'a file with the real numbers: economy, sound and monetization lists' },
    }),
    hide: list(section, { uniqueItems: true, description: 'sections to leave out (the cover stays)' }),
    embedTales: { type: 'boolean', description: 'show each tale page inside the book (a frame); a link otherwise' },
    claims: list(obj(['section', 'text', 'seal'], { section, text: str, seal: SEAL, proof: { type: 'string', description: 'how it was seen: needed by `exists`' }, source: { type: 'string', description: 'where it comes from' } }), { description: 'statements the sources do not hold, each with its seal' }),
    sheets: list(obj(['mechanic'], {
      mechanic: { ...str, description: 'the metadata.name of a Mechanic of the inventory' },
      seal: SEAL, proof: { type: 'string' },
      rule: { type: 'string', description: 'the rule, with numbers' },
      control: { type: 'string', description: 'what the player touches' },
      image: { type: 'string', description: 'a file listed in `images`' },
      flag: { type: 'string', description: 'its switch and the default, or "no flag"' },
    }), { description: 'what the inventory does not say about a mechanic' }),
    content: list(obj(['id'], {
      id: { ...str, description: 'a cast id of the Atlas' },
      state: { type: 'string', enum: CONTENT_STATES, description: '2d-only is a state, not a gap' },
      model: { type: 'string', description: 'a picture of the 3D model (a file listed in `images`)' },
      triangles: { type: 'integer', minimum: 1 },
      origin: { type: 'string', description: 'where it comes from and its license' },
      seal: SEAL, proof: { type: 'string' },
    }), { description: 'what the Atlas does not say about a character, a creature or an item' }),
    images: list(obj(['section', 'file', 'label', 'caption'], {
      section, file: str, caption: str,
      label: { type: 'string', enum: ['capture', 'concept'], description: 'capture: the project running · concept: reference art' },
      date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, version: { type: 'string' },
    }), { description: 'pictures, each labelled capture or concept (a capture says its date and version)' }),
    next: list(str, { description: 'the next steps' }),
    gaps: list(obj(['section', 'what'], { section, what: { ...str, description: 'what is missing' } }), { description: 'a gap you know of, written by hand' }),
  }),
  rules(s) {
    const e = []
    const hidden = new Set(s.hide || [])
    if (hidden.has('cover')) e.push({ path: ['spec', 'hide', (s.hide || []).indexOf('cover')], msg: 'the cover stays: a book without a cover has no name' })
    const sources = s.sources || {}
    for (const [slot, kind] of Object.entries(SLOTS)) {
      const v = sources[slot]
      if (v && REF.test(v) && v.split('/')[0] !== kind) e.push({ path: ['spec', 'sources', slot], msg: `${slot} is a ${kind}: "${v}" is a ${v.split('/')[0]}` })
    }
    ;(sources.tales || []).forEach((v, i) => { if (REF.test(v) && v.split('/')[0] !== 'Tale') e.push({ path: ['spec', 'sources', 'tales', i], msg: `a tale is a Tale: "${v}" is a ${v.split('/')[0]}` }) })
    const where = (path, what, sec) => { if (hidden.has(sec)) e.push({ path, msg: `${what} is for the section "${sec}", which is hidden` }) }
    const sealed = (x, path) => { if (x.seal === 'exists' && !String(x.proof || '').trim()) e.push({ path: [...path, 'proof'], msg: '`exists` says it was seen working: say how (proof)' }) }
    ;(s.claims || []).forEach((c, i) => { where(['spec', 'claims', i, 'section'], 'a claim', c.section); sealed(c, ['spec', 'claims', i]) })
    ;(s.gaps || []).forEach((g, i) => where(['spec', 'gaps', i, 'section'], 'a gap', g.section))
    const files = new Set((s.images || []).map((x) => x.file))
    ;(s.images || []).forEach((x, i) => {
      where(['spec', 'images', i, 'section'], 'a picture', x.section)
      if (x.label === 'capture' && (!x.date || !x.version)) e.push({ path: ['spec', 'images', i, 'label'], msg: 'a capture says its date and its version (a picture of the project running)' })
    })
    const seen = new Set()
    ;(s.sheets || []).forEach((x, i) => {
      if (seen.has(x.mechanic)) e.push({ path: ['spec', 'sheets', i, 'mechanic'], msg: `a sheet for ${x.mechanic} twice` })
      seen.add(x.mechanic)
      sealed(x, ['spec', 'sheets', i])
      if (x.image && !files.has(x.image)) e.push({ path: ['spec', 'sheets', i, 'image'], msg: `"${x.image}" is not in \`images\`: list it there, with its label` })
    })
    const ids = new Set()
    ;(s.content || []).forEach((x, i) => {
      if (ids.has(x.id)) e.push({ path: ['spec', 'content', i, 'id'], msg: `${x.id} twice` })
      ids.add(x.id)
      sealed(x, ['spec', 'content', i])
      if (x.model && !files.has(x.model)) e.push({ path: ['spec', 'content', i, 'model'], msg: `"${x.model}" is not in \`images\`: list it there, with its label` })
      if (['model', 'animated', 'in-game'].includes(x.state) && !x.triangles) e.push({ path: ['spec', 'content', i, 'triangles'], msg: `${x.state}: a model has a triangle count` })
      if (['model', 'animated', 'in-game'].includes(x.state) && !x.origin) e.push({ path: ['spec', 'content', i, 'origin'], msg: `${x.state}: say where it comes from and its license (origin)` })
    })
    return e
  },
  // a source that is a file of the pack, by Kind/name, is one that exists
  refs(s) {
    const r = []
    const src = s.sources || {}
    for (const slot of ['gdd', 'atlas']) if (REF.test(src[slot] || '')) r.push({ path: ['spec', 'sources', slot], kind: src[slot].split('/')[0], id: src[slot].split('/')[1] })
    ;(src.tales || []).forEach((v, i) => { if (REF.test(v)) r.push({ path: ['spec', 'sources', 'tales', i], kind: v.split('/')[0], id: v.split('/')[1] }) })
    return r
  },
  draw: (s, doc, esc) => {
    const hide = new Set(s.hide || [])
    const src = s.sources || {}
    return `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${esc(s.pitch)}</div>`
      + `<div>${Object.entries(src).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x) => `<span class="dna-chip">${esc(k)}: ${esc(x)}</span>`)).join(' ')}</div>`
      + `<ol class="dna-steps" start="0">${SECTIONS.map(([id, title]) => `<li>${hide.has(id) ? `<s>${esc(title)}</s> <span class="dna-mut">hidden</span>` : esc(title)}</li>`).join('')}</ol>`
  },
}
