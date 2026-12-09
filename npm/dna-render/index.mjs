// @ruinosus/dna-render — reads a DNA file, checks it against its Kind and draws it. Like Mermaid in how it behaves
// (a text block becomes a drawing, the error says its line), without using Mermaid. The Kinds come from packs:
//
//   import { use, check, render, toMermaid } from '@ruinosus/dna-render'
//   import keepforge from '@ruinosus/keepforge-kinds'
//   use(keepforge)
//   check(text, { file })  -> { doc, kind, errors: [{ line, msg }] }   every error at once, each with its line
//   render(text, { file }) -> { ok, kind, html, errors }
//   toMermaid(text)        -> Mermaid text, for where only Mermaid is drawn (GitHub), or null
//   register(kind, { apiVersion, schema, rules?, draw?, mermaid? })
//   run()                  -> in a page: every <pre class="dna"> and <code class="language-dna"> becomes its drawing
import { LineCounter, isMap, isSeq, parseDocument } from 'yaml'
import { defineKind, KindKind, Table, runRules } from './define.mjs'
import { Method } from './method.mjs'
import { WorkItem } from './workitem.mjs'
import { Tale } from './tale.mjs'
import { Codex } from './codex.mjs'
import { addMigrations, migrate, renamedKind } from './migrate.mjs'

export const version = '0.18.0'
const kinds = {}
const HEADER = ['apiVersion', 'kind', 'metadata', 'spec']
const NAME = /^[a-z0-9-]+$/
/** A Kind's name with hyphens between its words (RiskReview → risk-review): a file name may use it. */
export const kebab = (kind) => String(kind).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function register(kind, def) {
  if (!def?.apiVersion || !def?.schema) throw new Error(`register(${kind}): apiVersion and schema are required`)
  kinds[kind] = def
}

/** A pack: { apiVersion, kinds: { Kind: { schema, rules?, ruleSet?, draw?, mermaid? } }, migrate?, renamed? } — migrate and
 * renamed rewrite its files' old names (dna migrate-names). */
export function use(pack) {
  for (const [kind, def] of Object.entries(pack.kinds)) register(kind, { apiVersion: pack.apiVersion, ...def })
  if (pack.migrate || pack.renamed) addMigrations(pack.migrate, pack.renamed)
}
export { migrate }
const OLD = 'this file uses DNA\'s old names (before 2.13.0): run dna migrate-names <its folder>'

export const known = () => Object.keys(kinds)

// The core's one Kind: a pack's manifest, dna-pack.yaml in the pack's folder — its name, the Kinds' owners it uses
// (apiVersion), and the files it exports, each as <Kind>/<metadata.name> to a path, for a target (json, or an engine's).
export const PACK_FILE = 'dna-pack.yaml'
// a Kind declared in DNA (kind: Kind) and the generic Table: ./define.mjs
register('Kind', KindKind)
register('Table', Table)
register('Method', { apiVersion: 'github.com/ruinosus/dna/v1', ...Method })
register('WorkItem', { apiVersion: 'github.com/ruinosus/dna/v1', ...WorkItem })
register('Tale', { apiVersion: 'github.com/ruinosus/dna/v1', ...Tale })
register('Codex', { apiVersion: 'github.com/ruinosus/dna/v1', ...Codex })
const builtIn = new Set(['Pack', 'Kind', 'Table', 'Method', 'WorkItem', 'Tale', 'Codex'])

/** Registers the Kind a `kind: Kind` text declares: { kind, errors }. A pack's Kind (Fishing…) or a core one is not redeclared. */
export function declare(text, { file } = {}) {
  const r = check(text, file ? { file } : {})
  if (r.errors.length || r.kind !== 'Kind') return { errors: r.errors.length ? r.errors : [{ line: 1, msg: 'not a Kind declaration (kind: Kind)' }] }
  const s = r.doc.spec
  if (builtIn.has(s.name) || (kinds[s.name] && !kinds[s.name].declared)) return { errors: [{ line: r.at(['spec', 'name']), msg: `${s.name} is a Kind DNA has already: declare another name` }] }
  register(s.name, defineKind(s))
  return { kind: s.name, errors: [] }
}
register('Pack', {
  apiVersion: 'github.com/ruinosus/dna/v1',
  schema: {
    type: 'object', additionalProperties: false, required: ['title', 'uses'],
    properties: {
      title: { type: 'string', minLength: 1 },
      uses: { type: 'array', minItems: 1, uniqueItems: true, items: { type: 'string', pattern: '^[a-z0-9.-]+(/[A-Za-z0-9._-]+)+/v\\d+$' } },
      exports: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['file', 'to'],
          properties: {
            file: { type: 'string', pattern: '^[A-Z][A-Za-z]+/([a-z0-9_-]+|\\*)$', description: '<Kind>/<metadata.name>, or <Kind>/* for every file of the Kind' },
            to: { type: 'string', minLength: 1 },
            target: { type: 'string', pattern: '^[a-z0-9-]+$', description: 'the engine\'s target: json, or one a package registers' },
            format: { type: 'string', pattern: '^[a-z0-9-]+$', description: 'the older name of target' },
            shape: { type: 'string', minLength: 1, description: "the Kind's export shape (Fishing: mystic-spots, level…)" },
          },
        },
      },
    },
  },
  refs: (s) => (s.exports || []).map((x, i) => (x.file.endsWith('/*') ? null : { path: ['spec', 'exports', i, 'file'], kind: x.file.split('/')[0], id: x.file.split('/')[1] })).filter(Boolean),
})

// ---- the JSON Schema subset the Kinds use ------------------------------------------------------------------------
const show = (v) => JSON.stringify(v)
function validate(s, v, path, out) {
  const at = path.join('.')
  if (s.oneOf) {
    const fits = s.oneOf.filter((alt) => { const e = []; validate(alt, v, path, e); return !e.length })
    if (fits.length !== 1) out.push({ path, msg: `${at}: ${show(v)} does not fit${s.description ? `; expected ${s.description}` : ''}` })
    return
  }
  const t = s.type
  // some engines have one empty table (Lua): {} is an empty list and [] an empty map
  const emptyTable = (Array.isArray(v) && !v.length) || (v !== null && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)
  const typeOk = !t || (t === 'object' ? v !== null && typeof v === 'object' && (!Array.isArray(v) || emptyTable)
    : t === 'array' ? Array.isArray(v) || emptyTable : t === 'integer' ? Number.isInteger(v) : t === 'number' ? typeof v === 'number'
      : t === 'boolean' ? typeof v === 'boolean' : t === 'string' ? typeof v === 'string' : true)
  const unit = s.unit ? ` ${s.unit}` : ''
  if (!typeOk) { out.push({ path, msg: `${at}: must be ${t === 'object' ? 'a map' : t === 'array' ? 'a list' : `a ${t}`}${s.unit ? ` in ${s.unit}` : ''}, not ${show(v)}` }); return }
  if (s.enum && !s.enum.includes(v)) out.push({ path, msg: `${at}: ${show(v)} is not one of ${s.meanings ? s.enum.map((x) => `${x} (${s.meanings[x]})`).join(', ') : s.enum.join(', ')}` })
  if (typeof v === 'string') {
    if (s.minLength && v.length < s.minLength) out.push({ path, msg: `${at}: empty` })
    if (s.pattern && !new RegExp(s.pattern).test(v)) out.push({ path, msg: `${at}: ${show(v)} is not in the form ${s.pattern}` })
  }
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) out.push({ path, msg: `${at}: at least ${s.minimum}${unit}` })
    if (s.maximum !== undefined && v > s.maximum) out.push({ path, msg: `${at}: at most ${s.maximum}${unit}` })
    if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) out.push({ path, msg: `${at}: above ${s.exclusiveMinimum}` })
  }
  if (Array.isArray(v)) {
    if (s.minItems && v.length < s.minItems) out.push({ path, msg: `${at}: at least ${s.minItems} item${s.minItems > 1 ? 's' : ''}` })
    if (s.maxItems !== undefined && v.length > s.maxItems) out.push({ path, msg: `${at}: at most ${s.maxItems} item${s.maxItems === 1 ? '' : 's'}` })
    if (s.uniqueItems && new Set(v.map(show)).size !== v.length) out.push({ path, msg: `${at}: an item is repeated` })
    if (s.items) v.forEach((x, i) => validate(s.items, x, [...path, i], out))
  }
  if (t === 'object') {
    for (const r of s.required || []) if (!(r in v)) out.push({ path, msg: `${at}: \`${r}\` is missing` })
    for (const [k, x] of Object.entries(v)) {
      if (s.properties?.[k]) validate(s.properties[k], x, [...path, k], out)
      else if (s.additionalProperties && typeof s.additionalProperties === 'object') validate(s.additionalProperties, x, [...path, k], out)
      else if (s.additionalProperties === false) out.push({ path: [...path, k], msg: `${at}: unknown field \`${k}\`${s.properties ? ` (the fields: ${Object.keys(s.properties).join(', ')})` : ''}` })
    }
  }
}

// the line of a path (spec.phases.2.camera): the deepest node of it that is in the text
function lineOf(yamlDoc, lc, path) {
  let node = yamlDoc.contents, line = 1
  for (const p of path) {
    if (isMap(node)) {
      const pair = node.items.find((it) => it.key?.value === p)
      if (!pair) break
      line = lc.linePos(pair.key.range[0]).line
      node = pair.value
    } else if (isSeq(node) && node.items[p]) {
      node = node.items[p]
      line = lc.linePos(node.range[0]).line
    } else break
  }
  return line
}

/** Checks a DNA text (and, given, its file name): every error at once, each with the line to fix. */
// what is certainly a key or a token, by its shape (a long hexadecimal is not: a git commit's id looks like one)
const SECRET = [
  /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/, /\bor-v1-[A-Za-z0-9]{16,}/, /\bBearer\s+[A-Za-z0-9._~+/-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bgithub_pat_[A-Za-z0-9_]{30,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bxi-api-key\s*[:=]\s*\S{8,}/i,
]
/** The strings of a spec that look like a key or a token: [{ path, msg }]. */
export function secrets(v, path = []) {
  if (typeof v === 'string') return SECRET.some((re) => re.test(v)) ? [{ path, msg: 'this looks like a key or a token: name where it lives (a Keychain item, a variable), never its value' }] : []
  if (Array.isArray(v)) return v.flatMap((x, i) => secrets(x, [...path, i]))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => secrets(x, [...path, k]))
  return []
}

/** A Kind's JSON Schema, of a whole file (apiVersion, kind, metadata, spec): for a validator or an AI outside DNA. The
 * rules between fields stay in DNA's checker: a JSON Schema cannot say them. */
export function schemaOf(kind) {
  const def = kinds[kind]
  if (!def) throw new Error(`no Kind ${kind} here (the Kinds: ${known().join(', ')})`)
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `${def.apiVersion}/${kind}`,
    title: `${kind} (${def.apiVersion})`,
    description: 'A DNA file. Its rules between fields are checked by DNA, not by this schema.',
    type: 'object', additionalProperties: false, required: ['apiVersion', 'kind', 'metadata', 'spec'],
    properties: {
      apiVersion: { const: def.apiVersion },
      kind: { const: kind },
      metadata: { type: 'object', required: ['name'], properties: { name: { type: 'string', pattern: '^[a-z0-9-]+$' } } },
      spec: def.schema,
    },
  }
}

export function check(text, { file } = {}) {
  const lc = new LineCounter()
  const yamlDoc = parseDocument(text, { lineCounter: lc, prettyErrors: false })
  const lines = text.split('\n')
  // the commonest break: a sentence with ': ' or ', ' left without quotes, read as more keys
  const QUOTE = ' — a sentence with ": " or ", " in it goes in quotes: key: "…"'
  const sentence = (n) => { const l = lines[n - 1] ?? ''; return /:\s.*:\s/.test(l) || (/[{[]/.test(l) && /:\s[^,{}[\]]*,\s[^:]*[,}]/.test(l)) }
  if (yamlDoc.errors.length) {
    return { errors: yamlDoc.errors.map((e) => { const line = lc.linePos(e.pos[0]).line; return { line, msg: `YAML: ${e.message.split('\n')[0]}${sentence(line) ? QUOTE : ''}` } }) }
  }
  const doc = yamlDoc.toJS()
  const at = (path) => lineOf(yamlDoc, lc, path)
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { errors: [{ line: 1, msg: `a DNA file is a map with ${HEADER.join(', ')}` }] }
  const errors = []
  const keys = Object.keys(doc)
  if (keys.join() !== HEADER.join()) {
    const missing = HEADER.filter((k) => !keys.includes(k)), extra = keys.filter((k) => !HEADER.includes(k))
    errors.push({ line: extra.length ? at([extra[0]]) : 1, msg: `the top keys are ${HEADER.join(', ')}, in this order, and nothing else${missing.length ? ` — missing: ${missing.join(', ')}` : ''}${extra.length ? ` — not one: ${extra.join(', ')}` : ''}${!missing.length && !extra.length ? ` — the order here: ${keys.join(', ')}` : ''}` })
  }
  const def = kinds[doc.kind]
  if (!def) errors.push({ line: at(['kind']), msg: renamedKind(doc.kind) ? `kind ${show(doc.kind)} is now ${renamedKind(doc.kind)}: run dna migrate-names <its folder>` : `kind ${show(doc.kind)}: unknown (the Kinds: ${known().join(', ') || 'none — no pack in use'})` })
  else if (doc.apiVersion !== def.apiVersion) errors.push({ line: at(['apiVersion']), msg: `apiVersion ${show(doc.apiVersion)}: ${doc.kind} is ${def.apiVersion}` })
  const name = doc.metadata?.name
  if (typeof name !== 'string' || !NAME.test(name)) errors.push({ line: at(['metadata', 'name']), msg: 'metadata.name: lowercase letters, digits and hyphens' })
  if (file !== undefined) {
    const base = String(file).split(/[\\/]/).pop()
    const m = /^([a-z0-9-]+)\.([a-z0-9-]+)\.dna\.yaml$/.exec(base)
    const want = def && typeof name === 'string' && NAME.test(name) ? `${name}.${kebab(doc.kind)}.dna.yaml` : '<metadata.name>.<kind>.dna.yaml'
    if (!m) errors.push({ line: 1, msg: `file name ${base}: it is ${want}${/\.dna$/.test(base) ? ' (the bare .dna is another format)' : ''}` })
    // a Kind of several words may also be written with hyphens: RiskReview → risk-review
    else if (def && base !== want && base !== `${name}.${doc.kind.toLowerCase()}.dna.yaml`) errors.push({ line: 1, msg: `file name ${base}: it is ${want} (metadata.name, then the kind in lowercase, a hyphen between its words)` })
  }
  if (def) {
    const out = []
    validate(def.schemaOf?.(doc.spec) ?? def.schema, doc.spec, ['spec'], out)
    // the rules between fields run on a broken spec too (every error at once); one that trips on a shape the
    // schema already refused adds nothing
    // a Kind written in JS may also hand over `ruleSet`: rules as data ({sum|unique|ref|reachable}), run by the core
    if (def.rules || def.ruleSet) try { out.push(...(def.rules?.(doc.spec) ?? []), ...runRules(def.ruleSet, doc.spec)) } catch {}
    // no file of any Kind holds a key or a token: it names where one lives, never its value
    out.push(...secrets(doc.spec, ['spec']))
    for (const e of out) {
      const line = at(e.path)
      // an «unknown field» that is half a sentence: the rest of a value cut at ', ' or ': '
      const cut = /unknown field `[^`]*\s[^`]*`/.test(e.msg) && sentence(line)
      errors.push({ line, msg: cut ? `${e.msg}${QUOTE}` : e.msg })
    }
  }
  // a file refused for its old names is told so, once, on top
  if (errors.length && !renamedKind(doc.kind) && migrate(text).changed) errors.push({ line: 1, msg: OLD })
  errors.sort((a, b) => a.line - b.line)
  return { doc, kind: doc.kind, errors, at }
}

// ---- a pack: many files, and what one says of another -----------------------------------------------------------
// A Kind may say what its file holds for the others (`ids(spec)` -> { collection: [id…] }) and what it points at
// (`refs(spec)` -> [{ path, kind, name? , collection?, id, in?, soft? }]): a ref with `collection` is an id inside a
// file of `kind` (the file named `in`, or any); without it, the `metadata.name` of a file of `kind`. A `soft` ref is
// checked only when the pack has a file of that kind. A `local` ref is an id of a list of the same file. An id that
// any file may hold and that two files hold is ambiguous: the ref names the file.

/** Checks every file and what each says of the others: [{ file, text }] (dna-pack.yaml among them, when the pack has
 * one) -> { files: [{ file, doc, kind, at }], errors: [{ file, line, msg }], manifest }.
 * `exists(root, file)` checks the files a Kind points at outside the pack (a Mechanic's `where`, from its game's root):
 * true, false, or undefined when that root was not given (then it is not checked). `read(root, file)` gives a file's text
 * (or undefined), for the words a Kind says the code holds (`mentions`: a save key, an event's name, a Table's flag). */
export function checkPack(sources, { exists, read } = {}) {
  const errors = [], files = []
  // first the Kinds the pack declares, so its other files can be of them
  for (const { file, text } of sources) {
    if (!/^kind:\s*Kind\s*$/m.test(text)) continue
    const d = declare(text, { file })
    if (d.errors.length) for (const e of d.errors) errors.push({ file, ...e })
  }
  for (const { file, text } of sources) {
    const isManifest = String(file).split(/[\\/]/).pop() === PACK_FILE
    const r = check(text, isManifest ? {} : { file })
    if (isManifest && r.doc && r.kind !== 'Pack') r.errors.push({ line: 1, msg: `${PACK_FILE} is a Pack (apiVersion github.com/ruinosus/dna/v1, kind: Pack)` })
    for (const e of r.errors) errors.push({ file, ...e })
    if (r.doc && !r.errors.length) files.push({ file, doc: r.doc, kind: r.kind, at: r.at })
  }
  const manifest = files.find((f) => f.kind === 'Pack')?.doc
  if (manifest) {
    const uses = manifest.spec.uses
    for (const f of files) if (f.kind !== 'Pack' && !uses.includes(f.doc.apiVersion)) errors.push({ file: f.file, line: f.at(['apiVersion']), msg: `apiVersion ${f.doc.apiVersion}: the pack ${manifest.metadata?.name} uses ${uses.join(', ')} (dna-pack.yaml)` })
  }
  const byKind = {}
  for (const f of files) {
    // a name is the file's id among its Kind; a Kind may make it unique inside something else (a Mechanic inside its game)
    const k = (byKind[f.kind] ||= {}), id = kinds[f.kind].key?.(f.doc.spec, f.doc.metadata.name) ?? f.doc.metadata.name
    if (k[id]) errors.push({ file: f.file, line: f.at(['metadata', 'name']), msg: `metadata.name ${f.doc.metadata.name}: another ${f.kind} has it (${k[id].file})` })
    else k[id] = f
  }
  for (const f of files) {
    for (const r of kinds[f.kind].refs?.(f.doc.spec) ?? []) {
      const idsOf = (t, kind) => kinds[kind].ids?.(t.doc.spec)[r.collection]
      if (r.local) {
        const own = idsOf(f, f.kind)
        if (!own) errors.push({ file: f.file, line: f.at(r.path), msg: `.${r.collection}: this ${f.kind} has no list with a key named ${r.collection} at its top` })
        else if (!own.includes(r.id)) errors.push({ file: f.file, line: f.at(r.path), msg: `${JSON.stringify(r.id)}: not one of the ${r.collection} of this file (${own.join(', ') || 'none'})` })
        continue
      }
      const pool = byKind[r.kind] ?? {}
      const where = r.in ? (pool[r.in] ? [pool[r.in]] : []) : Object.values(pool)
      if (!Object.keys(pool).length && r.soft) continue
      if (r.in && !where.length) { errors.push({ file: f.file, line: f.at(r.path), msg: `${r.kind} ${JSON.stringify(r.in)}: no such file in the pack (${Object.keys(pool).join(', ') || `no ${r.kind}`})` }); continue }
      const hits = r.collection ? where.filter((t) => (idsOf(t, r.kind) ?? []).includes(r.id)) : where.filter((t) => t.doc.metadata.name === r.id)
      if (hits.length > 1 && r.collection && !r.in) errors.push({ file: f.file, line: f.at(r.path), msg: `${JSON.stringify(r.id)} is in ${hits.length} ${r.kind} files (${hits.map((t) => t.doc.metadata.name).sort().join(', ')}): write ref ${r.kind}/<name>.${r.collection}` })
      if (!hits.length) {
        // the name of a file of another Kind: said, as the likely slip
        const other = r.collection ? undefined : Object.keys(byKind).find((k) => k !== r.kind && Object.values(byKind[k]).some((t) => t.doc.metadata.name === r.id))
        errors.push({ file: f.file, line: f.at(r.path), msg: `${JSON.stringify(r.id)}: ${r.collection ? `not one of the ${r.collection} of ${r.in ?? `any ${r.kind}`}` : `no ${r.kind} has this name`} in the pack${other ? ` (there is a ${other} named ${JSON.stringify(r.id)})` : ''}` })
      }
    }
    // what a Kind says of another file beyond an id (an album page's zones against its fish's zones…)
    const find = (kind, name) => (name ? byKind[kind]?.[name]?.doc : Object.values(byKind[kind] ?? {})[0]?.doc)
    const docsOf = (kind) => Object.values(byKind[kind] ?? {}).map((g) => g.doc)
    for (const e of kinds[f.kind].packRules?.(f.doc.spec, find, known(), docsOf) ?? []) errors.push({ file: f.file, line: f.at(e.path), msg: e.msg })
    if (exists) for (const p of kinds[f.kind].paths?.(f.doc.spec) ?? []) {
      if (exists(p.root, p.file) === false) errors.push({ file: f.file, line: f.at(p.path), msg: `${p.file}: not in ${p.root}'s repository` })
    }
    // a word the game's code holds: in one of the files named, from the game's root (checked when that root is given)
    if (read) for (const m of kinds[f.kind].mentions?.(f.doc.spec) ?? []) {
      const texts = m.files.map((x) => read(m.root, x))
      if (texts.every((t) => t === undefined)) continue
      if (!texts.some((t) => t?.includes(m.word))) errors.push({ file: f.file, line: f.at(m.path), msg: `${JSON.stringify(m.word)}: not in ${m.files.join(', ')} (${m.root}'s code)` })
    }
  }
  errors.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1))
  return { files, errors, manifest }
}

// ---- export: a file as the data an engine reads -------------------------------------------------------------------
// DNA's core knows no engine. A TARGET turns the data into an engine's file: { name, extension, serialize(data,
// { from, version, notes }) -> text }; notes: { comments: {path: text}, types: {path: text} }, what the file says of
// its fields, written by a target that has a way to (a comment line, a type annotation), left out by one that has not (and, for an importer, reads one back). The core has `json`, for any engine; an engine's
// target lives in its own package and registers itself (registerTarget).
const targets = {}
export function registerTarget(t) { targets[t.name] = t }
export const knownTargets = () => Object.keys(targets)
// JSON has no infinity and no NaN: they travel as text
const finite = (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v)
registerTarget({ name: 'json', extension: '.json', serialize: (data) => `${JSON.stringify(data, finite, 2)}\n` })
// an older dna-pack.yaml says format: the same name as target
const targetOf = (t) => t ?? 'json'

function serialize(data, target, from, notes) {
  const t = targets[targetOf(target)]
  if (!t) throw new Error(`no target «${targetOf(target)}» here (the targets: ${knownTargets().join(', ')}): an engine's target comes in its own package`)
  return t.serialize(data, { from, version, ...(notes ? { notes } : {}) })
}
const notesOf = (doc) => kinds[doc.kind].notes?.(doc.spec)
const dataOf = (doc, shape) => (kinds[doc.kind].export ? kinds[doc.kind].export(doc.spec, doc, { shape }) : doc.spec)

/** A checked file as an engine's data: { ok, data, text, errors }. target: json (default) or a registered one;
 * shape: the Kind's export shape. A Kind without `export` gives its spec as it is. */
export function exportDoc(text, { target, format, file, shape } = {}) {
  const { doc, errors } = check(text, { file })
  if (errors.length) return { ok: false, errors }
  const data = dataOf(doc, shape)
  return { ok: true, errors: [], data, text: serialize(data, target ?? format, file ? String(file).split(/[\\/]/).pop() : `${doc.metadata.name}.${doc.kind.toLowerCase()}.dna.yaml`, shape ? undefined : notesOf(doc)) }
}

/** One export of dna-pack.yaml ({ file: 'Kind/name' or 'Kind/*', target, shape }) from checkPack's files: { data, text }. */
export function exportPack(files, { file, target, format, shape }) {
  const [kind, name] = file.split('/')
  const docs = files.filter((f) => f.kind === kind && (name === '*' || f.doc.metadata.name === name)).map((f) => f.doc)
  if (!docs.length) throw new Error(`no ${file} in the pack`)
  const def = kinds[kind]
  const data = name === '*' ? (def.exportAll ? def.exportAll(docs, { shape }) : docs.map((d) => dataOf(d, shape))) : dataOf(docs[0], shape)
  return { data, text: serialize(data, target ?? format, name === '*' ? `every ${kind} of the pack` : `${docs[0].metadata.name}.${kind.toLowerCase()}.dna.yaml`, name === '*' || shape ? undefined : notesOf(docs[0])) }
}

export function errorsHtml(errors) {
  return `<div class="dna-err"><b>✗ DNA refused the text</b><ul>${errors.map((e) => `<li><code>line ${e.line}</code> ${esc(e.msg)}</li>`).join('')}</ul></div>`
}

function addStyle() {
  if (typeof document === 'undefined' || document.getElementById('dna-render-css')) return
  const st = document.createElement('style')
  st.id = 'dna-render-css'
  st.textContent = css
  document.head.appendChild(st)
}

/** In a page it also puts the drawings' CSS in <head>, once; elsewhere (Node) the page takes `css` itself. */
export function render(text, opts) {
  addStyle()
  const { doc, errors } = check(text, opts)
  if (errors.length) return { ok: false, errors, html: errorsHtml(errors) }
  const d = kinds[doc.kind]
  const body = d.draw ? d.draw(doc.spec, doc, esc) : `<div class="dna-mut">✓ ${esc(doc.kind)} checked. This Kind has no drawing yet.</div>`
  return { ok: true, kind: doc.kind, errors: [], html: `<div class="dna-out dna-${doc.kind.toLowerCase()}">${body}</div>` }
}

export function toMermaid(text) {
  const { doc, errors } = check(text)
  return errors.length || !kinds[doc.kind].mermaid ? null : kinds[doc.kind].mermaid(doc.spec, doc)
}

export const css = `.dna-block,.dna-out{--dna-line:color-mix(in srgb,currentColor 22%,transparent);--dna-fill:color-mix(in srgb,currentColor 5%,transparent);--dna-acc:#0b7fb0;--dna-bad:#d93a6a;font:15px/1.45 system-ui,sans-serif}
.dna-title{font-weight:800;font-size:18px;margin:0 0 8px}.dna-mut{opacity:.7;font-size:14px}.dna-scroll{overflow-x:auto}
.dna-svg text{fill:currentColor}.dna-node rect{fill:var(--dna-fill);stroke:var(--dna-line);stroke-width:1.5}.dna-start rect{stroke:var(--dna-acc);stroke-width:2.5}.dna-end rect{stroke-width:3}
.dna-t{font-weight:700;font-size:15px}.dna-s{font-size:13px;fill:var(--dna-acc)!important;font-weight:700}.dna-m{font-size:13px;opacity:.8}.dna-edge{fill:none;stroke:var(--dna-acc);stroke-width:1.8}.dna-head{fill:var(--dna-acc)}
.dna-quest{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.dna-col{display:flex;flex-direction:column;gap:6px}.dna-lab{font-size:12px;opacity:.7}.dna-arrow{font-size:22px;color:var(--dna-acc)}
.dna-chip{display:inline-block;margin:2px 0;border:1px dashed var(--dna-line);border-radius:99px;padding:2px 10px;font-size:13px}.dna-card{border:1.5px solid var(--dna-line);background:var(--dna-fill);border-radius:12px;padding:14px;min-width:240px;flex:1}
.dna-steps{list-style:none;margin:10px 0;padding:0;display:flex;flex-direction:column;gap:6px}.dna-steps li{display:flex;gap:10px;align-items:center}.dna-steps li>b{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--dna-acc);color:#fff;font-size:13px}
.dna-reward{border-top:1px solid var(--dna-line);padding-top:8px;font-weight:700}
.dna-h{font-size:15px;margin:16px 0 8px}.dna-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:10px}.dna-grid .dna-card{min-width:0}.dna-row{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.dna-table{border-collapse:collapse;width:100%;margin-top:10px}.dna-table th{text-align:left;font-weight:700;padding:8px 10px 8px 0;white-space:nowrap;vertical-align:top}.dna-table td{padding:8px 0;border-top:1px solid var(--dna-line)}.dna-table th{border-top:1px solid var(--dna-line)}.dna-table .dna-chip{display:inline-block;margin:2px 0}
.dna-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}.dna-steps-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.dna-stickers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.dna-sticker{border:1px solid var(--dna-line);border-radius:8px;padding:6px;font-size:12px;display:flex;flex-direction:column;gap:2px;overflow-wrap:anywhere}.dna-sticker b{color:var(--dna-acc)}
.dna-locked{border-style:dashed}.dna-soon{opacity:.5}
.dna-cov{font-weight:700;border-radius:99px;padding:1px 8px}.dna-cov-nenhuma{background:color-mix(in srgb,var(--dna-bad) 18%,transparent)}.dna-cov-parcial{background:color-mix(in srgb,#e0a100 22%,transparent)}.dna-cov-completa{background:color-mix(in srgb,#0f9a62 22%,transparent)}
.dna-stepping .dna-node,.dna-stepping .dna-steps li,.dna-stepping .dna-grid>.dna-card,.dna-stepping .dna-table tr{opacity:.35;transition:opacity .2s}.dna-stepping .dna-lit{opacity:1!important}.dna-stepping .dna-node.dna-lit rect{stroke-width:3.5}
.dna-note{margin-top:20px;font-size:clamp(17px,2.4vw,22px);font-weight:700;overflow-wrap:anywhere}.dna-slide-title{font-size:28px;margin:0 0 20px}
.dna-present{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:Canvas;color:CanvasText;font:18px/1.45 system-ui,sans-serif;outline:0}
.dna-present .dna-slide{flex:1;min-width:0;width:100%;box-sizing:border-box;overflow:auto;padding:max(24px,env(safe-area-inset-top)) max(16px,4vw) 16px}
.dna-present footer{display:flex;gap:12px;justify-content:center;align-items:center;padding:10px 10px max(10px,env(safe-area-inset-bottom))}
.dna-present footer button,.dna-present-button{min-width:44px;min-height:44px;font:600 16px system-ui,sans-serif;border:1px solid var(--dna-line,#8888);border-radius:8px;background:transparent;color:inherit;cursor:pointer}
.dna-present-button{min-height:36px;padding:0 12px;margin-bottom:8px}
.dna-err{border-left:3px solid var(--dna-bad);padding:8px 12px;background:color-mix(in srgb,var(--dna-bad) 8%,transparent);border-radius:0 8px 8px 0}.dna-err ul{margin:6px 0 0;padding-left:18px}.dna-err code{color:var(--dna-bad);font-weight:700}`

// ---- present: a block as slides --------------------------------------------------------------------------------
// The whole drawing first, then one slide per item a Kind tells (`present: { items, selector, say }`: a Flow's phases,
// a Quest's steps…), the same drawing with that item lit and told below. A text the checker refuses is one slide with
// its lines to fix. Pure: the VS Code extension and a page build the same slides.

/** [{ title?, text }] (or one text) -> [{ title, html, lit?: [selector, n], note?, at?: [n, of] }] */
export function slides(blocks) {
  const out = []
  for (const b of typeof blocks === 'string' ? [{ text: blocks }] : blocks) {
    const { html } = render(b.text)
    out.push({ title: b.title ?? '', html })
    const { doc, errors } = check(b.text)
    const p = doc && !errors.length && kinds[doc.kind].present
    if (!p) continue
    const items = p.items(doc.spec) || []
    items.forEach((x, i) => out.push({ title: b.title ?? '', html, lit: [p.selector, i], note: p.say(x, i, doc.spec), at: [i + 1, items.length] }))
  }
  return out
}

/** Paints slide `s` into `el` (lit item, its note). For a page or a webview that keeps its own frame. */
export function paint(el, s) {
  el.innerHTML = s ? s.html : '<p class="dna-mut">No DNA block.</p>'
  if (s?.title) { const h = document.createElement('h1'); h.className = 'dna-slide-title'; h.textContent = s.title; el.prepend(h) }
  el.classList.toggle('dna-stepping', !!s?.lit)
  if (s?.lit) {
    el.querySelectorAll(s.lit[0])[s.lit[1]]?.classList.add('dna-lit')
    const p = document.createElement('p')
    p.className = 'dna-note'
    p.textContent = s.note ?? ''
    el.append(p)
  }
}

/** Presents in the page, full screen: an element (its DNA text), a text, or blocks [{ title, text }].
 * ← → (space, PageUp/PageDown) move, Esc closes, F full screen, a swipe on a phone. -> { show(n), update(blocks), close() } */
export function present(what, { start = 0 } = {}) {
  addStyle()
  const textOf = (x) => (typeof x === 'string' ? x : x.dataset?.dnaText ?? x.textContent)
  let list = slides(Array.isArray(what) ? what : textOf(what)), at = start
  const box = document.createElement('div')
  box.className = 'dna-present'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-label', 'DNA presentation')
  box.tabIndex = -1
  box.innerHTML = '<main class="dna-slide"></main><footer><button data-go="-1" aria-label="Previous">←</button><span class="dna-count"></span><button data-go="1" aria-label="Next">→</button><button data-full aria-label="Full screen">⛶</button><button data-close aria-label="Close">✕</button></footer>'
  const slide = box.querySelector('.dna-slide'), count = box.querySelector('.dna-count')
  const show = (n = at) => {
    at = Math.max(0, Math.min(n, list.length - 1))
    paint(slide, list[at])
    count.textContent = list.length ? `${at + 1} / ${list.length}` : ''
  }
  const full = () => { try { document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen?.() } catch {} }
  const close = () => { document.removeEventListener('keydown', key, true); try { if (document.fullscreenElement === box) document.exitFullscreen() } catch {} box.remove() }
  const key = (e) => {
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) show(at + 1)
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) show(at - 1)
    else if (e.key === 'Escape') close()
    else if (e.key === 'f' || e.key === 'F') full()
    else return
    e.preventDefault()
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest?.('button')
    if (!b) return
    if (b.dataset.go) show(at + Number(b.dataset.go))
    else if ('full' in b.dataset) full()
    else if ('close' in b.dataset) close()
  })
  let x0 = null
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX }, { passive: true })
  box.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1)); x0 = null })
  document.addEventListener('keydown', key, true)
  document.body.appendChild(box)
  box.focus()
  show()
  return { show, close, update(blocks) { list = slides(blocks); show() }, get at() { return at }, get count() { return list.length } }
}

/** In a page: every <pre class="dna"> and <code class="language-dna"> (a ```dna fence) becomes its drawing; one with
 * data-present (on it or its <pre>) gets a ▶ button that presents it. Run once at load by the global script
 * (window.DNA_AUTORUN = false, or data-autorun="false" on the script, turns that off); again for what comes later. */
export function run({ querySelector = 'pre.dna, code.language-dna' } = {}) {
  for (const el of document.querySelectorAll(querySelector)) {
    const host = el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE' ? el.parentElement : el
    const text = el.textContent
    const div = document.createElement('div')
    div.className = 'dna-block'
    div.dataset.dnaText = text
    div.innerHTML = render(text).html
    if (el.hasAttribute('data-present') || host.hasAttribute('data-present')) {
      const b = document.createElement('button')
      b.className = 'dna-present-button'
      b.textContent = '▶ Present'
      b.addEventListener('click', () => present(text))
      div.prepend(b)
    }
    host.replaceWith(div)
  }
}

// any data into DNA (its Kind inferred), and two data compared — whatever engine a target read them from
export { diff, diffText, infer, names, stringify, toDna } from './infer.mjs'
