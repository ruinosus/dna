// Save — what a game keeps for each player, as data: the store, its version, the families of keys (each with what
// it holds, the version it came in, its cap and, for a bit mask, each bit's fixed place), and the migrations from
// one version to the next. Given the game's root, each family's key is found in the code (`code`). Shaped after
// Mar Sem Fim's save (the msf* key families).
import { ID, ids, int, list, obj, str, unique } from './schema.mjs'

const schema = obj(['title', 'version', 'families'], {
  title: str,
  store: { ...str, description: 'the data store\'s name' },
  prefix: { ...str, description: 'what every key starts with (msf)' },
  version: int(1),
  code: obj(['root', 'files'], { root: str, files: list({ type: 'string', pattern: '^(?!/)(?!.*\\.\\.)[^\\s]+$' }, { minItems: 1 }) }),
  families: list(obj(['id', 'key', 'type'], {
    id: ID,
    key: { ...str, description: 'the key, or what the family\'s keys start with' },
    type: { type: 'string', enum: ['number', 'text', 'boolean', 'bits', 'table', 'list'] },
    holds: str,
    since: int(1),
    cap: int(1, { description: 'the most entries it keeps' }),
    appendOnly: { type: 'boolean', description: 'entries are only added, never moved or removed' },
    owner: str,
    bits: list(obj(['bit', 'id'], { bit: int(0), id: ID }), { minItems: 1, description: 'a bit mask\'s places: fixed for good' }),
  }), { minItems: 1 }),
  migrations: list(obj(['from', 'to', 'does'], { from: int(1), to: int(1), does: str })),
})

function rules(s) {
  const e = [...unique(s.families, ['spec', 'families'], 'family')]
  const keys = new Map()
  ;(s.families || []).forEach((f, i) => {
    if (keys.has(f.key)) e.push({ path: ['spec', 'families', i, 'key'], msg: `the key ${f.key} is already the family ${keys.get(f.key)}` }); else keys.set(f.key, f.id)
    if (s.prefix && !f.key.startsWith(s.prefix)) e.push({ path: ['spec', 'families', i, 'key'], msg: `${f.key} does not start with the prefix ${s.prefix}` })
    if (f.since > s.version) e.push({ path: ['spec', 'families', i, 'since'], msg: `since ${f.since}: above the save's version ${s.version}` })
    if (f.bits && f.type !== 'bits') e.push({ path: ['spec', 'families', i, 'bits'], msg: `bits are a bit mask's: type ${f.type} has none` })
    const seenBit = new Map(), seenId = new Set()
    ;(f.bits || []).forEach((b, j) => {
      if (seenBit.has(b.bit)) e.push({ path: ['spec', 'families', i, 'bits', j, 'bit'], msg: `bit ${b.bit} is already ${seenBit.get(b.bit)}` }); else seenBit.set(b.bit, b.id)
      if (seenId.has(b.id)) e.push({ path: ['spec', 'families', i, 'bits', j, 'id'], msg: `${b.id} has two bits` }); seenId.add(b.id)
    })
  })
  // the migrations step from version to version, one after the other, up to the save's version
  const m = s.migrations || []
  m.forEach((x, i) => {
    if (x.to !== x.from + 1) e.push({ path: ['spec', 'migrations', i], msg: `from ${x.from} to ${x.to}: a migration goes one version up` })
    if (i && x.from !== m[i - 1].to) e.push({ path: ['spec', 'migrations', i, 'from'], msg: `from ${x.from}: the one before ends at ${m[i - 1].to}` })
  })
  if (m.length && m[m.length - 1].to !== s.version) e.push({ path: ['spec', 'migrations'], msg: `the migrations end at ${m[m.length - 1].to}, not at the version ${s.version}` })
  return e
}

const mentions = (s) => (!s.code ? [] : (s.families || []).map((f, i) => ({ path: ['spec', 'families', i, 'key'], root: s.code.root, files: s.code.files, word: f.key })))

function draw(s, doc, esc) {
  const rows = s.families.map((f) => `<tr><th>${esc(f.id)}</th><td><code>${esc(f.key)}</code></td><td>${esc(f.type)}${f.cap ? ` · cap ${f.cap}` : ''}${f.appendOnly ? ' · append-only' : ''}${f.since ? ` · since v${f.since}` : ''}</td><td>${esc(f.holds ?? '')}${f.bits ? `<div class="dna-mut">${f.bits.map((b) => `${b.bit}:${esc(b.id)}`).join(' ')}</div>` : ''}</td></tr>`).join('')
  const mig = s.migrations?.length ? `<h4 class="dna-h">Migrations</h4><ol class="dna-steps">${s.migrations.map((x) => `<li><b>v${x.from}→v${x.to}</b><span>${esc(x.does)}</span></li>`).join('')}</ol>` : ''
  return `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">v${s.version}${s.store ? ` · ${esc(s.store)}` : ''}${s.prefix ? ` · ${esc(s.prefix)}*` : ''} · ${s.families.length} families</div><div class="dna-scroll"><table class="dna-table dna-rows"><tbody>${rows}</tbody></table></div>${mig}`
}

export default {
  schema, rules, mentions, draw,
  present: { items: (s) => s.families, selector: '.dna-rows tbody tr', say: (f) => `${f.id} · ${f.key} · ${f.type}${f.holds ? ` · ${f.holds}` : ''}` },
  export: (s) => { const { title, code, ...rest } = s; return rest },
  ids: (s) => ({ families: ids(s.families), keys: (s.families || []).map((f) => f.key), bits: (s.families || []).flatMap((f) => (f.bits || []).map((b) => b.id)) }),
}
