// @ruinosus/keepforge-kinds — the game factory's Kinds for DNA (github.com/ruinosus/keepforge/v1): Roundtable (the
// minutes of a roundtable between AIs), Flow (the phases of a player's move) and Quest (steps, requirements, reward).
// A pack lives outside DNA's core: its schemas are data, its drawings are its own. Use it with @ruinosus/dna-render:
//   import { use } from '@ruinosus/dna-render'; import keepforge from '@ruinosus/keepforge-kinds'; use(keepforge)
// Also Fishing (a game's fishing), Album (its sticker album), Gdd (its design document), Game and Mechanic (the
// inventory). 0.7.0: every name in English; dna migrate-names rewrites the old ones.
import Album from './album.mjs'
import Gdd from './gdd.mjs'
import Fishing, { migrate as migrateFishing, SHAPE_WAS } from './fishing.mjs'
import Inventory, { KIND_WAS, migrate as migrateInventory } from './inventory.mjs'
import { migrate as migrateAlbum } from './album.mjs'

const ID = { type: 'string', pattern: '^[a-z0-9-]+$' }
const str = { type: 'string', minLength: 1 }
const list = (items, more) => ({ type: 'array', items, ...more })
const obj = (required, properties) => ({ type: 'object', additionalProperties: false, required, properties })

const Roundtable = {
  schema: obj(['title', 'date', 'decision', 'members', 'recommendation', 'positions'], {
    title: { ...str, description: 'a name, not a sentence' },
    date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    decision: str,
    members: list({ type: 'string', enum: ['codex', 'chatgpt', 'claude', 'gemini'] }, { minItems: 1, uniqueItems: true }),
    recommendation: str,
    agreed: list({ type: 'string' }),
    diverge: list({ type: 'string' }),
    positions: list(obj(['round', 'member', 'summary'], { round: { type: 'integer', minimum: 1 }, member: { type: 'string' }, summary: str, disagree: { type: 'string' } }), { minItems: 1 }),
    attachments: list(obj(['member', 'file', 'what'], { member: { type: 'string' }, file: { type: 'string', pattern: '^(~/|/)' }, what: str })),
    facts: list(obj(['claim', 'verdict', 'source'], { claim: { type: 'string' }, verdict: { type: 'string', enum: ['ok', 'wrong', 'unverified'] }, source: str })),
    owner: list(obj(['question', 'recommended'], { question: { type: 'string' }, recommended: str })),
  }),
}

const Flow = {
  schema: obj(['title', 'start', 'phases'], {
    title: str,
    start: { ...str, description: 'the id of the first phase' },
    phases: list(obj(['id', 'secs'], {
      id: ID,
      secs: { description: 'seconds: a number (0.8) or a range as text ("3-9")', oneOf: [{ type: 'number', exclusiveMinimum: 0 }, { type: 'string', pattern: '^\\d+(\\.\\d+)?-\\d+(\\.\\d+)?$' }] },
      input: { type: 'string' },
      camera: obj(['shot', 'fov'], { shot: { type: 'string', enum: ['over-shoulder', 'wide', 'close', 'first-person'] }, fov: { type: 'integer', minimum: 30, maximum: 120 } }),
      next: list(ID),
      end: { type: 'boolean' },
    }), { minItems: 2 }),
  }),
  // what a schema does not say: start and next name phases that exist; every phase goes on or ends, and is reached
  rules(s) {
    const ids = new Set(s.phases.map((p) => p.id)), e = []
    if (!ids.has(s.start)) e.push({ path: ['spec', 'start'], msg: `start ${JSON.stringify(s.start)} is the id of no phase` })
    s.phases.forEach((p, i) => (p.next || []).forEach((n) => { if (!ids.has(n)) e.push({ path: ['spec', 'phases', i, 'next'], msg: `next ${JSON.stringify(n)} is the id of no phase` }) }))
    s.phases.forEach((p, i) => { if (!p.end && !(p.next || []).length) e.push({ path: ['spec', 'phases', i], msg: `phase ${JSON.stringify(p.id)} has neither next nor end: true` }) })
    const seen = new Set([s.start]), q = [s.start]
    while (q.length) { const id = q.shift(); for (const n of s.phases.find((p) => p.id === id)?.next || []) if (!seen.has(n)) { seen.add(n); q.push(n) } }
    s.phases.forEach((p, i) => { if (ids.has(s.start) && !seen.has(p.id)) e.push({ path: ['spec', 'phases', i], msg: `phase ${JSON.stringify(p.id)} is never reached from ${JSON.stringify(s.start)}` }) })
    return e
  },
  // presented one phase at a time (DNA.present): the n-th .dna-node lit, its line told
  present: {
    items: (s) => s.phases, selector: '.dna-node',
    say: (p) => [p.id, `${p.secs} s`, p.input && `✋ ${p.input}`, p.camera && `🎥 ${p.camera.shot} · FOV ${p.camera.fov}`, p.end && 'end'].filter(Boolean).join(' · '),
  },
  draw(s, doc, esc) {
    const byId = Object.fromEntries(s.phases.map((p) => [p.id, p]))
    const depth = { [s.start]: 0 }, q = [s.start]
    while (q.length) { const c = q.shift(); for (const n of byId[c]?.next || []) if (depth[n] === undefined) { depth[n] = depth[c] + 1; q.push(n) } }
    const cols = []
    for (const p of s.phases) (cols[depth[p.id] ?? 0] ||= []).push(p)
    const W = 168, H = 92, GX = 56, GY = 26, PAD = 16
    const rows = Math.max(...cols.map((c) => c.length))
    const pos = {}
    cols.forEach((c, x) => c.forEach((p, y) => { pos[p.id] = { x: PAD + x * (W + GX), y: PAD + y * (H + GY) + ((rows - c.length) * (H + GY)) / 2 } }))
    const w = PAD * 2 + cols.length * W + (cols.length - 1) * GX + GX / 2, h = PAD * 2 + rows * H + (rows - 1) * GY
    let edges = '', boxes = ''
    for (const p of s.phases) for (const n of p.next || []) {
      const a = pos[p.id], b = pos[n]
      const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2
      // forward: right side to left side; same column: out and back in on the right, beside the boxes, never across
      // one; backward: over the top
      const d = x2 > x1 ? `M${x1},${y1} C${x1 + GX / 2},${y1} ${x2 - GX / 2},${y2} ${x2 - 6},${y2}`
        : a.x === b.x ? `M${x1},${y1} C${x1 + GX / 2},${y1} ${x1 + GX / 2},${y2} ${x1 + 6},${y2}`
          : `M${a.x + W / 2},${a.y} C${a.x + W / 2},${a.y - 40} ${b.x + W / 2},${b.y - 40} ${b.x + W / 2},${b.y - 6}`
      edges += `<path d="${d}" class="dna-edge" marker-end="url(#dna-arrow)"/>`
    }
    for (const p of s.phases) {
      const { x, y } = pos[p.id]
      const cam = p.camera ? `🎥 ${p.camera.shot} · FOV ${p.camera.fov}` : ''
      boxes += `<g class="dna-node${p.end ? ' dna-end' : ''}${p.id === s.start ? ' dna-start' : ''}"><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="10"/>`
        + `<text x="${x + 12}" y="${y + 24}" class="dna-t">${esc(p.id)}</text><text x="${x + W - 12}" y="${y + 24}" class="dna-s" text-anchor="end">${esc(p.secs)} s</text>`
        + `<text x="${x + 12}" y="${y + 50}" class="dna-m">${esc(p.input ? '✋ ' + p.input : '')}</text><text x="${x + 12}" y="${y + 72}" class="dna-m">${esc(cam)}</text></g>`
    }
    return `<div class="dna-title">${esc(s.title)}</div><div class="dna-scroll"><svg class="dna-svg" width="100%" style="max-width:${w}px;height:auto" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(s.title)}">`
      + `<defs><marker id="dna-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="dna-head"/></marker></defs>${edges}${boxes}</svg></div>`
  },
  mermaid(s) {
    const L = ['stateDiagram-v2', `  [*] --> ${s.start}`]
    for (const p of s.phases) {
      L.push(`  ${p.id}: ${p.id} (${p.secs} s${p.camera ? `, ${p.camera.shot} FOV ${p.camera.fov}` : ''})`)
      for (const n of p.next || []) L.push(`  ${p.id} --> ${n}`)
      if (p.end) L.push(`  ${p.id} --> [*]`)
    }
    return L.join('\n')
  },
}

const GOAL_WAS = { ir: 'go', falar: 'talk', pescar: 'fish', coletar: 'collect', entregar: 'deliver', reparar: 'repair', derrotar: 'defeat', minerar: 'mine', fisgar: 'hook', terminar: 'finish' }
const GOAL = { go: '🧭', talk: '💬', fish: '🎣', collect: '🧺', deliver: '🤝', repair: '🔧', defeat: '⚔️', mine: '⛏️', hook: '🪝', finish: '🏁' }
const EVENT = { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'the game event that counts (FishCaught, NodeDepleted…)' }
const Quest = {
  schema: obj(['title', 'steps', 'reward'], {
    title: str,
    giver: { type: 'string', description: 'who gives it (an NPC)' },
    requires: list(ID, { description: 'the names (metadata.name) of the quests that come before' }),
    steps: list(obj(['goal', 'target'], {
      goal: { type: 'string', enum: Object.keys(GOAL) }, target: str, count: { type: 'integer', minimum: 1 },
      event: EVENT, filter: { type: 'object', additionalProperties: { type: 'string' }, description: 'only the events whose data holds these values' },
    }), { minItems: 1 }),
    reward: obj(['xp'], { xp: { type: 'integer', minimum: 0 }, coins: { type: 'integer', minimum: 0 }, shells: { type: 'integer', minimum: 0 }, item: { type: 'string' }, teaches: { ...ID, description: 'the id of the skill it teaches' } }),
  }),
  // in a pack: the quests it requires are there; what it asks to fish is a fish of the pack's Pesca (when it has one)
  refs: (s) => [
    ...(s.requires || []).map((id, i) => ({ path: ['spec', 'requires', i], kind: 'Quest', id })),
    ...s.steps.flatMap((st, i) => (st.goal === 'fish' ? [{ path: ['spec', 'steps', i, 'target'], kind: 'Fishing', collection: 'fish', id: st.target, soft: true }] : [])),
  ],
  rules: (s) => (s.steps || []).flatMap((st, i) => (st.filter && !st.event ? [{ path: ['spec', 'steps', i, 'filter'], msg: 'a filter keeps some of an event: it needs the step\'s `event`' }] : [])),
  // the game's row (Mar Sem Fim's Config/Quests): one event counted `goal` times; a quest of several steps keeps them
  export(s, doc) {
    const counted = s.steps.filter((st) => st.event)
    const row = (st) => ({ event: st.event, filter: st.filter, goal: st.count ?? 1 })
    return { id: doc.metadata.name.replace(/-/g, '_'), ...(counted.length === 1 ? row(counted[0]) : { steps: counted.map(row) }), xp: s.reward.xp, shells: s.reward.shells, teaches: s.reward.teaches }
  },
  // every Quest of a pack as the game's chain, each after the quests it requires
  exportAll(docs) {
    const byName = Object.fromEntries(docs.map((d) => [d.metadata.name, d])), done = new Set(), chain = []
    const visit = (d) => { if (done.has(d.metadata.name)) return; done.add(d.metadata.name); for (const r of d.spec.requires || []) if (byName[r]) visit(byName[r]); chain.push(Quest.export(d.spec, d)) }
    docs.forEach(visit)
    return { chain }
  },
  present: { items: (s) => s.steps, selector: '.dna-steps li', say: (st, i) => `${i + 1}. ${st.goal} ${st.target}${st.count ? ` × ${st.count}` : ''}` },
  draw(s, doc, esc) {
    const req = (s.requires || []).map((r) => `<span class="dna-chip">${esc(r)}</span>`).join('') || '<span class="dna-mut">none</span>'
    const steps = s.steps.map((st, i) => `<li><b>${i + 1}</b><span>${GOAL[st.goal]} ${esc(st.goal)} <strong>${esc(st.target)}</strong>${st.count ? ` × ${st.count}` : ''}${st.event ? ` <span class="dna-mut">${esc(st.event)}${st.filter ? ` ${esc(Object.entries(st.filter).map(([k, v]) => `${k}=${v}`).join(' '))}` : ''}</span>` : ''}</span></li>`).join('')
    const r = s.reward
    return `<div class="dna-quest"><div class="dna-col"><div class="dna-lab">before</div>${req}</div><div class="dna-arrow">→</div>`
      + `<div class="dna-card"><div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${s.giver ? `${esc(s.giver)} · ` : ''}<code>${esc(doc.metadata.name)}</code></div>`
      + `<ol class="dna-steps">${steps}</ol><div class="dna-reward">⭐ ${r.xp} XP${r.coins !== undefined ? ` · 🪙 ${r.coins}` : ''}${r.shells !== undefined ? ` · 🐚 ${r.shells}` : ''}${r.item ? ` · 🎁 ${esc(r.item)}` : ''}${r.teaches ? ` · 📖 ${esc(r.teaches)}` : ''}</div></div></div>`
  },
  mermaid(s, doc) {
    const id = doc.metadata.name.replace(/-/g, '_'), q = (t) => String(t).replace(/"/g, "'")
    const L = ['flowchart LR']
    for (const r of s.requires || []) L.push(`  ${r.replace(/-/g, '_')}([${r}]) --> ${id}`)
    L.push(`  ${id}[["${q(s.title)}"]]`)
    let prev = id
    s.steps.forEach((st, i) => { const n = `${id}_${i + 1}`; L.push(`  ${prev} --> ${n}["${i + 1}. ${st.goal} ${q(st.target)}${st.count ? ` x${st.count}` : ''}"]`); prev = n })
    L.push(`  ${prev} --> ${id}_r{{"${s.reward.xp} XP${s.reward.coins ? `, ${s.reward.coins} coins` : ''}${s.reward.item ? `, ${q(s.reward.item)}` : ''}"}}`)
    return L.join('\n')
  },
}

export default { apiVersion: 'github.com/ruinosus/keepforge/v1', kinds: { Roundtable, Flow, Quest, Fishing, Album, Gdd, ...Inventory },
  // the old (Portuguese) names, rewritten by dna migrate-names (2.13.0)
  renamed: KIND_WAS,
  migrate: {
    Fluxo: (doc, h) => h.each(h.at(h.at(doc.contents, 'spec'), 'phases'), (p) => h.mapValue(h.at(h.at(p, 'camera'), 'shot'), { ombro: 'over-shoulder', aberto: 'wide', 'primeira-pessoa': 'first-person' })),
    Quest: (doc, h) => h.each(h.at(h.at(doc.contents, 'spec'), 'steps'), (st) => h.mapValue(h.at(st, 'goal'), GOAL_WAS)),
    Pesca: migrateFishing,
    // a pack's export of a Fishing names its shape: misticos -> mystic-spots
    Pack: (doc, h) => h.each(h.at(h.at(doc.contents, 'spec'), 'exports'), (x) => { if (/^Fishing\//.test(h.at(x, 'file')?.value ?? '')) h.mapValue(h.at(x, 'shape'), SHAPE_WAS) }),
    Album: migrateAlbum,
    // a design document points at the pack's files by Kind: Pesca/x -> Fishing/x
    Gdd: (doc, h) => h.each(h.at(h.at(doc.contents, 'spec'), 'systems'), (x) => h.each(h.at(x, 'files'), (f) => h.editValue(f, (v) => { const [k, n] = v.split('/'); return KIND_WAS[k] ? `${KIND_WAS[k]}/${n}` : v }))),
    ...migrateInventory,
  },
}
