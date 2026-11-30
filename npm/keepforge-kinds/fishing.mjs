// Fishing — a game's fishing as data: the rarities and their chances, the fish (where, when, how rare), the rods, the
// baits and their recipes, the special areas (a mystical spot, a reef) with the rule that opens each, and the fishing
// level. Shaped after Mar Sem Fim's Config (Pesca3Tempos, PescaVaras, PescaIsca, PescaMisticos, PescaRecife,
// PescaNivel); `export` gives that shape back.
import { among, ID, ids, int, list, map, num, obj, str, unique } from './schema.mjs'

const recipe = obj(['station', 'cost'], { station: str, level: int(1), makes: int(1), cost: map(int(1)) })
const HOUR = { type: 'string', enum: ['day', 'night', 'any'] }
const WEATHER = { type: 'string', enum: ['clear', 'fog', 'storm', 'warning'] }

// what only the engine reads (a localization key, a glow, a marker's sizes): carried as it is to the export, never checked
const GAME = { type: 'object', description: 'fields only the game reads, exported as they are' }
const SHAPES = ['all', 'fish-table', 'rods', 'baits', 'mystic-spots', 'level']

// every part is optional but the title: a file may hold only the mystical spots, whose fish are in another Pesca
const schema = obj(['title'], {
  title: str,
  game: { type: 'object', additionalProperties: GAME, description: 'per export shape (mystic-spots, level…), the fields only the game reads' },
  rarities: list(obj(['id', 'chance'], {
    id: ID, chance: num({ exclusiveMinimum: 0, maximum: 100 }), resistance: num({ minimum: 0, maximum: 1 }), color: list(int(0, { maximum: 255 }), { minItems: 3 }),
    zoneHalf: num({ exclusiveMinimum: 0, maximum: 1, description: 'the tension bar\'s safe zone: half its width (0–1)' }),
    zoneSpeed: num({ exclusiveMinimum: 0, description: 'how fast the safe zone moves' }),
  }), { minItems: 1 }),
  tension: map(num(), { description: 'the tension bar\'s other numbers (fill, drain, escape…)' }),
  cast: map(num(), { description: 'the cast meter\'s numbers (speed, sweet spot, upgrades…)' }),
  mutations: list(obj(['id', 'mult'], {
    id: ID, name: str, mult: num({ exclusiveMinimum: 0, description: 'what it multiplies the price by' }), chance: num({ exclusiveMinimum: 0, maximum: 100 }),
    when: obj([], { hour: HOUR, weathers: list(WEATHER, { minItems: 1 }), tides: list(ID, { minItems: 1 }), afterStorm: { type: 'boolean' } }),
  })),
  fish: list(obj(['id', 'rarity', 'weight', 'price'], {
    id: ID,
    rarity: { ...ID, description: 'the id of one of the rarities' },
    weight: num({ exclusiveMinimum: 0, description: 'kg, an average fish' }),
    price: int(0),
    item: { ...ID, description: 'the item of the pack it becomes (sardine, mackerel, tuna…)' },
    zones: list(str, { minItems: 1 }),
    hour: HOUR,
    kind: { type: 'string', enum: ['normal', 'fantastic', 'extra', 'enchanted'] },
    only: { ...ID, description: 'the id of the one area where it bites' },
  }), { minItems: 1 }),
  rods: list(obj(['id', 'reach', 'zone', 'luck'], { id: ID, reach: num({ exclusiveMinimum: 0 }), zone: num({ minimum: 0 }), luck: num({ minimum: 0 }), level: int(1), recipe })),
  caps: obj([], { reach: num({ exclusiveMinimum: 0 }), zone: num({ minimum: 0 }), luck: num({ minimum: 0 }) }),
  baits: list(obj(['id', 'boosts'], {
    id: ID, boosts: map(num({ exclusiveMinimum: 0 })), storm: map(num({ exclusiveMinimum: 0 })), level: int(1), recipe,
    weather: map(num({ exclusiveMinimum: 0 }), { description: 'a multiplier per weather (clear, fog, storm…)' }),
    tide: map(num({ exclusiveMinimum: 0 }), { description: 'a multiplier per tide (big, mid, calm…)' }),
    phases: map(num({ exclusiveMinimum: 0 }), { description: 'a multiplier per phase of the moon' }),
    cap: num({ exclusiveMinimum: 0, description: 'the most the multipliers add up to' }),
  })),
  areas: list(obj(['id', 'center', 'radius'], {
    id: ID,
    type: { type: 'string', enum: ['mystic', 'reef', 'zone'], description: 'a mystical spot, a reef that opens later, or a plain zone' },
    name: str,
    game: GAME,
    center: obj(['x', 'z'], { x: num(), z: num() }),
    radius: num({ exclusiveMinimum: 0 }),
    level: int(1),
    boost: num({ exclusiveMinimum: 0 }),
    pity: int(1, { description: 'casts without a catch of the pool, then the next bite is one' }),
    when: obj([], { hour: HOUR, weathers: list(WEATHER, { minItems: 1 }), afterStorm: { type: 'boolean' }, baits: list(ID, { minItems: 1 }), crafted: { type: 'boolean' } }),
    pool: list(ID, { minItems: 1 }),
    unlock: obj([], { albumComplete: { type: 'boolean' }, level: int(1) }),
    marker: obj([], { buoys: int(0), ring: num({ minimum: 0 }), beam: obj([], { width: num({ minimum: 0 }), height: num({ minimum: 0 }) }), near: num({ minimum: 0 }), far: num({ minimum: 0 }) }),
    refusals: map(str, { description: 'why a cast here is refused: a code and the text key the player is shown' }),
  })),
  level: obj(['max', 'milestones'], { max: int(1), milestones: list(int(1), { minItems: 1 }), xpByRarity: list(int(0)), unlocks: map(int(1)) }),
})

function rules(s) {
  const e = []
  const rarities = ids(s.rarities), fish = ids(s.fish), rods = ids(s.rods), baits = ids(s.baits), areas = ids(s.areas)
  const items = [...new Set((s.fish || []).map((f) => f.item).filter(Boolean))]
  e.push(...unique(s.mutations, ['spec', 'mutations'], 'mutation'))
  ;(s.areas || []).forEach((a, i) => { if (a.marker && a.marker.near > a.marker.far) e.push({ path: ['spec', 'areas', i, 'marker'], msg: `marker: near ${a.marker.near} is beyond far ${a.marker.far}` }) })
  ;(s.baits || []).forEach((b, i) => { for (const k of ['weather', 'tide', 'phases']) if (b.cap !== undefined) for (const [w, v] of Object.entries(b[k] || {})) if (v > b.cap) e.push({ path: ['spec', 'baits', i, k, w], msg: `${k} ${w} ×${v} is above the bait's cap ×${b.cap}` }) })
  e.push(...unique(s.rarities, ['spec', 'rarities'], 'rarity'), ...unique(s.fish, ['spec', 'fish'], 'fish'), ...unique(s.rods, ['spec', 'rods'], 'rod'), ...unique(s.baits, ['spec', 'baits'], 'bait'), ...unique(s.areas, ['spec', 'areas'], 'area'))
  const sum = (s.rarities || []).reduce((t, r) => t + (r.chance || 0), 0)
  if (s.rarities && Math.abs(sum - 100) > 1e-6) e.push({ path: ['spec', 'rarities'], msg: `the rarities' chances add up to ${+sum.toFixed(6)}, not 100` })
  ;(s.fish || []).forEach((f, i) => {
    if (!rarities.includes(f.rarity)) e.push({ path: ['spec', 'fish', i, 'rarity'], msg: `rarity ${JSON.stringify(f.rarity)} is not one of ${rarities.join(', ')}` })
    if (f.only && !areas.includes(f.only)) e.push({ path: ['spec', 'fish', i, 'only'], msg: `only ${JSON.stringify(f.only)} is not one of the areas (${areas.join(', ') || 'none'})` })
  })
  for (const [key, what] of [['boosts', 'boosts'], ['storm', 'storm']]) {
    ;(s.baits || []).forEach((b, i) => Object.keys(b[key] || {}).forEach((k) => {
      if (!fish.includes(k) && !items.includes(k)) e.push({ path: ['spec', 'baits', i, key, k], msg: `${what} ${JSON.stringify(k)}: neither a fish nor the item of one` })
    }))
  }
  ;(s.areas || []).forEach((a, i) => {
    // with no fish (or baits) of its own, a spot's pool (or baits) are another Pesca's: checked in the pack (refs)
    if (s.fish) e.push(...among(a.pool, fish, ['spec', 'areas', i, 'pool'], 'a fish', 'the fish'))
    if (s.baits) e.push(...among(a.when?.baits, baits, ['spec', 'areas', i, 'when', 'baits'], 'a bait', 'the baits'))
    if (a.when?.crafted && a.when?.baits) e.push({ path: ['spec', 'areas', i, 'when'], msg: 'when: `crafted` (any crafted bait) and a list of `baits` say two things: keep one' })
  })
  const L = s.level
  if (L) {
    const m = L.milestones || []
    if (m[0] !== 1) e.push({ path: ['spec', 'level', 'milestones'], msg: 'the first milestone is 1 (where a player starts)' })
    m.forEach((x, i) => {
      if (i && x <= m[i - 1]) e.push({ path: ['spec', 'level', 'milestones', i], msg: `milestone ${x} is not above ${m[i - 1]}` })
      if (x > L.max) e.push({ path: ['spec', 'level', 'milestones', i], msg: `milestone ${x} is above the max level ${L.max}` })
    })
    if (L.xpByRarity && L.xpByRarity.length !== rarities.length) e.push({ path: ['spec', 'level', 'xpByRarity'], msg: `${L.xpByRarity.length} values for ${rarities.length} rarities` })
    for (const [k, v] of Object.entries(L.unlocks || {})) {
      if (![...rods, ...baits, ...areas].includes(k)) e.push({ path: ['spec', 'level', 'unlocks', k], msg: `unlocks ${JSON.stringify(k)}: not a rod, a bait or an area` })
      if (v > L.max) e.push({ path: ['spec', 'level', 'unlocks', k], msg: `level ${v} is above the max level ${L.max}` })
    }
    for (const [list_, what] of [[s.rods, 'rods'], [s.baits, 'baits'], [s.areas, 'areas']]) {
      ;(list_ || []).forEach((x, i) => { if (x.level > L.max) e.push({ path: ['spec', what, i, 'level'], msg: `level ${x.level} is above the max level ${L.max}` }) })
    }
  }
  if (s.caps) {
    ;(s.rods || []).forEach((r, i) => ['reach', 'zone', 'luck'].forEach((k) => {
      if (s.caps[k] !== undefined && r[k] > s.caps[k]) e.push({ path: ['spec', 'rods', i, k], msg: `${k} ${r[k]} is above the cap ${s.caps[k]}` })
    }))
  }
  return e
}

const night = (h) => (h === 'night' ? true : h === 'day' ? false : undefined)
const same = (xs) => (xs.length && xs.every((x) => x === xs[0]) ? xs[0] : undefined)

// Config/PescaMisticos: the mystical spots, their shared numbers on top (radius, level, boost, pity), each spot's rule
function mysticSpots(s) {
  const spots = (s.areas || []).filter((a) => a.type === 'mystic')
  const top = { radius: same(spots.map((a) => a.radius)), nivelMin: same(spots.map((a) => a.level)), boost: same(spots.map((a) => a.boost)), guarantee: same(spots.map((a) => a.pity)) }
  return {
    ...top,
    ...s.game?.['mystic-spots'],
    spots: spots.map((a) => ({
      id: a.id,
      center: a.center,
      radius: top.radius === undefined ? a.radius : undefined,
      nivelMin: top.nivelMin === undefined ? a.level : undefined,
      boost: top.boost === undefined ? a.boost : undefined,
      guarantee: top.guarantee === undefined ? a.pity : undefined,
      rule: a.when && { night: night(a.when.hour), weathers: a.when.weathers, afterStorm: a.when.afterStorm, baits: a.when.baits, crafted: a.when.crafted },
      pool: a.pool,
      marker: a.marker, refusals: a.refusals,
      ...a.game,
    })),
  }
}

// the game's own shape (Mar Sem Fim's Config): a rarity is a tier number, a fish row says baseWeight, basePrice, packSpecies…
function exportPesca(s, doc, { shape = 'all' } = {}) {
  if (!SHAPES.includes(shape)) throw new Error(`Fishing exports as ${SHAPES.join(', ')}, not ${shape}`)
  if (shape === 'mystic-spots') return mysticSpots(s)
  const all = exportAll(s)
  if (shape === 'fish-table') return { rarities: all.rarities, fish: all.fish, mutations: all.mutations, tension: s.tension, ...s.game?.['fish-table'] }
  if (shape === 'rods') return { rods: all.rods, caps: all.caps, ...s.game?.rods }
  if (shape === 'baits') return { baits: all.baits.filter((b) => !b.crafted).map(({ crafted, ...b }) => b), crafted: all.baits.filter((b) => b.crafted).map(({ crafted, ...b }) => b), ...s.game?.baits }
  if (shape === 'level') return { ...all.level, ...s.game?.level }
  return all
}

function exportAll(s) {
  const tier = Object.fromEntries((s.rarities || []).map((r, i) => [r.id, i + 1]))
  return {
    rarities: s.rarities?.map((r) => ({ id: r.id, chance: r.chance, color: r.color, resistance: r.resistance, zoneHalf: r.zoneHalf, zoneSpeed: r.zoneSpeed })),
    mutations: s.mutations?.map((m) => ({ id: m.id, mult: m.mult, chance: m.chance, when: m.when && { night: night(m.when.hour), weathers: m.when.weathers, tides: m.when.tides, afterStorm: m.when.afterStorm } })),
    fish: s.fish?.map((f) => ({
      id: f.id, tier: tier[f.rarity], baseWeight: f.weight, basePrice: f.price, packSpecies: f.item, zones: f.zones,
      night: night(f.hour),
      fantastic: f.kind === 'fantastic' || undefined, extra: f.kind === 'extra' || undefined, encantado: f.kind === 'enchanted' || undefined,
      recifeOnly: f.only ? true : undefined,
    })),
    rods: s.rods?.map((r) => ({ id: r.id, reach: r.reach, zone: r.zone, luck: r.luck, minLevel: r.level, recipe: r.recipe && { cost: r.recipe.cost, station: r.recipe.station, level: r.recipe.level } })),
    caps: s.caps,
    baits: (s.baits || []).map((b) => ({ item: b.id, mult: b.boosts, storm: b.storm, weather: b.weather, tide: b.tide, phases: b.phases, cap: b.cap, minLevel: b.level, crafted: !!b.recipe })),
    spots: s.areas?.map((a) => ({
      id: a.id, center: a.center, radius: a.radius, boost: a.boost, guarantee: a.pity, nivelMin: a.level, pool: a.pool,
      rule: a.when && { night: night(a.when.hour), weathers: a.when.weathers, afterStorm: a.when.afterStorm, baits: a.when.baits, crafted: a.when.crafted },
    })),
    level: s.level && { maxLevel: s.level.max, milestones: s.level.milestones, xpByTier: s.level.xpByRarity, unlocks: s.level.unlocks },
  }
}

const COLOR = (r) => (r?.color ? `rgb(${r.color.join(',')})` : 'var(--dna-acc)')
const HOUR_MARK = { night: '🌙', day: '☀️' }
const KIND_MARK = { fantastic: '✨', extra: '🌊', enchanted: '🧜' }
function draw(s, doc, esc) {
  const byRarity = (s.rarities || []).map((r) => [r, (s.fish || []).filter((f) => f.rarity === r.id)])
  const fishChip = (f) => `<span class="dna-chip" title="${esc(`${f.weight} kg · ${f.price}${f.zones ? ` · ${f.zones.join(', ')}` : ''}`)}">${esc(f.id.replace(/_/g, ' '))}${f.hour && HOUR_MARK[f.hour] ? ` ${HOUR_MARK[f.hour]}` : ''}${KIND_MARK[f.kind] ? ` ${KIND_MARK[f.kind]}` : ''}</span>`
  const rows = byRarity.map(([r, fs]) => `<tr><th><span class="dna-dot" style="background:${COLOR(r)}"></span>${esc(r.id)}<div class="dna-mut">${r.chance}%</div></th><td>${fs.map(fishChip).join(' ') || '<span class="dna-mut">—</span>'}</td></tr>`).join('')
  const rods = s.rods?.length ? `<h4 class="dna-h">Rods</h4><div class="dna-grid">${s.rods.map((r) => `<div class="dna-card"><b>${esc(r.id)}</b><div class="dna-mut">reach ×${r.reach} · zone +${r.zone} · luck +${r.luck}${r.level ? ` · level ${r.level}` : ''}</div>${r.recipe ? `<div class="dna-mut">🔨 ${esc(r.recipe.station)}: ${Object.entries(r.recipe.cost).map(([k, v]) => `${v} ${esc(k)}`).join(', ')}</div>` : ''}</div>`).join('')}</div>` : ''
  const baits = s.baits?.length ? `<h4 class="dna-h">Baits</h4><div class="dna-grid">${s.baits.map((b) => `<div class="dna-card"><b>${esc(b.id)}</b><div class="dna-mut">${Object.entries(b.boosts).map(([k, v]) => `${esc(k)} ×${v}`).join(', ')}${b.storm ? ` · ⛈ ${Object.entries(b.storm).map(([k, v]) => `${esc(k)} ×${v}`).join(', ')}` : ''}${b.level ? ` · level ${b.level}` : ''}</div></div>`).join('')}</div>` : ''
  const areas = s.areas?.length ? `<h4 class="dna-h">Areas</h4><div class="dna-grid">${s.areas.map((a) => `<div class="dna-card"><b>${esc(a.name || a.id)}</b><div class="dna-mut">(${a.center.x}, ${a.center.z}) r ${a.radius}${a.level ? ` · level ${a.level}` : ''}${a.pity ? ` · pity ${a.pity}` : ''}${a.boost ? ` · ×${a.boost}` : ''}</div>${a.when ? `<div class="dna-mut">${[a.when.hour && HOUR_MARK[a.when.hour], a.when.weathers?.join('/'), a.when.afterStorm && 'after a storm', a.when.baits?.join(' or '), a.when.crafted && 'a crafted bait'].filter(Boolean).map(esc).join(' · ')}</div>` : ''}${a.pool ? `<div>${a.pool.map((p) => `<span class="dna-chip">${esc(p.replace(/_/g, ' '))}</span>`).join(' ')}</div>` : ''}</div>`).join('')}</div>` : ''
  const level = s.level ? `<h4 class="dna-h">Fishing level</h4><div class="dna-steps-row">${s.level.milestones.map((m) => `<span class="dna-chip">${m}${Object.entries(s.level.unlocks || {}).filter(([, v]) => v === m).map(([k]) => ` · ${esc(k)}`).join('')}</span>`).join(' → ')}</div>` : ''
  const table = s.rarities ? `<div class="dna-scroll"><table class="dna-table">${rows}</table></div>` : ''
  return `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${[s.fish && `${s.fish.length} fish`, s.rarities && `${s.rarities.length} rarities`, s.areas && `${s.areas.length} areas`].filter(Boolean).join(' · ')}</div>${table}${rods}${baits}${areas}${level}`
}

const refs = (s) => (s.areas || []).flatMap((a, i) => [
  ...(s.fish ? [] : (a.pool || []).map((id, j) => ({ path: ['spec', 'areas', i, 'pool', j], kind: 'Fishing', collection: 'fish', id }))),
  ...(s.baits ? [] : (a.when?.baits || []).map((id, j) => ({ path: ['spec', 'areas', i, 'when', 'baits', j], kind: 'Fishing', collection: 'baits', id }))),
])

// presented one rarity at a time: its row lit, its chance and its fish told
const present = {
  items: (s) => s.rarities || [], selector: '.dna-table tr',
  say: (r, i, s) => `${r.id} · ${r.chance}% · ${(s.fish || []).filter((f) => f.rarity === r.id).map((f) => f.id.replace(/_/g, ' ')).join(', ') || 'no fish'}`,
}

export default {
  schema, rules, refs, draw, present, export: exportPesca,
  ids: (s) => ({ fish: ids(s.fish), rarities: ids(s.rarities), rods: ids(s.rods), baits: ids(s.baits), areas: ids(s.areas), items: [...new Set((s.fish || []).map((f) => f.item).filter(Boolean))] }),
}

// ---- the old (Portuguese) names, rewritten by dna migrate-names ----------------------------------------------------
const SHAPE_WAS = { pesca3tempos: 'fish-table', varas: 'rods', isca: 'baits', misticos: 'mystic-spots', nivel: 'level' }
export function migrate(doc, h) {
  const spec = h.at(doc.contents, 'spec')
  h.each(h.at(spec, 'fish'), (f) => h.mapValue(h.at(f, 'kind'), { encantado: 'enchanted' }))
  h.each(h.at(spec, 'areas'), (a) => h.mapValue(h.at(a, 'type'), { mistico: 'mystic', recife: 'reef', zona: 'zone' }))
  h.renameKeys(h.at(spec, 'game'), SHAPE_WAS)
}
export { SHAPE_WAS }
