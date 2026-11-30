// DNA's names went English (2.13.0): a file written with the old ones is rewritten by migrate(). The YAML tree finds
// what to rename; only those words change in the text, so everything else — comments, spacing, quotes — stays byte for byte. It is idempotent: a file already in English comes back the same. The core migrates
// its own Kinds (Kind, Tabela -> Table) and the neutral values ($cor -> $color); a pack brings its own rules
// (pack.migrate: { OldKindName: (doc, h) => … }, pack.renamed: { OldKindName: 'NewKindName' }).
import { isMap, isScalar, isSeq, parseDocument } from 'yaml'

const migrations = {}
const renamed = {}
/** A pack's migration of its old Kind names. */
export function addMigrations(rules = {}, names = {}) { Object.assign(migrations, rules); Object.assign(renamed, names) }
/** The new name of a Kind renamed (for the checker's hint), or undefined. */
export const renamedKind = (old) => renamed[old]

// ---- helpers on the YAML tree: each change is made on the tree (so a rule after it sees the new name) and noted as an
// edit of the text at the node's place, in its own quoting ------------------------------------------------------------
let edits = null
const quoted = (node, v) => (node.type === 'QUOTE_DOUBLE' ? JSON.stringify(v) : node.type === 'QUOTE_SINGLE' ? `'${v.replace(/'/g, "''")}'` : v)
function write(node, v) {
  if (node.value === v) return
  if (edits && node.range && !/^BLOCK/.test(node.type ?? '')) edits.set(node.range[0], [node.range[1], quoted(node, v)])
  node.value = v
}
// ----------------------------------------------------------------------------------------
const keyOf = (p) => (isScalar(p.key) ? p.key.value : p.key)
/** In a map, the keys of `table` take their new names. */
export function renameKeys(map, table) {
  if (!isMap(map)) return
  for (const p of map.items) { const k = keyOf(p); if (Object.hasOwn(table, k)) { if (isScalar(p.key)) write(p.key, table[k]) } }
}
/** The node at a key of a map (or undefined). */
export const at = (map, key) => (isMap(map) ? map.get(key, true) : undefined)
/** Each item of a list node. */
export const each = (seq, fn) => { if (isSeq(seq)) seq.items.forEach(fn) }
/** A scalar's value mapped through `table` (a value not in it stays). */
export function mapValue(node, table) { if (isScalar(node) && typeof node.value === 'string' && Object.hasOwn(table, node.value)) write(node, table[node.value]) }
/** A scalar's text through a function. */
export function editValue(node, fn) { if (isScalar(node) && typeof node.value === 'string') write(node, fn(node.value)) }
/** Every map under a node, the node first. */
export function maps(node, fn) {
  if (isMap(node)) { fn(node); for (const p of node.items) maps(p.value, fn) } else if (isSeq(node)) node.items.forEach((x) => maps(x, fn))
}
const helpers = { renameKeys, at, each, mapValue, editValue, maps }

// ---- the core's own --------------------------------------------------------------------------------------------------
const WORD = { texto: 'text', inteiro: 'integer', numero: 'number', booleano: 'boolean', livre: 'any', lista: 'list', objeto: 'object', mapa: 'map' }
const NEUTRAL = { cor: 'color', vetor2: 'vector2', vetor3: 'vector3', medida: 'measure', medida2: 'measure2', faixa: 'range', retangulo: 'rect', opcao: 'option', corNomeada: 'namedColor', gradiente: 'gradient', curva: 'curve' }
const TYPE_KEYS = { tipo: 'type', de: 'of', chave: 'key', campos: 'fields', obrigatorio: 'required', descricao: 'description', valores: 'values' }
// a type written short: its first word, and a ref to the Table
const typeText = (s) => s.replace(/^(\s*)(\S+)/, (m, sp, w) => sp + (WORD[w.replace(/\*$/, '')] ?? NEUTRAL[w.replace(/\*$/, '')] ?? w.replace(/\*$/, '')) + (w.endsWith('*') ? '*' : '')).replace(/^(\s*ref\s+)Tabela\b/, '$1Table')
// a type, short (a scalar) or long (a map with tipo): only a type's own keys are renamed, never a field's name
function migrateType(node) {
  if (isScalar(node)) return editValue(node, typeText)
  if (!isMap(node)) return
  if (!at(node, 'tipo') && !at(node, 'type')) return
  renameKeys(node, TYPE_KEYS)
  editValue(at(node, 'type'), typeText)
  for (const k of ['of', 'key']) migrateType(at(node, k))
  const fields = at(node, 'fields')
  if (isMap(fields)) for (const p of fields.items) migrateType(p.value)
}
const RULE_KEYS = { soma: 'sum', igual: 'equals', tolerancia: 'tolerance', unico: 'unique' }
const migrateRules = (rules, rowsTo) => each(rules, (r) => { renameKeys(r, RULE_KEYS); for (const k of ['sum', 'unique']) editValue(at(r, k), (v) => (rowsTo ? v.replace(/^linhas\./, 'rows.') : v)) })

addMigrations({
  Kind(doc) {
    const spec = at(doc.contents, 'spec')
    renameKeys(spec, { nome: 'name', dono: 'owner', titulo: 'label', descricao: 'description', campos: 'fields', regras: 'rules', exporta: 'export' })
    const fields = at(spec, 'fields')
    if (isMap(fields)) for (const p of fields.items) migrateType(p.value)
    migrateRules(at(spec, 'rules'))
    renameKeys(at(spec, 'export'), { raiz: 'root', omitir: 'omit' })
  },
  Tabela(doc) {
    mapValue(at(doc.contents, 'kind'), { Tabela: 'Table' })
    const spec = at(doc.contents, 'spec')
    renameKeys(spec, { de: 'of', chave: 'key', colunas: 'columns', linhas: 'rows', constantes: 'constants', regras: 'rules', exporta: 'export' })
    const cols = at(spec, 'columns')
    if (isMap(cols)) for (const p of cols.items) migrateType(p.value)
    migrateRules(at(spec, 'rules'), true)
    const ex = at(spec, 'export')
    renameKeys(ex, { forma: 'as', campo: 'field' })
    mapValue(at(ex, 'as'), { lista: 'list', mapa: 'map' })
  },
}, { Tabela: 'Table' })
// a pack's manifest names Kinds in its exports (Tabela/riscos -> Table/riscos)
const migratePack = (doc) => each(at(at(doc.contents, 'spec'), 'exports'), (x) => editValue(at(x, 'file'), (v) => { const [k, n] = v.split('/'); return renamed[k] ? `${renamed[k]}/${n}` : v }))

/** A DNA text with DNA's old names -> { text, changed }. Idempotent; only the renamed words change. */
export function migrate(text) {
  const doc = parseDocument(text)
  if (doc.errors.length || !isMap(doc.contents)) return { text, changed: false }
  edits = new Map()
  const kind = at(doc.contents, 'kind')?.value
  if (kind === 'Pack') migratePack(doc)
  if (migrations[kind]) migrations[kind](doc, helpers)
  if (renamed[kind]) mapValue(at(doc.contents, 'kind'), renamed)
  // the neutral values, anywhere: {"$cor": …} -> {"$color": …}
  maps(doc.contents, (m) => renameKeys(m, Object.fromEntries(Object.entries(NEUTRAL).map(([a, b]) => [`$${a}`, `$${b}`]))))
  const done = [...edits].sort((a, b) => b[0] - a[0])
  edits = null
  if (!done.length) return { text, changed: false }
  let out = text
  for (const [start, [end, v]] of done) out = out.slice(0, start) + v + out.slice(end)
  return { text: out, changed: true }
}
