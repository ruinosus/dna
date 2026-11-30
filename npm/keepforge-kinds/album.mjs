// Album — a sticker album of a game's creatures: one page per region with its species (each sticker's number is its
// place, #01 on), the reward of a full page, the hints a player is given, and tabs that open later. In a pack its
// species are the fish of a Fishing, and a page's zones are where its fish bite. Shaped after Mar Sem Fim's AlbumV2.
import { ID, ids, int, list, obj, str } from './schema.mjs'

const schema = obj(['title', 'pages'], {
  title: str,
  fishing: { ...ID, description: 'the metadata.name of the Fishing its species come from' },
  pageSize: int(1),
  hints: list({ type: 'string', enum: ['zone', 'hour', 'bait', 'neighbour'] }, { uniqueItems: true, description: 'neighbour: the sticker before it tells where to look' }),
  pity: obj(['after'], { after: int(1, { description: 'catches without a new sticker, then a new species is favoured' }), boost: { type: 'number', exclusiveMinimum: 0 } }),
  titles: list(obj(['set', 'title'], { set: { ...ID, description: 'a page id, or all' }, title: str })),
  bits: { type: 'object', additionalProperties: int(0), description: 'each species\' bit in the saved mask: fixed for good' },
  pages: list(obj(['id', 'species'], { id: ID, title: str, zones: list(str, { minItems: 1 }), species: list(ID, { minItems: 1 }), reward: obj([], { title: str }) }), { minItems: 1 }),
  locked: list(obj(['id', 'unlock'], {
    id: ID, title: str, species: list(ID), slots: int(1),
    unlock: obj([], { albumComplete: { type: 'boolean' }, level: int(1) }),
  })),
})

const where = (s) => [...(s.pages || []).flatMap((p, i) => (p.species || []).map((sp, j) => [sp, ['spec', 'pages', i, 'species', j]])),
  ...(s.locked || []).flatMap((p, i) => (p.species || []).map((sp, j) => [sp, ['spec', 'locked', i, 'species', j]]))]

function rules(s) {
  const e = [], seen = new Map()
  for (const [sp, path] of where(s)) {
    if (seen.has(sp)) e.push({ path, msg: `species ${JSON.stringify(sp)} is already a sticker (${seen.get(sp)})` })
    else seen.set(sp, `#${String(seen.size + 1).padStart(2, '0')}`)
  }
  const pageIds = new Set()
  ;[...(s.pages || []), ...(s.locked || [])].forEach((p, i) => { if (pageIds.has(p.id)) e.push({ path: i < (s.pages || []).length ? ['spec', 'pages', i, 'id'] : ['spec', 'locked', i - s.pages.length, 'id'], msg: `page ${JSON.stringify(p.id)} is there twice` }); pageIds.add(p.id) })
  // a sticker's bit is fixed for good: every species has one, and no two share it
  if (s.bits) {
    const byBit = new Map()
    for (const [sp, path] of where(s)) if (s.bits[sp] === undefined) e.push({ path, msg: `${sp} has no bit in bits` })
    for (const [sp, b] of Object.entries(s.bits)) { if (byBit.has(b)) e.push({ path: ['spec', 'bits', sp], msg: `bit ${b} is already ${byBit.get(b)}'s` }); else byBit.set(b, sp); if (!seen.has(sp)) e.push({ path: ['spec', 'bits', sp], msg: `${sp} is no sticker of the album` }) }
  }
  ;(s.titles || []).forEach((t, i) => { if (t.set !== 'all' && !pageIds.has(t.set)) e.push({ path: ['spec', 'titles', i, 'set'], msg: `${JSON.stringify(t.set)} is no page (nor all)` }) })
  if (s.pageSize) (s.pages || []).forEach((p, i) => { if (p.species.length > s.pageSize) e.push({ path: ['spec', 'pages', i, 'species'], msg: `${p.species.length} species on a page of ${s.pageSize}` }) })
  ;(s.locked || []).forEach((t, i) => {
    if (!t.unlock.albumComplete && !t.unlock.level) e.push({ path: ['spec', 'locked', i, 'unlock'], msg: 'unlock says nothing: albumComplete: true, a level, or both' })
    if (t.slots && (t.species || []).length > t.slots) e.push({ path: ['spec', 'locked', i, 'species'], msg: `${t.species.length} species for ${t.slots} slots` })
  })
  return e
}

// every species is a fish of the Fishing (the one named, or the pack's); a page's zones hold each of its fish
const refs = (s) => where(s).map(([id, path]) => ({ path, kind: 'Fishing', collection: 'fish', id, in: s.fishing, soft: !s.fishing }))
function packRules(s, find) {
  const fishing = find('Fishing', s.fishing), e = []
  if (!fishing) return e
  const fish = Object.fromEntries((fishing.spec.fish || []).map((f) => [f.id, f]))
  ;(s.pages || []).forEach((p, i) => {
    if (!p.zones) return
    p.species.forEach((sp, j) => {
      const f = fish[sp]
      if (f?.zones && !f.zones.some((z) => p.zones.includes(z))) e.push({ path: ['spec', 'pages', i, 'species', j], msg: `${sp} bites in ${f.zones.join(', ')}: none of the page's zones (${p.zones.join(', ')})` })
    })
  })
  return e
}

function draw(s, doc, esc) {
  let n = 0
  const sticker = (sp) => `<div class="dna-sticker"><b>#${String(++n).padStart(2, '0')}</b><span>${esc(sp.replace(/_/g, ' '))}</span></div>`
  const pages = s.pages.map((p) => `<div class="dna-card"><div class="dna-row"><b>${esc(p.title || p.id)}</b><span class="dna-mut">${p.zones ? esc(p.zones.join(' · ')) : ''}</span></div><div class="dna-stickers">${p.species.map(sticker).join('')}</div>${p.reward?.title ? `<div class="dna-reward">🏅 ${esc(p.reward.title)}</div>` : ''}</div>`).join('')
  const locked = (s.locked || []).map((t) => {
    const empty = Math.max(0, (t.slots || 0) - (t.species || []).length)
    return `<div class="dna-card dna-locked"><div class="dna-row"><b>🔒 ${esc(t.title || t.id)}</b><span class="dna-mut">${[t.unlock.albumComplete && 'full album', t.unlock.level && `level ${t.unlock.level}`].filter(Boolean).join(' or ')}</span></div><div class="dna-stickers">${(t.species || []).map(sticker).join('')}${'<div class="dna-sticker dna-soon"><b>?</b><span>soon</span></div>'.repeat(empty)}</div></div>`
  }).join('')
  return `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${s.pages.length} pages · ${where(s).length} stickers${s.hints ? ` · hints: ${esc(s.hints.join(', '))}` : ''}</div><div class="dna-grid">${pages}${locked}</div>`
}

const exportAlbum = (s) => ({
  pages: s.pages.map((p) => ({ id: p.id, zones: p.zones, species: p.species, reward: p.reward?.title && { kind: 'title', title: p.reward.title } })),
  encantadas: s.locked?.[0] && { id: s.locked[0].id, unlockLevel: s.locked[0].unlock.level, slots: s.locked[0].slots, species: s.locked[0].species },
  hintFields: s.hints,
  pageSize: s.pageSize,
  pity: s.pity, titles: s.titles, bits: s.bits,
})

const present = {
  items: (s) => [...s.pages, ...(s.locked || [])], selector: '.dna-grid > .dna-card',
  say: (p) => `${p.title || p.id} · ${(p.species || []).length} species${p.reward?.title ? ` · 🏅 ${p.reward.title}` : ''}${p.unlock ? ` · 🔒 ${[p.unlock.albumComplete && 'full album', p.unlock.level && `level ${p.unlock.level}`].filter(Boolean).join(' or ')}` : ''}`,
}

export default { schema, rules, refs, packRules, draw, present, export: exportAlbum, ids: (s) => ({ species: where(s).map(([sp]) => sp), pages: ids(s.pages) }) }

// the old name of its one renamed field, rewritten by dna migrate-names
export const migrate = (doc, h) => h.renameKeys(h.at(doc.contents, 'spec'), { pesca: 'fishing' })
