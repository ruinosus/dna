// Any data into DNA: the Kind its shape declares (inferred from the values) and the file of its data, so that
// exporting the file gives the data back. A target reads an engine's file into a value (JSON here; an engine's target
// in its own package); this turns the value into DNA, whatever engine it came from.
import { Document, isMap, isScalar, isSeq, visit } from 'yaml'
import { NEUTRAL } from './define.mjs'

// short lists of scalars and small maps of scalars on one line ([90, 235, 225], {x: 700, z: 650}): easier to read and edit
export function stringify(value) {
  const doc = new Document(value)
  visit(doc, {
    Seq(_, n) { if (n.items.length <= 12 && n.items.every(isScalar)) n.flow = true },
    Map(_, n) { if (n.items.length <= 4 && n.items.every((p) => isScalar(p.value) || (isSeq(p.value) && p.value.flow)) && !n.items.some((p) => isMap(p.value))) n.flow = true },
  })
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false })
}

// an engine's value under its neutral name ({"$cor": […]}): its type is that name
const special = (v) => { const k = v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v); return k && k.length === 1 && k[0].startsWith('$') && NEUTRAL.includes(k[0].slice(1)) ? k[0].slice(1) : undefined }
const kindOf = (v) => (v === null || v === undefined ? 'nil' : Array.isArray(v) ? 'lista' : special(v) ?? (typeof v === 'object' ? 'objeto' : typeof v === 'number' ? (Number.isInteger(v) ? 'inteiro' : 'numero') : typeof v === 'boolean' ? 'booleano' : 'texto'))
const isId = (k) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)

/** The type of these values (all the values a field takes across the rows). */
export function infer(values) {
  const vs = values.filter((v) => v !== null && v !== undefined)
  if (!vs.length) return 'livre'
  // an empty table is a list and an object at once: it takes the type of its non-empty siblings
  const empty = (v) => (Array.isArray(v) && !v.length) || (kindOf(v) === 'objeto' && !Object.keys(v).length)
  const full = vs.filter((v) => !empty(v))
  if (!full.length) return 'livre'
  const ks = new Set(full.map(kindOf))
  if (ks.size === 2 && ks.has('inteiro') && ks.has('numero')) return 'numero'
  if (ks.size > 1) return 'livre'
  const k = [...ks][0]
  if (k === 'lista') {
    const items = full.flat()
    const de = infer(items)
    const rows = items.length && items.every((x) => kindOf(x) === 'objeto')
    const ids = rows && items.every((x) => typeof x.id === 'string') && new Set(items.map((x) => x.id)).size === items.length
    return { tipo: 'lista', de, ...(ids && full.length === 1 ? { chave: 'id' } : {}) }
  }
  if (k === 'objeto') {
    const keys = [...new Set(full.flatMap((o) => Object.keys(o)))]
    // many keys that are names (not field names), each holding the same shape: a map
    const values2 = full.flatMap((o) => Object.values(o))
    const shapes = new Set(values2.map(kindOf))
    if (keys.length >= 8 && shapes.size === 1 && !keys.every(isId)) return { tipo: 'mapa', de: infer(values2) }
    if (keys.length >= 12 && shapes.size === 1 && full.length === 1) return { tipo: 'mapa', de: infer(values2) }
    // entries of one shape under names (recipes by what they make, rarities by id): a map of that shape
    const sig = (o) => Object.keys(o).sort().join()
    if (full.length === 1 && keys.length >= 2 && values2.every((v) => kindOf(v) === 'objeto' && Object.keys(v).length >= 2) && new Set(values2.map(sig)).size === 1) return { tipo: 'mapa', de: infer(values2) }
    // across rows, keys that change and values of one scalar type (a cost: {madeira: 8}): a map
    if (full.length >= 2 && new Set(full.map(sig)).size > 1 && shapes.size === 1 && ['inteiro', 'numero', 'texto', 'booleano', ...NEUTRAL].includes([...shapes][0])) return { tipo: 'mapa', de: infer(values2) }
    return { tipo: 'objeto', campos: Object.fromEntries(keys.map((key) => { const t = infer(full.map((o) => o[key])); const all = full.every((o) => o[key] !== undefined && o[key] !== null); return [key, all ? star(t) : t] })) }
  }
  return k
}
const star = (t) => (typeof t === 'string' ? (t === 'livre' ? t : `${t}*`) : { ...t, obrigatorio: true })

/** The two DNA files of a value: { kind: text, data: text }. `apart`: what the source held that is not data (code,
 * an engine's objects), with where — said in the Kind's description. */
export function toDna(value, { name, kindName, api, source, apart = [] }) {
  // a root that is a list or a map (its keys are names, not fields) goes under `linhas`, and the export gives it back
  const rootType = infer([value])
  // a value with a `title` of its own goes under `linhas` too: title is every DNA file's own field
  const list = rootType.tipo !== 'objeto' || 'title' in value
  const top = list ? { linhas: value } : value
  const campos = list ? { linhas: star(rootType) } : rootType.campos
  const kind = {
    apiVersion: 'github.com/ruinosus/dna/v1',
    kind: 'Kind',
    metadata: { name },
    spec: {
      title: `${kindName}: inferred from ${source}`,
      nome: kindName,
      dono: api,
      descricao: `Inferred from ${source} by DNA's importer. Read it, rename what needs a better name, mark the required fields and the references (ref Kind…).${apart.length ? ` Left out, not data (it stays where it came from: somenteDocumentar): ${apart.join(', ')}.` : ''}`,
      campos,
      ...(list ? { exporta: { raiz: 'linhas' } } : {}),
    },
  }
  const data = { apiVersion: api, kind: kindName, metadata: { name }, spec: { title: `${kindName} (${source})`, ...top } }
  const head = (what) => `# ${what} — made by DNA's importer from ${source}.\n`
  return { kind: head(`The Kind ${kindName}`) + stringify(kind), data: head(`The data of ${source}`) + stringify(data) }
}

/** A file's name as a DNA name and a Kind name: Config/ShopPlan.json -> { name: 'shop-plan', kindName: 'ShopPlan' } */
export function names(file) {
  const base = file.split(/[\\/]/).pop().replace(/\.[A-Za-z0-9]+$/, '')
  const kindName = base.replace(/(^|[-_\s])([a-z])/g, (_, __, c) => c.toUpperCase()).replace(/[^A-Za-z]/g, '').replace(/^[a-z]/, (c) => c.toUpperCase()) || 'Dados'
  const name = base.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-|-$/g, '') || 'dados'
  return { name, kindName }
}

/** Two values, field by field: { same, diffs: [{ path, a, b, note? }] }. Lists of rows with an `id` are matched by id;
 * an empty list and an empty map are the same (some engines have one empty table). */
export function diff(a, b) {
  const diffs = []
  let same = 0
  const kind = (v) => (Array.isArray(v) ? 'list' : v === null ? 'nil' : typeof v)
  const empty = (v) => (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)
  function walk(x, y, path) {
    if (empty(x) && empty(y)) { same++; return }
    if (kind(x) !== kind(y)) return diffs.push({ path, a: x, b: y })
    if (Array.isArray(x)) {
      const byId = x.every((r) => r && typeof r === 'object' && 'id' in r) && y.every((r) => r && typeof r === 'object' && 'id' in r)
      if (byId) {
        for (const id of [...new Set([...x.map((r) => r.id), ...y.map((r) => r.id)])]) walk(x.find((r) => r.id === id), y.find((r) => r.id === id), `${path}[${id}]`)
        if (x.map((r) => r.id).join() !== y.filter((r) => x.some((s) => s.id === r.id)).map((r) => r.id).join()) diffs.push({ path, note: `the order differs: ${x.map((r) => r.id).join(', ')} · ${y.map((r) => r.id).join(', ')}` })
        return
      }
      for (let i = 0; i < Math.max(x.length, y.length); i++) walk(x[i], y[i], `${path}[${i + 1}]`)
      return
    }
    if (x && typeof x === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], path ? `${path}.${k}` : k); return }
    if (x === undefined || y === undefined) return diffs.push({ path, a: x, b: y })
    if (x === y || (typeof x === 'number' && Math.abs(x - y) < 1e-9) || (Number.isNaN(x) && Number.isNaN(y))) same++
    else diffs.push({ path, a: x, b: y })
  }
  walk(a, b, '')
  return { same, diffs }
}

/** A diff in words: the first side is the DNA's, the second the source's. */
export function diffText({ same, diffs }, [one, two] = ['DNA', 'source']) {
  const show = (v) => (v === undefined ? '—' : typeof v === 'number' && !Number.isFinite(v) ? String(v) : JSON.stringify(v))
  const lines = diffs.map((d) => (d.note ? `✗ ${d.path}: ${d.note}` : d.a === undefined ? `✗ ${d.path}: only in the ${two} (${show(d.b)})` : d.b === undefined ? `✗ ${d.path}: only in the ${one} (${show(d.a)})` : `✗ ${d.path}: ${one} ${show(d.a)} · ${two} ${show(d.b)}`))
  return [...lines, diffs.length ? `\n${diffs.length} difference${diffs.length > 1 ? 's' : ''}, ${same} values the same` : `✓ the same data: ${same} values, none differs`].join('\n')
}
