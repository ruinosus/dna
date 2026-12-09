// A Kind declared in DNA — `kind: Kind` — and the generic Table: a team says a new Kind's fields, types, required
// fields, enums, references to other Kinds, rules and export in a few lines of YAML, and the checker, the drawing,
// the pack's references and the exporter work for it without a change to DNA.
//
// A type, written short or long:
//   text · integer · number · boolean · id · any                  a scalar (any: anything, carried as it is)
//   "integer*"                                                    * = required
//   "enum low|medium|high"                                        one of these values
//   {type: enum, values: {low: "…", high: "carries the weight"}}  one of these values, each with what it means
//   "ref Item"  "ref Item.items"  "ref Table/prices"              the metadata.name of an Item file; an id of the list
//                                                                 `items` of any Item; an id of the Table «prices»
//   "ref .markers"                                                an id of the list `markers` of this same file
//   {type: list, of: <type>, key: id, min: 1, max: 8}             a list (key: the field of each item that is its id)
//   {type: object, fields: {name: <type>, …}}                     an object with these fields, and no other
//   {type: map, of: <type>, key: <ref type>}                      an object whose keys are ids, each value of a type
//   {type: integer, min: 0, max: 100, required: true, description: …}
//   {type: number, unit: deg}                                     a number in a unit: shown beside it, not converted
//   {type: text, inCode: true}                                    (a Table's column) each value is a word the game's code
//                                                                 holds, in one of the Table's code.files (a row with
//                                                                 proposed: true is not in the code yet, and not looked for)
const SCALAR = { text: { type: 'string' }, integer: { type: 'integer' }, number: { type: 'number' }, boolean: { type: 'boolean' }, id: { type: 'string', pattern: '^[A-Za-z0-9_.-]+$' }, any: {} }
// The values an engine has and plain data has not, under neutral names — written {"$color": [r, g, b]}: an engine's
// target translates each to its own.
//   color [r, g, b] 0-255 · vector2 [x, y] · vector3 [x, y, z] · measure [scale, pixels] · measure2 [sx, px, sy, py]
//   range [min, max] · rect [x0, y0, x1, y1] · pose [12 numbers: position and rotation] · option "List.Item"
//   namedColor "name" · gradient [[t, r, g, b]…] · curve [[t, value, envelope]…]
export const NEUTRAL = ['color', 'vector2', 'vector3', 'measure', 'measure2', 'range', 'rect', 'pose', 'option', 'namedColor', 'gradient', 'curve']
for (const t of NEUTRAL) SCALAR[t] = { type: 'object', additionalProperties: false, required: [`$${t}`], properties: { [`$${t}`]: {} }, description: `a ${t}` }
export const TYPES = [...Object.keys(SCALAR), 'enum', 'ref', 'list', 'object', 'map']

/** A type as its long form: { type, required, … } (throws on a type it does not know). */
export function normal(t, at = 'type') {
  if (typeof t === 'string') {
    const req = t.trim().endsWith('*'), s = t.trim().replace(/\*$/, '').trim()
    const [head, ...rest] = s.split(/\s+/)
    if (head === 'enum') return { type: 'enum', values: rest.join(' ').split('|').map((v) => v.trim()).filter(Boolean), required: req }
    if (head === 'ref') return { type: 'ref', ...parseRef(rest.join(' ')), required: req }
    if (!SCALAR[head] || rest.length) throw new Error(`${at}: "${t}" is not a type (${TYPES.join(', ')})`)
    return { type: head, required: req }
  }
  if (!t || typeof t !== 'object' || !TYPES.includes(t.type)) throw new Error(`${at}: a type is one of ${TYPES.join(', ')}`)
  if (t.type === 'ref' && typeof t.kind === 'string' && !t.target) return { ...t, ...parseRef(t.kind + (t.collection ? `.${t.collection}` : '')) }
  // the long enum: each value with what it means
  if (t.type === 'enum' && t.values && typeof t.values === 'object' && !Array.isArray(t.values)) return { ...t, values: Object.keys(t.values), meanings: t.values }
  return t
}
function parseRef(r) {
  const local = /^\.([A-Za-z0-9_]+)$/.exec(r.trim())
  if (local) return { local: true, collection: local[1] }
  const m = /^([A-Z][A-Za-z]*)(?:\/([a-z0-9-]+))?(?:\.([A-Za-z0-9_]+))?$/.exec(r.trim())
  if (!m) throw new Error(`ref "${r}": write ref Kind, ref Kind.list, ref Kind/name or ref .list (a list of this file)`)
  return { target: m[1], name: m[2], collection: m[3] ?? (m[2] ? 'rows' : undefined) }
}
const UNIT = /^[A-Za-z%°/]+$/

/** The JSON Schema of a type, for the checker. */
export function compile(t, at = 'type') {
  const n = normal(t, at)
  const more = { ...(n.description ? { description: n.description } : {}) }
  if (n.unit !== undefined) {
    if (n.type !== 'number' && n.type !== 'integer') throw new Error(`${at}: unit is for a number or an integer`)
    if (typeof n.unit !== 'string' || !UNIT.test(n.unit)) throw new Error(`${at}: unit ${JSON.stringify(n.unit)} is a short word (deg, s, studs, %)`)
    more.unit = n.unit
  }
  if (SCALAR[n.type]) {
    const s = { ...SCALAR[n.type], ...more }
    if (n.min !== undefined) s.minimum = n.min
    if (n.max !== undefined) s.maximum = n.max
    if (n.type === 'text' && n.min !== undefined) { delete s.minimum; s.minLength = n.min }
    return s
  }
  if (n.type === 'enum') {
    if (!Array.isArray(n.values) || !n.values.length) throw new Error(`${at}: an enum has values (enum a|b, or values: {a: what a means})`)
    if (n.meanings && !Object.values(n.meanings).every((m) => typeof m === 'string')) throw new Error(`${at}: each value of the enum means a text`)
    return { enum: n.values, ...(n.meanings ? { meanings: n.meanings } : {}), ...more }
  }
  if (n.type === 'ref') return { type: 'string', minLength: 1, ...more }
  if (n.type === 'list') return { type: 'array', items: compile(n.of ?? 'any', `${at}.of`), ...(n.min ? { minItems: n.min } : {}), ...(n.max !== undefined ? { maxItems: n.max } : {}), ...more }
  if (n.type === 'map') return { type: 'object', additionalProperties: compile(n.of ?? 'any', `${at}.of`), ...more }
  const fields = Object.entries(n.fields ?? {})
  return {
    type: 'object', additionalProperties: false, ...more,
    required: fields.filter(([k, v]) => normal(v, `${at}.${k}`).required).map(([k]) => k),
    properties: Object.fromEntries(fields.map(([k, v]) => [k, compile(v, `${at}.${k}`)])),
  }
}

// walks a value with its type: the references it holds, and the lists whose keys repeat
function walk(t, v, path, out) {
  if (v === undefined || v === null) return
  const n = normal(t)
  if (n.type === 'ref' && typeof v === 'string') out.refs.push({ path, ...(n.local ? { local: true } : { kind: n.target }), id: v, ...(n.collection ? { collection: n.collection } : {}), ...(n.name ? { in: n.name } : {}) })
  if (n.type === 'list' && Array.isArray(v)) {
    if (n.key) {
      const seen = new Set()
      v.forEach((x, i) => { const k = x?.[n.key]; if (k !== undefined && seen.has(k)) out.errors.push({ path: [...path, i, n.key], msg: `${n.key} ${JSON.stringify(k)} is there twice` }); seen.add(k) })
    }
    v.forEach((x, i) => walk(n.of ?? 'any', x, [...path, i], out))
  }
  if (n.type === 'object' && v && typeof v === 'object') for (const [k, ft] of Object.entries(n.fields ?? {})) walk(ft, v[k], [...path, k], out)
  if (n.type === 'map' && v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (n.key) walk(n.key, k, [...path, k], out)
    walk(n.of ?? 'any', x, [...path, k], out)
  }
}

// a rule is one of (a path is `list.field`, or a bare `field` for one value of the file):
//   {sum: "list.field", equals: 100}            the field of every row adds up to 100
//   {unique: "list.field"}                      no two rows share the field
//   {ref: "list.field", to: "other.field"}      every value (or every element, when the field is a list) names a row of `to`
//   {ref: "start", to: "phases.id"}             the one value of a bare field names a row of `to`
//   {reachable: "phases.id", from: "start", edges: "next"}   every row is reached from the one named by `from`, following the
//                                                list `edges` of each row (connectivity only: conditions and timers are not looked at)
//   {when: {field: "pity.kind", is: "no-species"}, then: {field: "pity.species", present: true}, each: "helpers", message: "…"}
//                                                if the condition holds in the file (or in each row of `each`), the `then` must hold too.
//   A predicate is {field, is | isNot | in: [..] | present: true | absent: true | nonEmpty: true}; `then` may also be
//   {atLeastOne: [field, field]}; `when` may be left out (always). A field is a path from the row: `trigger.cooldownSecs`.
//   «Present» is: it is there and it is not null (0, "" and false are there). A missing field is never `is` anything and is always `isNot`.
//   One condition, one requirement, no and/or, no arithmetic: a check that needs more stays in code.
const PRED = ['is', 'isNot', 'in', 'present', 'absent', 'nonEmpty']
const dig = (o, path) => String(path).split('.').reduce((v, k) => (v !== null && typeof v === 'object' ? v[k] : undefined), o)
const here = (v) => v !== undefined && v !== null
const holds = (p, row) => {
  const v = dig(row, p.field)
  if (p.is !== undefined) return v === p.is
  if (p.isNot !== undefined) return v !== p.isNot
  if (p.in !== undefined) return p.in.includes(v)
  if (p.present !== undefined) return here(v)
  if (p.absent !== undefined) return !here(v)
  const n = Array.isArray(v) || typeof v === 'string' ? v.length : v !== null && typeof v === 'object' ? Object.keys(v).length : 0
  return n > 0
}
const phrase = (p) => (p.is !== undefined ? JSON.stringify(p.is) : p.isNot !== undefined ? `not ${JSON.stringify(p.isNot)}` : p.in !== undefined ? `one of ${p.in.map((x) => JSON.stringify(x)).join(', ')}` : p.present !== undefined ? 'there' : p.absent !== undefined ? 'absent' : 'non-empty')
function whenThen(r, spec) {
  const e = []
  ;(r.each ? rowsOf(spec, r.each) : [spec]).forEach((row, i) => {
    if (r.when && !holds(r.when, row)) return
    const base = r.each ? ['spec', r.each, i] : ['spec'], iff = r.when ? `${r.when.field} is ${phrase(r.when)}: ` : ''
    if (r.then.atLeastOne) {
      if (!r.then.atLeastOne.some((f) => here(dig(row, f)))) e.push({ path: base, msg: r.message ?? `${iff}say at least one of ${r.then.atLeastOne.join(', ')}` })
    } else if (!holds(r.then, row)) e.push({ path: [...base, ...r.then.field.split('.')], msg: r.message ?? `${iff}${r.then.field} must be ${phrase(r.then)}` })
  })
  return e
}
const op = (r) => ['sum', 'unique', 'ref', 'reachable', 'then'].find((k) => r[k] !== undefined)
const rowsOf = (spec, list) => (Array.isArray(spec[list]) ? spec[list] : [])
function rule(r, spec) {
  if (r.then !== undefined) return whenThen(r, spec)
  const [list, field] = String(r[op(r)]).split('.')
  const rows = rowsOf(spec, list)
  if (r.sum !== undefined) {
    const sum = rows.reduce((t, x) => t + (Number(x?.[field]) || 0), 0)
    return Math.abs(sum - r.equals) > (r.tolerance ?? 1e-6) ? [{ path: ['spec', list], msg: `${r.sum} adds up to ${+sum.toFixed(6)}, not ${r.equals}` }] : []
  }
  if (r.ref !== undefined) {
    const [tl, tf] = String(r.to).split('.')
    const known = rowsOf(spec, tl).map((x) => x?.[tf])
    if (field === undefined) return known.includes(spec[list]) ? [] : [{ path: ['spec', list], msg: `${r.ref}: ${JSON.stringify(spec[list])} is not one of ${r.to} (${known.join(', ')})` }]
    const e = []
    rows.forEach((x, i) => { for (const v of Array.isArray(x?.[field]) ? x[field] : x?.[field] === undefined ? [] : [x[field]]) if (!known.includes(v)) e.push({ path: ['spec', list, i, field], msg: `${r.ref}: ${JSON.stringify(v)} is not one of ${r.to} (${known.join(', ')})` }) })
    return e
  }
  if (r.reachable !== undefined) {
    const start = spec[r.from]
    if (!rows.some((x) => x?.[field] === start)) return [] // an unknown start is the `ref` rule's to report: no cascade
    const seen = new Set([start]), q = [start]
    while (q.length) { const id = q.shift(); for (const n of rows.find((x) => x?.[field] === id)?.[r.edges] ?? []) if (!seen.has(n)) { seen.add(n); q.push(n) } }
    return rows.flatMap((x, i) => (seen.has(x?.[field]) ? [] : [{ path: ['spec', list, i], msg: `${r.reachable}: ${JSON.stringify(x?.[field])} is never reached from ${r.from} (${JSON.stringify(start)})` }]))
  }
  const seen = new Map(), e = []
  rows.forEach((x, i) => { const k = x?.[field]; if (k === undefined) return; if (seen.has(k)) e.push({ path: ['spec', list, i, field], msg: `${r.unique}: ${JSON.stringify(k)} is there twice` }); seen.set(k, i) })
  return e
}
/** Run declared rules on a spec: for a Kind written in JS that wants to declare some of its checks as data. PASS is empty; a failure is {path, msg}. */
export const runRules = (rules, spec) => (rules ?? []).flatMap((r) => rule(r, spec))

const isRows = (v) => Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x))
// what the page says beside a value: its unit, an enum value's meaning — {field: {unit, meanings}, 'list.column': …}
function shown(fields, under = '') {
  const out = {}
  for (const [k, t] of Object.entries(fields ?? {})) {
    let n
    try { n = normal(t) } catch { continue }
    if (n.unit || n.meanings) out[under + k] = { unit: n.unit, meanings: n.meanings }
    const row = n.type === 'list' && n.of ? (() => { try { return normal(n.of) } catch { return {} } })() : {}
    if (!under && row.type === 'object') Object.assign(out, shown(row.fields, `${k}.`))
  }
  return out
}
/** A spec drawn without a drawing of its own: lists of rows as tables, the rest as a list of fields. `say` (from
 * shown) puts a value's unit or meaning beside it: 90 deg, heavy — carries the weight. */
export function drawData(s, esc, skip = ['title'], say = {}) {
  const cell = (v, a) => (v === undefined || v === null ? '' : typeof v === 'object' ? `<code>${esc(JSON.stringify(v))}</code>`
    : a?.unit && typeof v === 'number' ? `${esc(v)} <span class="dna-mut">${esc(a.unit)}</span>`
      : a?.meanings?.[v] !== undefined ? `${esc(v)} <span class="dna-mut">— ${esc(a.meanings[v])}</span>` : esc(v))
  const parts = Object.entries(s).filter(([k]) => !skip.includes(k)).map(([k, v]) => {
    if (isRows(v)) {
      const cols = [...new Set(v.flatMap((x) => Object.keys(x)))]
      return `<h4 class="dna-h">${esc(k)} <span class="dna-mut">${v.length}</span></h4><div class="dna-scroll"><table class="dna-table dna-rows"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${v.map((x) => `<tr>${cols.map((c) => `<td>${cell(x[c], say[`${k}.${c}`])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    }
    return `<div class="dna-row"><b>${esc(k)}</b><span>${cell(v, say[k])}</span></div>`
  })
  return `<div class="dna-title">${esc(s.title ?? '')}</div>${parts.join('')}`
}

const omit = (s, keys) => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k)))

/** The definition a `kind: Kind` file declares (its spec), ready for register(). */
export function defineKind(d) {
  const fields = { title: 'text*', ...d.fields }
  const top = Object.entries(fields)
  const schema = compile({ type: 'object', fields }, 'fields')
  const root = d.export?.root
  return {
    apiVersion: d.owner,
    declared: d.label ?? d.name,
    schema,
    rules(s) {
      const out = { refs: [], errors: [] }
      walk({ type: 'object', fields }, s, ['spec'], out)
      return [...out.errors, ...(d.rules ?? []).flatMap((r) => rule(r, s))]
    },
    refs(s) { const out = { refs: [], errors: [] }; walk({ type: 'object', fields }, s, ['spec'], out); return out.refs },
    // a list with a key, or a map, gives its keys to the other files of the pack
    ids: (s) => Object.fromEntries(top.flatMap(([k, t]) => { const n = normal(t); return n.type === 'list' && n.key && Array.isArray(s[k]) ? [[k, s[k].map((x) => x?.[n.key])]] : n.type === 'map' && s[k] ? [[k, Object.keys(s[k])]] : [] })),
    export(s) { const data = omit(s, ['title', ...(d.export?.omit ?? [])]); return root ? data[root] : data },
    notes: () => notesFrom(d.export),
    draw: (s, doc, esc) => drawData(s, esc, ['title'], shown(fields)),
  }
}

// ---- the core's two Kinds ------------------------------------------------------------------------------------------
export const CORE = 'github.com/ruinosus/dna/v1'
const TYPE = { description: `a type: ${TYPES.join(', ')} (see define.mjs)` }
// what an export says of its fields, for a target that can write it: {path: text}, a path being a.b of the data
const NOTES = { type: 'object', additionalProperties: { type: 'string' } }
const HINTS = {
  comments: NOTES, types: NOTES,
  header: { type: 'string', description: 'the text on top of the file the target writes' },
  order: { enum: ['source', 'alpha'], description: 'the fields in the order written here (source, the default) or alphabetical' },
  name: { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]*$', description: 'the name the target gives the data (a local Track = {…}; return Track)' },
}
const notesFrom = (x) => (x && ['comments', 'types', 'header', 'order', 'name'].some((k) => x[k] !== undefined) ? { comments: x.comments ?? {}, types: x.types ?? {}, ...(x.header !== undefined ? { header: x.header } : {}), ...(x.order ? { order: x.order } : {}), ...(x.name ? { name: x.name } : {}) } : undefined)
const RULES = { type: 'array', items: { type: 'object', additionalProperties: false, properties: { sum: { type: 'string' }, equals: { type: 'number' }, tolerance: { type: 'number' }, unique: { type: 'string' }, ref: { type: 'string' }, to: { type: 'string' }, reachable: { type: 'string' }, from: { type: 'string' }, edges: { type: 'string' }, when: { type: 'object' }, then: { type: 'object' }, each: { type: 'string' }, message: { type: 'string' } } } }
export const KindKind = {
  apiVersion: CORE,
  schema: {
    type: 'object', additionalProperties: false, required: ['title', 'name', 'owner', 'fields'],
    properties: {
      title: { type: 'string', minLength: 1 },
      name: { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'the Kind\'s name, as files will write it in kind:' },
      owner: { type: 'string', pattern: '^[a-z0-9.-]+(/[A-Za-z0-9._-]+)+/v\\d+$', description: 'its apiVersion: the owner\'s namespace and version' },
      label: { type: 'string' },
      description: { type: 'string' },
      fields: { type: 'object', additionalProperties: TYPE },
      rules: RULES,
      export: { type: 'object', additionalProperties: false, properties: { root: { type: 'string' }, omit: { type: 'array', items: { type: 'string' } }, ...HINTS } },
    },
  },
  // every type compiles; the rules and the export name fields that are there
  rules(s) {
    const e = []
    for (const [k, t] of Object.entries(s.fields ?? {})) { try { compile(t, k) } catch (x) { e.push({ path: ['spec', 'fields', k], msg: x.message }) } }
    if (s.fields?.title) e.push({ path: ['spec', 'fields', 'title'], msg: 'title is every file\'s own: leave it out of fields' })
    ;(s.rules ?? []).forEach((r, i) => {
      const at = ['spec', 'rules', i], ops = ['sum', 'unique', 'ref', 'reachable', 'then'].filter((k) => r[k] !== undefined)
      if (ops.length !== 1) { e.push({ path: at, msg: 'a rule is one of {sum: list.field, equals: n}, {unique: list.field}, {ref: field or list.field, to: list.field}, {reachable: list.field, from: field, edges: field} or {when: {field, is|isNot|in|present|absent|nonEmpty}, then: {field, ...} or {atLeastOne: [fields]}, each: list}' }); return }
      if (r.then !== undefined) {
        const pred = (p, name, extra) => {
          if (!p || typeof p !== 'object' || Array.isArray(p)) { e.push({ path: at, msg: `${name} is an object` }); return }
          const known = [...PRED, 'field', ...(extra ? ['atLeastOne'] : [])], bad = Object.keys(p).filter((k) => !known.includes(k))
          if (bad.length) e.push({ path: at, msg: `${name}: unknown ${bad.join(', ')} (the words: ${PRED.join(', ')}${extra ? ', atLeastOne' : ''})` })
          if (extra && p.atLeastOne !== undefined) {
            if (!Array.isArray(p.atLeastOne) || p.atLeastOne.length < 2 || p.atLeastOne.some((f) => typeof f !== 'string')) e.push({ path: at, msg: `${name}: atLeastOne is a list of two fields or more` })
            if (p.field !== undefined || PRED.some((k) => p[k] !== undefined)) e.push({ path: at, msg: `${name}: atLeastOne stands alone` })
            return
          }
          if (typeof p.field !== 'string') e.push({ path: at, msg: `${name} needs field: the path to look at` })
          if (PRED.filter((k) => p[k] !== undefined).length !== 1) e.push({ path: at, msg: `${name} says one of ${PRED.join(', ')}` })
          for (const k of ['present', 'absent', 'nonEmpty']) if (p[k] !== undefined && p[k] !== true) e.push({ path: at, msg: `${name}: ${k} is true (the word alone)` })
          if (p.in !== undefined && (!Array.isArray(p.in) || !p.in.length)) e.push({ path: at, msg: `${name}: in is a list of values` })
        }
        if (r.when !== undefined) pred(r.when, 'when')
        pred(r.then, 'then', true)
        if (r.each !== undefined && !s.fields?.[r.each]) e.push({ path: at, msg: `${r.each}: no such field in fields` })
        if (r.each === undefined) for (const f of [r.when?.field, r.then?.field, ...(r.then?.atLeastOne ?? [])].filter((x) => typeof x === 'string')) if (!s.fields?.[f.split('.')[0]]) e.push({ path: at, msg: `${f.split('.')[0]}: no such field in fields` })
        return
      }
      if (r.sum !== undefined && r.equals === undefined) e.push({ path: at, msg: 'sum needs equals' })
      if (r.ref !== undefined && r.to === undefined) e.push({ path: at, msg: 'ref needs to: the list.field it names' })
      if (r.reachable !== undefined && (r.from === undefined || r.edges === undefined)) e.push({ path: at, msg: 'reachable needs from (the field naming the start) and edges (the list field of each row that points on)' })
      for (const p of [r[ops[0]], r.to, r.from].filter((x) => typeof x === 'string')) {
        const list = p.split('.')[0]
        if (!s.fields?.[list]) e.push({ path: at, msg: `${list}: no such field in fields` })
      }
    })
    if (s.export?.root && !s.fields?.[s.export.root]) e.push({ path: ['spec', 'export', 'root'], msg: `${s.export.root}: no such field in fields` })
    return e
  },
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.name)} <span class="dna-mut">${esc(s.owner)}</span></div><p>${esc(s.description ?? s.title)}</p><div class="dna-scroll"><table class="dna-table"><tbody>${Object.entries(s.fields).map(([k, t]) => `<tr><th>${esc(k)}</th><td><code>${esc(typeof t === 'string' ? t : JSON.stringify(t))}</code></td></tr>`).join('')}</tbody></table></div>`,
}

// Table: rows of typed columns — for the tables that need no Kind of their own (items, prices, texts, flags…)
export const Table = {
  apiVersion: CORE,
  schema: {
    type: 'object', additionalProperties: false, required: ['title', 'columns', 'rows'],
    properties: {
      title: { type: 'string', minLength: 1 },
      of: { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'what a row is: Item, Recipe, Risk…' },
      key: { type: 'string', description: 'the column that is a row\'s id (id when there is one)' },
      columns: { type: 'object', additionalProperties: TYPE, minProperties: 1 },
      rows: { type: 'array', items: { type: 'object' } },
      constants: { type: 'object', description: 'single values beside the rows (a guarantee, a cap), exported on top' },
      code: {
        type: 'object', additionalProperties: false, required: ['root', 'files'],
        description: 'where the game\'s code is: an inCode column\'s values are found there (checked when that root is given)',
        properties: { root: { type: 'string', minLength: 1 }, files: { type: 'array', minItems: 1, items: { type: 'string', pattern: '^(?!/)(?!.*\\.\\.)[^\\s]+$' } } },
      },
      rules: RULES,
      export: {
        type: 'object', additionalProperties: false,
        properties: {
          as: { enum: ['list', 'map'] }, field: { type: 'string' },
          keys: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'as map: the columns a row is filed under, in order ({lang: {key: …}})' },
          value: { type: 'string', description: 'as map: the column that is the value (a map of scalars), else the rest of the row' },
          ...HINTS,
        },
      },
    },
  },
  // the rows are checked against the columns the file declares
  schemaOf(s) {
    try { return { ...Table.schema, properties: { ...Table.schema.properties, rows: { type: 'array', items: compile({ type: 'object', fields: s.columns ?? {} }, 'columns') } } } } catch { return Table.schema }
  },
  rules(s) {
    const e = []
    try { compile({ type: 'object', fields: s.columns }, 'columns') } catch (x) { return [{ path: ['spec', 'columns'], msg: x.message }] }
    const key = s.key ?? (s.columns.id ? 'id' : undefined)
    if (key && !s.columns[key]) e.push({ path: ['spec', 'key'], msg: `${key}: no such column` })
    const out = { refs: [], errors: [] }
    walk({ type: 'list', of: { type: 'object', fields: s.columns }, key }, s.rows, ['spec', 'rows'], out)
    const keys = s.export?.keys ?? (key ? [key] : [])
    if (s.export?.as === 'map' && !keys.length) e.push({ path: ['spec', 'export'], msg: 'as map: the rows need a key (or keys)' })
    for (const c of [...(s.export?.keys ?? []), ...(s.export?.value ? [s.export.value] : [])]) if (!s.columns[c]) e.push({ path: ['spec', 'export'], msg: `${c}: no such column` })
    if ((s.export?.keys || s.export?.value) && s.export?.as !== 'map') e.push({ path: ['spec', 'export'], msg: 'keys and value are for as: map' })
    if (s.export?.keys) { const seen = new Map(); (s.rows ?? []).forEach((r, i) => { const k = JSON.stringify(s.export.keys.map((c) => r?.[c])); if (seen.has(k)) e.push({ path: ['spec', 'rows', i], msg: `${s.export.keys.join(' + ')} ${k} is there twice (row ${seen.get(k) + 1})` }); else seen.set(k, i) }) }
    if (!s.code) for (const [c, t] of Object.entries(s.columns)) if (normal(t).inCode) e.push({ path: ['spec', 'columns', c], msg: `${c} is inCode: say where the code is (code: {root, files})` })
    ;(s.rules ?? []).forEach((r, i) => { if (String(r.sum ?? r.unique).split('.')[0] !== 'rows') e.push({ path: ['spec', 'rules', i], msg: 'a Table\'s rules are on rows.<column>' }) })
    return [...e, ...out.errors, ...(s.rules ?? []).flatMap((r) => rule(r, s))]
  },
  refs(s) { const out = { refs: [], errors: [] }; try { walk({ type: 'list', of: { type: 'object', fields: s.columns } }, s.rows, ['spec', 'rows'], out) } catch {} return out.refs },
  // each value of an inCode column: a word the game's code must hold
  mentions: (s) => (!s.code ? [] : Object.entries(s.columns ?? {}).filter(([, t]) => { try { return normal(t).inCode } catch { return false } })
    // a row marked proposed: true is not in the code yet: it is not looked for
    .flatMap(([c]) => (s.rows ?? []).flatMap((r, i) => (typeof r?.[c] === 'string' && r.proposed !== true ? [{ path: ['spec', 'rows', i, c], root: s.code.root, files: s.code.files, word: r[c] }] : [])))),
  notes: (s) => notesFrom(s.export),
  ids: (s) => { const key = s.key ?? (s.columns?.id ? 'id' : undefined); return key ? { rows: (s.rows ?? []).map((x) => x?.[key]) } : {} },
  export(s) {
    const key = s.key ?? (s.columns.id ? 'id' : undefined)
    const keys = s.export?.keys ?? [key], value = s.export?.value
    const filed = () => { const m = {}; for (const x of s.rows) { let at = m; keys.slice(0, -1).forEach((k) => { at = at[x[k]] ??= {} }); at[x[keys.at(-1)]] = value ? x[value] : omit(x, keys) } return m }
    const rows = s.export?.as === 'map' ? filed() : s.rows
    return s.constants ? { ...s.constants, [s.export?.field ?? 'rows']: rows } : rows
  },
  draw: (s, doc, esc) => drawData({ title: s.title, ...(s.constants ?? {}), [s.of ?? 'rows']: s.rows }, esc, ['title'], shown({ [s.of ?? 'rows']: { type: 'list', of: { type: 'object', fields: s.columns } } })),
  // presented a row at a time: the row lit, its cells told
  present: {
    items: (s) => s.rows ?? [], selector: '.dna-rows tbody tr',
    say: (row) => Object.entries(row).map(([k, v]) => `${k}: ${v && typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · '),
  },
}
