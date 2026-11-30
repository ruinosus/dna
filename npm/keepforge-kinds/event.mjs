// Event — what happens in a game's world, as data: the gameplay events its code fires (the names quests and sounds
// listen to, with the data each carries), the cycles (day and night, the tide, the moon), the waves, and the weather.
// Given the game's root, each event's name is found in the code (`code`). In a pack, a Quest step's event is one of
// these names and its filter names the event's data. Shaped after Mar Sem Fim's Config/Events, Tide and Sea.
import { ID, ids, int, list, map, num, obj, str, unique } from './schema.mjs'

const GAME = { type: 'object', description: 'fields only the game reads, exported as they are' }
const NAME = { type: 'string', pattern: '^[A-Z][A-Za-z0-9]+$', description: 'the name the code fires (FishCaught)' }

const schema = obj(['title'], {
  title: str,
  code: obj(['root', 'files'], { root: str, files: list({ type: 'string', pattern: '^(?!/)(?!.*\\.\\.)[^\\s]+$' }, { minItems: 1 }) }),
  events: list(obj(['id', 'name'], {
    id: ID, name: NAME,
    source: { ...str, description: 'who fires it (server/RodServer)' },
    data: map(str),
  })),
  cycles: list(obj(['id', 'length'], {
    id: ID, name: str,
    length: num({ exclusiveMinimum: 0, description: 'seconds of one whole turn' }),
    first: num({ minimum: 0, description: 'seconds before the first one' }),
    phases: list(obj(['id'], { id: ID, secs: num({ exclusiveMinimum: 0 }) }), { minItems: 1 }),
    seed: int(0), game: GAME,
  })),
  waves: list(obj(['id', 'amp', 'length', 'period'], { id: ID, amp: num({ minimum: 0 }), length: num({ exclusiveMinimum: 0 }), period: num({ exclusiveMinimum: 0 }), dir: num() })),
  weather: list(obj(['id'], {
    id: ID, name: str,
    weight: num({ exclusiveMinimum: 0 }),
    secs: list(num({ exclusiveMinimum: 0 }), { minItems: 2, maxItems: 2 }),
    during: list(ID, { minItems: 1, description: 'the phases of a cycle it can come in (night, big tide…)' }),
    after: list(ID, { minItems: 1, description: 'the weathers it can follow' }),
    effects: map(num()),
    game: GAME,
  })),
  game: GAME,
})

function rules(s) {
  const e = [...unique(s.events, ['spec', 'events'], 'event'), ...unique(s.cycles, ['spec', 'cycles'], 'cycle'), ...unique(s.waves, ['spec', 'waves'], 'wave'), ...unique(s.weather, ['spec', 'weather'], 'weather')]
  const names = new Map()
  ;(s.events || []).forEach((x, i) => { if (names.has(x.name)) e.push({ path: ['spec', 'events', i, 'name'], msg: `the name ${x.name} is already the event ${names.get(x.name)}` }); else names.set(x.name, x.id) })
  const phases = (s.cycles || []).flatMap((c) => ids(c.phases))
  ;(s.cycles || []).forEach((c, i) => {
    const secs = (c.phases || []).map((p) => p.secs)
    if (secs.length && secs.every((x) => x !== undefined)) {
      const sum = secs.reduce((a, b) => a + b, 0)
      if (Math.abs(sum - c.length) > 1e-6) e.push({ path: ['spec', 'cycles', i, 'phases'], msg: `the phases last ${+sum.toFixed(6)} s, not the cycle's ${c.length}` })
    }
  })
  const weathers = ids(s.weather)
  ;(s.weather || []).forEach((w, i) => {
    if (w.secs && w.secs[0] > w.secs[1]) e.push({ path: ['spec', 'weather', i, 'secs'], msg: `secs [${w.secs[0]}, ${w.secs[1]}]: the min is above the max` })
    ;(w.during || []).forEach((p, j) => { if (!phases.includes(p)) e.push({ path: ['spec', 'weather', i, 'during', j], msg: `${JSON.stringify(p)} is not a phase of a cycle (${phases.join(', ') || 'none'})` }) })
    ;(w.after || []).forEach((p, j) => { if (!weathers.includes(p)) e.push({ path: ['spec', 'weather', i, 'after', j], msg: `${JSON.stringify(p)} is not one of the weathers (${weathers.join(', ')})` }) })
  })
  return e
}

// each event's name is in the game's code
const mentions = (s) => (!s.code ? [] : (s.events || []).map((x, i) => ({ path: ['spec', 'events', i, 'name'], root: s.code.root, files: s.code.files, word: x.name })))

function draw(s, doc, esc) {
  const part = (list_, title, fn) => (list_?.length ? `<h4 class="dna-h">${title} <span class="dna-mut">${list_.length}</span></h4><div class="dna-grid">${list_.map(fn).join('')}</div>` : '')
  const card = (b, line) => `<div class="dna-card"><b>${b}</b><div class="dna-mut">${line}</div></div>`
  return `<div class="dna-title">${esc(s.title)}</div>`
    + part(s.events, 'Events', (x) => card(`⚡ ${esc(x.name)}`, [x.source, x.data && Object.keys(x.data).join(', ')].filter(Boolean).map(esc).join(' · ')))
    + part(s.cycles, 'Cycles', (c) => card(`🔁 ${esc(c.name || c.id)}`, `${c.length} s${c.phases ? ` · ${esc(c.phases.map((p) => `${p.id}${p.secs ? ` ${p.secs}s` : ''}`).join(' → '))}` : ''}`))
    + part(s.waves, 'Waves', (w) => card(`🌊 ${esc(w.id)}`, `amp ${w.amp} · length ${w.length} · period ${w.period}${w.dir !== undefined ? ` · ${w.dir}°` : ''}`))
    + part(s.weather, 'Weather', (w) => card(`⛅ ${esc(w.name || w.id)}`, [w.weight && `weight ${w.weight}`, w.secs && `${w.secs[0]}–${w.secs[1]} s`, w.during && `during ${w.during.join('/')}`, w.after && `after ${w.after.join('/')}`].filter(Boolean).map(esc).join(' · ')))
}

const present = {
  items: (s) => [...(s.events || []), ...(s.cycles || []), ...(s.waves || []), ...(s.weather || [])], selector: '.dna-grid > .dna-card',
  say: (x) => [x.name || x.id, x.source, x.length && `${x.length} s`, x.weight && `weight ${x.weight}`].filter(Boolean).join(' · '),
}

export default {
  schema, rules, mentions, draw, present,
  export: (s) => { const { title, code, ...rest } = s; return rest },
  ids: (s) => ({ events: ids(s.events), names: (s.events || []).map((x) => x.name), cycles: ids(s.cycles), phases: (s.cycles || []).flatMap((c) => ids(c.phases)), waves: ids(s.waves), weather: ids(s.weather) }),
}
