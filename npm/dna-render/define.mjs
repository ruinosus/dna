// A Kind declared in DNA — `kind: Kind` — and the generic Tabela: a squad says a new Kind's fields, types, required
// fields, enums, references to other Kinds, rules and export in a few lines of YAML, and the checker, the drawing,
// the pack's references and the exporter work for it without a change to DNA.
//
// A type, written short or long:
//   texto · inteiro · numero · booleano · id · livre             a scalar (livre: anything, carried as it is)
//   "inteiro*"                                                    * = required
//   "enum comum|raro|lendario"                                    one of these values
//   "ref Item"  "ref Item.itens"  "ref Tabela/precos"             the metadata.name of an Item file; an id of the list
//                                                                 `itens` of any Item; an id of the Tabela «precos»
//   {tipo: lista, de: <type>, chave: id, min: 1}                  a list (chave: the field of each item that is its id)
//   {tipo: objeto, campos: {nome: <type>, …}}                     an object with these fields, and no other
//   {tipo: mapa, de: <type>, chave: <ref type>}                   an object whose keys are ids, each value of a type
//   {tipo: inteiro, min: 0, max: 100, obrigatorio: true, descricao: …}
const SCALAR = { texto: { type: 'string' }, inteiro: { type: 'integer' }, numero: { type: 'number' }, booleano: { type: 'boolean' }, id: { type: 'string', pattern: '^[A-Za-z0-9_.-]+$' }, livre: {} }
// The values an engine has and plain data has not, under neutral names — written {"$cor": [r, g, b]}: an engine's
// target translates each to its own (a colour, a vector, a size, an option of the engine's lists…).
//   cor [r, g, b] 0-255 · vetor2 [x, y] · vetor3 [x, y, z] · medida [escala, pixels] · medida2 [ex, px, ey, py]
//   faixa [min, max] · retangulo [x0, y0, x1, y1] · pose [12 numbers: position and rotation] · opcao "Lista.Item"
//   corNomeada "nome" · gradiente [[t, r, g, b]…] · curva [[t, valor, envelope]…]
export const NEUTRAL = ['cor', 'vetor2', 'vetor3', 'medida', 'medida2', 'faixa', 'retangulo', 'pose', 'opcao', 'corNomeada', 'gradiente', 'curva']
for (const t of NEUTRAL) SCALAR[t] = { type: 'object', additionalProperties: false, required: [`$${t}`], properties: { [`$${t}`]: {} }, description: `a ${t}` }
export const TYPES = [...Object.keys(SCALAR), 'enum', 'ref', 'lista', 'objeto', 'mapa']

/** A type as its long form: { tipo, obrigatorio, … } (throws on a type it does not know). */
export function normal(t, at = 'type') {
  if (typeof t === 'string') {
    const req = t.trim().endsWith('*'), s = t.trim().replace(/\*$/, '').trim()
    const [head, ...rest] = s.split(/\s+/)
    if (head === 'enum') return { tipo: 'enum', valores: rest.join(' ').split('|').map((v) => v.trim()).filter(Boolean), obrigatorio: req }
    if (head === 'ref') return { tipo: 'ref', ...parseRef(rest.join(' ')), obrigatorio: req }
    if (!SCALAR[head] || rest.length) throw new Error(`${at}: "${t}" is not a type (${TYPES.join(', ')})`)
    return { tipo: head, obrigatorio: req }
  }
  if (!t || typeof t !== 'object' || !TYPES.includes(t.tipo)) throw new Error(`${at}: a type is one of ${TYPES.join(', ')}`)
  if (t.tipo === 'ref' && typeof t.kind === 'string' && !t.alvo) return { ...t, ...parseRef(t.kind + (t.colecao ? `.${t.colecao}` : '')) }
  return t
}
function parseRef(r) {
  const m = /^([A-Z][A-Za-z]*)(?:\/([a-z0-9-]+))?(?:\.([A-Za-z0-9_]+))?$/.exec(r.trim())
  if (!m) throw new Error(`ref "${r}": write ref Kind, ref Kind.list or ref Kind/name`)
  return { alvo: m[1], nome: m[2], colecao: m[3] ?? (m[2] ? 'linhas' : undefined) }
}

/** The JSON Schema of a type, for the checker. */
export function compile(t, at = 'type') {
  const n = normal(t, at)
  const more = { ...(n.descricao ? { description: n.descricao } : {}) }
  if (SCALAR[n.tipo]) {
    const s = { ...SCALAR[n.tipo], ...more }
    if (n.min !== undefined) s.minimum = n.min
    if (n.max !== undefined) s.maximum = n.max
    if (n.tipo === 'texto' && n.min !== undefined) { delete s.minimum; s.minLength = n.min }
    return s
  }
  if (n.tipo === 'enum') return { enum: n.valores, ...more }
  if (n.tipo === 'ref') return { type: 'string', minLength: 1, ...more }
  if (n.tipo === 'lista') return { type: 'array', items: compile(n.de ?? 'livre', `${at}.de`), ...(n.min ? { minItems: n.min } : {}), ...more }
  if (n.tipo === 'mapa') return { type: 'object', additionalProperties: compile(n.de ?? 'livre', `${at}.de`), ...more }
  const campos = Object.entries(n.campos ?? {})
  return {
    type: 'object', additionalProperties: false, ...more,
    required: campos.filter(([k, v]) => normal(v, `${at}.${k}`).obrigatorio).map(([k]) => k),
    properties: Object.fromEntries(campos.map(([k, v]) => [k, compile(v, `${at}.${k}`)])),
  }
}

// walks a value with its type: the references it holds, and the lists whose keys repeat
function walk(t, v, path, out) {
  if (v === undefined || v === null) return
  const n = normal(t)
  if (n.tipo === 'ref' && typeof v === 'string') out.refs.push({ path, kind: n.alvo, id: v, ...(n.colecao ? { collection: n.colecao } : {}), ...(n.nome ? { in: n.nome } : {}) })
  if (n.tipo === 'lista' && Array.isArray(v)) {
    if (n.chave) {
      const seen = new Set()
      v.forEach((x, i) => { const k = x?.[n.chave]; if (k !== undefined && seen.has(k)) out.errors.push({ path: [...path, i, n.chave], msg: `${n.chave} ${JSON.stringify(k)} is there twice` }); seen.add(k) })
    }
    v.forEach((x, i) => walk(n.de ?? 'livre', x, [...path, i], out))
  }
  if (n.tipo === 'objeto' && v && typeof v === 'object') for (const [k, ft] of Object.entries(n.campos ?? {})) walk(ft, v[k], [...path, k], out)
  if (n.tipo === 'mapa' && v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (n.chave) walk(n.chave, k, [...path, k], out)
    walk(n.de ?? 'livre', x, [...path, k], out)
  }
}

// a rule: {soma: "lista.campo", igual: 100} or {unico: "lista.campo"}
function rule(r, spec) {
  const [list, field] = String(r.soma ?? r.unico).split('.')
  const rows = Array.isArray(spec[list]) ? spec[list] : []
  if (r.soma !== undefined) {
    const sum = rows.reduce((t, x) => t + (Number(x?.[field]) || 0), 0)
    return Math.abs(sum - r.igual) > (r.tolerancia ?? 1e-6) ? [{ path: ['spec', list], msg: `${r.soma} adds up to ${+sum.toFixed(6)}, not ${r.igual}` }] : []
  }
  const seen = new Map(), e = []
  rows.forEach((x, i) => { const k = x?.[field]; if (k === undefined) return; if (seen.has(k)) e.push({ path: ['spec', list, i, field], msg: `${r.unico}: ${JSON.stringify(k)} is there twice` }); seen.set(k, i) })
  return e
}

const isRows = (v) => Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x))
/** A spec drawn without a drawing of its own: lists of rows as tables, the rest as a list of fields. */
export function drawData(s, esc, skip = ['title']) {
  const cell = (v) => (v === undefined || v === null ? '' : typeof v === 'object' ? `<code>${esc(JSON.stringify(v))}</code>` : esc(v))
  const parts = Object.entries(s).filter(([k]) => !skip.includes(k)).map(([k, v]) => {
    if (isRows(v)) {
      const cols = [...new Set(v.flatMap((x) => Object.keys(x)))]
      return `<h4 class="dna-h">${esc(k)} <span class="dna-mut">${v.length}</span></h4><div class="dna-scroll"><table class="dna-table dna-rows"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${v.map((x) => `<tr>${cols.map((c) => `<td>${cell(x[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    }
    return `<div class="dna-row"><b>${esc(k)}</b><span>${cell(v)}</span></div>`
  })
  return `<div class="dna-title">${esc(s.title ?? '')}</div>${parts.join('')}`
}

const omit = (s, keys) => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k)))

/** The definition a `kind: Kind` file declares (its spec), ready for register(). */
export function defineKind(d) {
  const campos = { title: 'texto*', ...d.campos }
  const top = Object.entries(campos)
  const schema = compile({ tipo: 'objeto', campos }, 'campos')
  const raiz = d.exporta?.raiz
  return {
    apiVersion: d.dono,
    declared: d.titulo ?? d.nome,
    schema,
    rules(s) {
      const out = { refs: [], errors: [] }
      walk({ tipo: 'objeto', campos }, s, ['spec'], out)
      return [...out.errors, ...(d.regras ?? []).flatMap((r) => rule(r, s))]
    },
    refs(s) { const out = { refs: [], errors: [] }; walk({ tipo: 'objeto', campos }, s, ['spec'], out); return out.refs },
    // a list with a key, or a map, gives its keys to the other files of the pack
    ids: (s) => Object.fromEntries(top.flatMap(([k, t]) => { const n = normal(t); return n.tipo === 'lista' && n.chave && Array.isArray(s[k]) ? [[k, s[k].map((x) => x?.[n.chave])]] : n.tipo === 'mapa' && s[k] ? [[k, Object.keys(s[k])]] : [] })),
    export(s) { const data = omit(s, ['title', ...(d.exporta?.omitir ?? [])]); return raiz ? data[raiz] : data },
    draw: (s, doc, esc) => drawData(s, esc),
  }
}

// ---- the core's two Kinds ------------------------------------------------------------------------------------------
export const CORE = 'github.com/ruinosus/dna/v1'
const TYPE = { description: `a type: ${TYPES.join(', ')} (see define.mjs)` }
export const KindKind = {
  apiVersion: CORE,
  schema: {
    type: 'object', additionalProperties: false, required: ['title', 'nome', 'dono', 'campos'],
    properties: {
      title: { type: 'string', minLength: 1 },
      nome: { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'the Kind\'s name, as files will write it in kind:' },
      dono: { type: 'string', pattern: '^[a-z0-9.-]+(/[A-Za-z0-9._-]+)+/v\\d+$', description: 'its apiVersion: the owner\'s namespace and version' },
      titulo: { type: 'string' },
      descricao: { type: 'string' },
      campos: { type: 'object', additionalProperties: TYPE },
      regras: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { soma: { type: 'string' }, igual: { type: 'number' }, tolerancia: { type: 'number' }, unico: { type: 'string' } } } },
      exporta: { type: 'object', additionalProperties: false, properties: { raiz: { type: 'string' }, omitir: { type: 'array', items: { type: 'string' } } } },
    },
  },
  // every type compiles; the rules and the export name fields that are there
  rules(s) {
    const e = []
    for (const [k, t] of Object.entries(s.campos ?? {})) { try { compile(t, k) } catch (x) { e.push({ path: ['spec', 'campos', k], msg: x.message }) } }
    if (s.campos?.title) e.push({ path: ['spec', 'campos', 'title'], msg: 'title is every file\'s own: leave it out of campos' })
    ;(s.regras ?? []).forEach((r, i) => {
      if ((r.soma === undefined) === (r.unico === undefined)) e.push({ path: ['spec', 'regras', i], msg: 'a rule is {soma: list.field, igual: n} or {unico: list.field}' })
      else if (r.soma !== undefined && r.igual === undefined) e.push({ path: ['spec', 'regras', i], msg: 'soma needs igual' })
      const list = String(r.soma ?? r.unico ?? '').split('.')[0]
      if (list && !s.campos?.[list]) e.push({ path: ['spec', 'regras', i], msg: `${list}: no such field in campos` })
    })
    if (s.exporta?.raiz && !s.campos?.[s.exporta.raiz]) e.push({ path: ['spec', 'exporta', 'raiz'], msg: `${s.exporta.raiz}: no such field in campos` })
    return e
  },
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.nome)} <span class="dna-mut">${esc(s.dono)}</span></div><p>${esc(s.descricao ?? s.title)}</p><div class="dna-scroll"><table class="dna-table"><tbody>${Object.entries(s.campos).map(([k, t]) => `<tr><th>${esc(k)}</th><td><code>${esc(typeof t === 'string' ? t : JSON.stringify(t))}</code></td></tr>`).join('')}</tbody></table></div>`,
}

// Tabela: rows of typed columns — for the tables that need no Kind of their own (items, prices, texts, flags…)
export const Tabela = {
  apiVersion: CORE,
  schema: {
    type: 'object', additionalProperties: false, required: ['title', 'colunas', 'linhas'],
    properties: {
      title: { type: 'string', minLength: 1 },
      de: { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'what a row is: Item, Receita, Criatura…' },
      chave: { type: 'string', description: 'the column that is a row\'s id (id when there is one)' },
      colunas: { type: 'object', additionalProperties: TYPE, minProperties: 1 },
      linhas: { type: 'array', items: { type: 'object' } },
      constantes: { type: 'object', description: 'single values beside the rows (a pity, a cap), exported on top' },
      regras: KindKind.schema.properties.regras,
      exporta: { type: 'object', additionalProperties: false, properties: { forma: { enum: ['lista', 'mapa'] }, campo: { type: 'string' } } },
    },
  },
  // the rows are checked against the columns the file declares
  schemaOf(s) {
    try { return { ...Tabela.schema, properties: { ...Tabela.schema.properties, linhas: { type: 'array', items: compile({ tipo: 'objeto', campos: s.colunas ?? {} }, 'colunas') } } } } catch { return Tabela.schema }
  },
  rules(s) {
    const e = []
    try { compile({ tipo: 'objeto', campos: s.colunas }, 'colunas') } catch (x) { return [{ path: ['spec', 'colunas'], msg: x.message }] }
    const key = s.chave ?? (s.colunas.id ? 'id' : undefined)
    if (key && !s.colunas[key]) e.push({ path: ['spec', 'chave'], msg: `${key}: no such column` })
    const out = { refs: [], errors: [] }
    walk({ tipo: 'lista', de: { tipo: 'objeto', campos: s.colunas }, chave: key }, s.linhas, ['spec', 'linhas'], out)
    if (s.exporta?.forma === 'mapa' && !key) e.push({ path: ['spec', 'exporta'], msg: 'forma mapa: the rows need a chave' })
    ;(s.regras ?? []).forEach((r, i) => { if (String(r.soma ?? r.unico).split('.')[0] !== 'linhas') e.push({ path: ['spec', 'regras', i], msg: 'a Tabela\'s rules are on linhas.<column>' }) })
    return [...e, ...out.errors, ...(s.regras ?? []).flatMap((r) => rule(r, s))]
  },
  refs(s) { const out = { refs: [], errors: [] }; try { walk({ tipo: 'lista', de: { tipo: 'objeto', campos: s.colunas } }, s.linhas, ['spec', 'linhas'], out) } catch {} return out.refs },
  ids: (s) => { const key = s.chave ?? (s.colunas?.id ? 'id' : undefined); return key ? { linhas: (s.linhas ?? []).map((x) => x?.[key]) } : {} },
  export(s) {
    const key = s.chave ?? (s.colunas.id ? 'id' : undefined)
    const rows = s.exporta?.forma === 'mapa' ? Object.fromEntries(s.linhas.map((x) => [x[key], omit(x, [key])])) : s.linhas
    return s.constantes ? { ...s.constantes, [s.exporta?.campo ?? 'linhas']: rows } : rows
  },
  draw: (s, doc, esc) => drawData({ title: s.title, ...(s.constantes ?? {}), [s.de ?? 'linhas']: s.linhas }, esc),
  // presented a row at a time: the row lit, its cells told
  present: {
    items: (s) => s.linhas ?? [], selector: '.dna-rows tbody tr',
    say: (row) => Object.entries(row).map(([k, v]) => `${k}: ${v && typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · '),
  },
}
