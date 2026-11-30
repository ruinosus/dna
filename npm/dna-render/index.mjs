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

export const version = '0.1.0'
const kinds = {}
const HEADER = ['apiVersion', 'kind', 'metadata', 'spec']
const NAME = /^[a-z0-9-]+$/

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function register(kind, def) {
  if (!def?.apiVersion || !def?.schema) throw new Error(`register(${kind}): apiVersion and schema are required`)
  kinds[kind] = def
}

/** A pack: { apiVersion, kinds: { Kind: { schema, rules?, draw?, mermaid? } } }. */
export function use(pack) {
  for (const [kind, def] of Object.entries(pack.kinds)) register(kind, { apiVersion: pack.apiVersion, ...def })
}

export const known = () => Object.keys(kinds)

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
  const typeOk = !t || (t === 'object' ? v !== null && typeof v === 'object' && !Array.isArray(v)
    : t === 'array' ? Array.isArray(v) : t === 'integer' ? Number.isInteger(v) : t === 'number' ? typeof v === 'number'
      : t === 'boolean' ? typeof v === 'boolean' : t === 'string' ? typeof v === 'string' : true)
  if (!typeOk) { out.push({ path, msg: `${at}: must be ${t === 'object' ? 'a map' : t === 'array' ? 'a list' : `a ${t}`}, not ${show(v)}` }); return }
  if (s.enum && !s.enum.includes(v)) out.push({ path, msg: `${at}: ${show(v)} is not one of ${s.enum.join(', ')}` })
  if (typeof v === 'string') {
    if (s.minLength && v.length < s.minLength) out.push({ path, msg: `${at}: empty` })
    if (s.pattern && !new RegExp(s.pattern).test(v)) out.push({ path, msg: `${at}: ${show(v)} is not in the form ${s.pattern}` })
  }
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) out.push({ path, msg: `${at}: at least ${s.minimum}` })
    if (s.maximum !== undefined && v > s.maximum) out.push({ path, msg: `${at}: at most ${s.maximum}` })
    if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) out.push({ path, msg: `${at}: above ${s.exclusiveMinimum}` })
  }
  if (Array.isArray(v)) {
    if (s.minItems && v.length < s.minItems) out.push({ path, msg: `${at}: at least ${s.minItems} item${s.minItems > 1 ? 's' : ''}` })
    if (s.uniqueItems && new Set(v.map(show)).size !== v.length) out.push({ path, msg: `${at}: an item is repeated` })
    if (s.items) v.forEach((x, i) => validate(s.items, x, [...path, i], out))
  }
  if (t === 'object') {
    for (const r of s.required || []) if (!(r in v)) out.push({ path, msg: `${at}: \`${r}\` is missing` })
    for (const [k, x] of Object.entries(v)) {
      if (s.properties?.[k]) validate(s.properties[k], x, [...path, k], out)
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
export function check(text, { file } = {}) {
  const lc = new LineCounter()
  const yamlDoc = parseDocument(text, { lineCounter: lc, prettyErrors: false })
  if (yamlDoc.errors.length) {
    return { errors: yamlDoc.errors.map((e) => ({ line: lc.linePos(e.pos[0]).line, msg: `YAML: ${e.message.split('\n')[0]}` })) }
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
  if (!def) errors.push({ line: at(['kind']), msg: `kind ${show(doc.kind)}: unknown (the Kinds: ${known().join(', ') || 'none — no pack in use'})` })
  else if (doc.apiVersion !== def.apiVersion) errors.push({ line: at(['apiVersion']), msg: `apiVersion ${show(doc.apiVersion)}: ${doc.kind} is ${def.apiVersion}` })
  const name = doc.metadata?.name
  if (typeof name !== 'string' || !NAME.test(name)) errors.push({ line: at(['metadata', 'name']), msg: 'metadata.name: lowercase letters, digits and hyphens' })
  if (file !== undefined) {
    const base = String(file).split(/[\\/]/).pop()
    const m = /^([a-z0-9-]+)\.([a-z0-9-]+)\.dna\.yaml$/.exec(base)
    const want = def && typeof name === 'string' && NAME.test(name) ? `${name}.${doc.kind.toLowerCase()}.dna.yaml` : '<metadata.name>.<kind>.dna.yaml'
    if (!m) errors.push({ line: 1, msg: `file name ${base}: it is ${want}${/\.dna$/.test(base) ? ' (the bare .dna is another format)' : ''}` })
    else if (def && base !== want) errors.push({ line: 1, msg: `file name ${base}: it is ${want} (metadata.name, then the kind in lowercase)` })
  }
  if (def) {
    const out = []
    validate(def.schema, doc.spec, ['spec'], out)
    // the rules between fields run on a broken spec too (every error at once); one that trips on a shape the
    // schema already refused adds nothing
    if (def.rules) try { out.push(...def.rules(doc.spec)) } catch {}
    for (const e of out) errors.push({ line: at(e.path), msg: e.msg })
  }
  errors.sort((a, b) => a.line - b.line)
  return { doc, kind: doc.kind, errors }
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
.dna-chip{border:1px dashed var(--dna-line);border-radius:99px;padding:2px 10px;font-size:13px}.dna-card{border:1.5px solid var(--dna-line);background:var(--dna-fill);border-radius:12px;padding:14px;min-width:240px;flex:1}
.dna-steps{list-style:none;margin:10px 0;padding:0;display:flex;flex-direction:column;gap:6px}.dna-steps li{display:flex;gap:10px;align-items:center}.dna-steps li>b{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--dna-acc);color:#fff;font-size:13px}
.dna-reward{border-top:1px solid var(--dna-line);padding-top:8px;font-weight:700}
.dna-err{border-left:3px solid var(--dna-bad);padding:8px 12px;background:color-mix(in srgb,var(--dna-bad) 8%,transparent);border-radius:0 8px 8px 0}.dna-err ul{margin:6px 0 0;padding-left:18px}.dna-err code{color:var(--dna-bad);font-weight:700}`

/** In a page: every <pre class="dna"> and <code class="language-dna"> (a ```dna fence) becomes its drawing. */
export function run({ querySelector = 'pre.dna, code.language-dna' } = {}) {
  for (const el of document.querySelectorAll(querySelector)) {
    const host = el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE' ? el.parentElement : el
    const div = document.createElement('div')
    div.className = 'dna-block'
    div.innerHTML = render(el.textContent).html
    host.replaceWith(div)
  }
}
