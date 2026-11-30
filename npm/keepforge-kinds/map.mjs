// Map — a game's world as data: the zones the sea goes through (what each carries and how often), the islands, the
// biomes, the sites on them and the routes between. A place points at others by id; in a pack, a zone's species are
// fish of a Fishing and a biome's weathers are an Event's. Shaped after Mar Sem Fim's Config/Ocean (export `zones`).
import { ID, ids, int, list, map, num, obj, str } from './schema.mjs'

const GAME = { type: 'object', description: 'fields only the game reads, exported as they are' }
const SPAN = (what) => list(num(), { minItems: 2, maxItems: 2, description: `[min, max] ${what}` })
const WEIGHTS = map(num({ exclusiveMinimum: 0 }))
const AT = obj(['x', 'z'], { x: num(), z: num() })
const SHAPES = ['all', 'zones']

const schema = obj(['title'], {
  title: str,
  fishing: { ...ID, description: 'the metadata.name of the Fishing whose fish the zones hold' },
  order: list(ID, { minItems: 1, description: 'the zones in the order the world goes through them' }),
  seconds: SPAN('seconds a zone lasts'),
  zones: list(obj(['id'], {
    id: ID, name: str, biome: ID,
    level: SPAN('player level'),
    pvp: { type: 'string', enum: ['open', 'safe', 'duel'], description: 'fights between players: allowed, never, or by invitation' },
    every: map(num({ exclusiveMinimum: 0 })), species: WEIGHTS, debris: WEIGHTS, scenery: WEIGHTS,
    ambience: str, music: str, game: GAME,
  })),
  islands: list(obj(['id'], { id: ID, name: str, center: AT, radius: num({ exclusiveMinimum: 0 }), zone: ID, biome: ID, level: SPAN('player level'), roles: list(str), unlock: obj([], { level: int(1), quest: ID }), game: GAME })),
  biomes: list(obj(['id'], { id: ID, name: str, weathers: list(ID, { minItems: 1 }), ambience: str, game: GAME })),
  sites: list(obj(['id', 'at'], { id: ID, name: str, kind: str, at: { ...ID, description: 'the island or zone it is on' }, center: AT, radius: num({ exclusiveMinimum: 0 }), game: GAME })),
  routes: list(obj(['id', 'from', 'to'], { id: ID, name: str, from: ID, to: ID, through: list(ID), seconds: num({ exclusiveMinimum: 0 }), game: GAME })),
  game: GAME,
})

const GROUPS = ['zones', 'islands', 'biomes', 'sites', 'routes']
const span = (v, path, what) => (v && v[0] > v[1] ? [{ path, msg: `${what} [${v[0]}, ${v[1]}]: the min is above the max` }] : [])

function rules(s) {
  const e = [], seen = new Map()
  for (const g of GROUPS) (s[g] || []).forEach((x, i) => {
    if (seen.has(x.id)) e.push({ path: ['spec', g, i, 'id'], msg: `${x.id} is already a place (${seen.get(x.id)})` })
    else seen.set(x.id, g.replace(/s$/, ''))
  })
  const zones = ids(s.zones), biomes = ids(s.biomes), places = [...seen.keys()]
  const must = (v, known, path, what) => (v !== undefined && !known.includes(v) ? [{ path, msg: `${what} ${JSON.stringify(v)} is not one of the ${what === 'biome' ? 'biomes' : what === 'zone' ? 'zones' : 'places'} (${known.join(', ') || 'none'})` }] : [])
  ;(s.order || []).forEach((z, i) => e.push(...must(z, zones, ['spec', 'order', i], 'zone')))
  e.push(...span(s.seconds, ['spec', 'seconds'], 'seconds'))
  ;(s.zones || []).forEach((z, i) => { e.push(...span(z.level, ['spec', 'zones', i, 'level'], 'level'), ...must(z.biome, biomes, ['spec', 'zones', i, 'biome'], 'biome')) })
  ;(s.islands || []).forEach((x, i) => { e.push(...span(x.level, ['spec', 'islands', i, 'level'], 'level'), ...must(x.zone, zones, ['spec', 'islands', i, 'zone'], 'zone'), ...must(x.biome, biomes, ['spec', 'islands', i, 'biome'], 'biome')) })
  ;(s.sites || []).forEach((x, i) => e.push(...must(x.at, places, ['spec', 'sites', i, 'at'], 'place')))
  ;(s.routes || []).forEach((r, i) => {
    e.push(...must(r.from, places, ['spec', 'routes', i, 'from'], 'place'), ...must(r.to, places, ['spec', 'routes', i, 'to'], 'place'))
    ;(r.through || []).forEach((z, j) => e.push(...must(z, zones, ['spec', 'routes', i, 'through', j], 'zone')))
    if (r.from === r.to) e.push({ path: ['spec', 'routes', i, 'to'], msg: `a route from ${r.from} to itself` })
  })
  return e
}

// a zone's species are fish of the Fishing (the one named, or the pack's); a biome's weathers are an Event's
const refs = (s) => [
  ...(s.zones || []).flatMap((z, i) => Object.keys(z.species || {}).map((id) => ({ path: ['spec', 'zones', i, 'species', id], kind: 'Fishing', collection: 'fish', id, in: s.fishing, soft: !s.fishing }))),
  ...(s.biomes || []).flatMap((b, i) => (b.weathers || []).map((id, j) => ({ path: ['spec', 'biomes', i, 'weathers', j], kind: 'Event', collection: 'weather', id, soft: true }))),
]

// Config/Ocean: the zones in order, how long one lasts, and each zone's rhythm (`<what>Every`) and weights
function exportMap(s, doc, { shape = 'all' } = {}) {
  if (!SHAPES.includes(shape)) throw new Error(`Map exports as ${SHAPES.join(', ')}, not ${shape}`)
  if (shape === 'all') { const { title, ...rest } = s; return rest }
  return {
    zoneOrder: s.order ?? ids(s.zones),
    zoneSeconds: s.seconds,
    ...s.game?.zones,
    zones: Object.fromEntries((s.zones || []).map((z) => [z.id, {
      ...Object.fromEntries(Object.entries(z.every || {}).map(([k, v]) => [`${k}Every`, v])),
      debris: z.debris, scenery: z.scenery, species: z.species, ...z.game,
    }])),
  }
}

const weights = (w, esc) => Object.entries(w || {}).map(([k, v]) => `<span class="dna-chip">${esc(k.replace(/_/g, ' '))} ${v}</span>`).join(' ')
function draw(s, doc, esc) {
  const card = (x, line, body = '') => `<div class="dna-card"><b>${esc(x.name || x.id)}</b><div class="dna-mut">${line}</div>${body}</div>`
  const lv = (l) => (l ? `level ${l[0]}–${l[1]}` : '')
  const part = (g, title, fn) => (s[g]?.length ? `<h4 class="dna-h">${title} <span class="dna-mut">${s[g].length}</span></h4><div class="dna-grid">${s[g].map(fn).join('')}</div>` : '')
  return `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${GROUPS.filter((g) => s[g]?.length).map((g) => `${s[g].length} ${g}`).join(' · ')}${s.order ? ` · ${esc(s.order.join(' → '))}` : ''}</div>`
    + part('zones', 'Zones', (z) => card(z, [lv(z.level), z.pvp && `PvP ${z.pvp}`, z.biome].filter(Boolean).map(esc).join(' · '), `${z.species ? `<div>🐟 ${weights(z.species, esc)}</div>` : ''}${z.debris ? `<div>🪵 ${weights(z.debris, esc)}</div>` : ''}`))
    + part('islands', 'Islands', (x) => card(x, [x.center && `(${x.center.x}, ${x.center.z})`, x.radius && `r ${x.radius}`, lv(x.level), x.zone, x.biome].filter(Boolean).map(esc).join(' · '), x.roles ? `<div>${x.roles.map((r) => `<span class="dna-chip">${esc(r)}</span>`).join(' ')}</div>` : ''))
    + part('biomes', 'Biomes', (b) => card(b, esc((b.weathers || []).join(' · '))))
    + part('sites', 'Sites', (x) => card(x, [x.kind, `on ${x.at}`].filter(Boolean).map(esc).join(' · ')))
    + part('routes', 'Routes', (r) => card(r, `${esc(r.from)} → ${esc(r.to)}${r.through ? ` via ${esc(r.through.join(', '))}` : ''}${r.seconds ? ` · ${r.seconds} s` : ''}`))
}

const present = {
  items: (s) => GROUPS.flatMap((g) => s[g] || []), selector: '.dna-grid > .dna-card',
  say: (x) => [x.name || x.id, x.level && `level ${x.level[0]}–${x.level[1]}`, x.pvp && `PvP ${x.pvp}`, x.from && `${x.from} → ${x.to}`].filter(Boolean).join(' · '),
}

export default {
  schema, rules, refs, draw, present, export: exportMap,
  ids: (s) => ({ ...Object.fromEntries(GROUPS.map((g) => [g, ids(s[g])])), places: GROUPS.flatMap((g) => ids(s[g])) }),
}
