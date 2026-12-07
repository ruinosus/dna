// dna-tale.mjs: the shared reader + checker of the Tale Kind (used by the page, the video and the Atlas converter).
// Minimal YAML subset (block maps/lists + flow {} []), no dependencies, so the skill needs nothing installed.
// The full checker (every error with its line, a JSON Schema) is the core's: npx @ruinosus/dna dna-notation <file> --check.
// A Tale is not a user story: it is a narrated tale told in scenes.
import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

function scalar(s) {
  s = s.trim()
  if (s === '') return null
  if (s[0] === '"') return JSON.parse(s)
  if (s[0] === "'") return s.slice(1, -1).replace(/''/g, "'")
  if (s === 'true') return true
  if (s === 'false') return false
  if (s === 'null' || s === '~') return null
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s)
  return s
}
function flow(src) { // parses {k: v, ...} and [a, b] with nesting and quotes
  let i = 0
  const ws = () => { while (/\s/.test(src[i])) i++ }
  const val = () => {
    ws()
    if (src[i] === '{') { i++; const o = {}; ws()
      while (src[i] !== '}') { ws(); let k = ''; while (src[i] !== ':') k += src[i++]; i++; o[k.trim()] = val(); ws(); if (src[i] === ',') i++; ws() }
      i++; return o }
    if (src[i] === '[') { i++; const a = []; ws()
      while (src[i] !== ']') { a.push(val()); ws(); if (src[i] === ',') i++; ws() }
      i++; return a }
    if (src[i] === '"') { let j = i + 1; while (src[j] !== '"' || src[j - 1] === '\\') j++; const t = src.slice(i, j + 1); i = j + 1; return JSON.parse(t) }
    let t = ''; while (i < src.length && !',}]'.includes(src[i])) t += src[i++]
    return scalar(t)
  }
  return val()
}
const value = (t) => (t[0] === '{' || t[0] === '[') ? flow(t) : scalar(t)
export function parseYaml(text) {
  const lines = text.split('\n').map((l) => l.replace(/\s+#.*$/, '')).filter((l) => l.trim() && !l.trim().startsWith('#'))
    .map((l) => ({ ind: l.match(/^ */)[0].length, t: l.trim() }))
  let p = 0
  function block(ind) {
    if (lines[p].t.startsWith('- ')) {
      const arr = []
      while (p < lines.length && lines[p].ind === ind && lines[p].t.startsWith('- ')) {
        const rest = lines[p].t.slice(2)
        if (/^[\w-]+:(\s|$)/.test(rest) && rest[0] !== '{') { lines[p] = { ind: ind + 2, t: rest }; arr.push(block(ind + 2)) }
        else { arr.push(value(rest)); p++ }
      }
      return arr
    }
    const o = {}
    while (p < lines.length && lines[p].ind === ind) {
      const m = lines[p].t.match(/^([\w-]+):\s*(.*)$/)
      if (!m) throw new Error('YAML line not understood: ' + lines[p].t)
      p++
      if (m[2] !== '') o[m[1]] = value(m[2])
      else if (p < lines.length && lines[p].ind > ind) o[m[1]] = block(lines[p].ind)
      else if (p < lines.length && lines[p].ind === ind && lines[p].t.startsWith('- ')) o[m[1]] = block(ind)
      else o[m[1]] = null
    }
    return o
  }
  return block(lines[0].ind)
}

// Caption timing, in seconds: the ONE place the page, the video and the video test read it from.
export const CAPTION = { in: 0.5, out: 0.8, minShow: 0.5 }
// When a line fades out: before the next line (or the scene's end), but never before it was visible for minShow.
export const captionOutAt = (at, end) => Math.max(at + CAPTION.minShow, end - CAPTION.out)

// ---------- check (the Tale Kind) ----------
const ANIM = ['none', 'bob', 'sway', 'rise', 'pulse']
const ENTER = ['none', 'left', 'right', 'bottom', 'top', 'fade']
const TRANS = ['turn', 'fade', 'slide']
export function check(doc) {
  const err = []
  const need = (c, m) => { if (!c) err.push(m) }
  need(doc.apiVersion === 'github.com/ruinosus/dna/v1', 'apiVersion must be github.com/ruinosus/dna/v1')
  need(doc.kind === 'Tale', 'kind must be Tale')
  need(doc.metadata?.name, 'metadata.name is required')
  const s = doc.spec || {}
  need(s.title, 'spec.title is required'); need(s.pitch, 'spec.pitch is required')
  const cast = s.cast || [], ids = new Set()
  for (const c of cast) { need(c.id && c.name && c.image, 'cast needs id, name, image'); need(!ids.has(c.id), 'cast id twice: ' + c.id); ids.add(c.id) }
  need(Array.isArray(s.scenes) && s.scenes.length >= 2, 'spec.scenes needs at least 2 scenes')
  const sc = new Set()
  for (const x of s.scenes || []) {
    need(x.id && x.title && x.background && x.alt, `scene ${x.id}: id, title, background, alt are required`)
    need(!sc.has(x.id), 'scene id twice: ' + x.id); sc.add(x.id)
    need(typeof x.duration === 'number' && x.duration > 0, `scene ${x.id}: duration must be > 0`)
    need(!x.transition || TRANS.includes(x.transition), `scene ${x.id}: transition one of ${TRANS}`)
    for (const l of x.lines || []) {
      need(l.text && l.by, `scene ${x.id}: a line needs text and by`)
      need(l.by === 'narrator' || ids.has(l.by), `scene ${x.id}: line by "${l.by}" is not in cast`)
      need(l.at === undefined || (l.at >= 0 && l.at < x.duration), `scene ${x.id}: line at must be inside the duration`)
    }
    for (const c of x.characters || []) {
      need(ids.has(c.cast), `scene ${x.id}: character "${c.cast}" is not in cast`)
      need(!c.animate || ANIM.includes(c.animate), `scene ${x.id}: animate one of ${ANIM}`)
      need(!c.enter || ENTER.includes(c.enter), `scene ${x.id}: enter one of ${ENTER}`)
    }
    for (const l of x.layers || []) need(l.image && l.at, `scene ${x.id}: a layer needs image and at`)
  }
  return err
}


// Reads a Tale file: returns { doc, base } or exits with the errors.
export function loadTale(file) {
  const path = resolve(file), base = dirname(path)
  const doc = parseYaml(readFileSync(path, 'utf8'))
  const err = check(doc)
  const s = doc.spec || {}
  const files = [...(s.cast || []).map((c) => c.image), ...(s.scenes || []).flatMap((x) => [x.background, x.music, ...(x.layers || []).map((l) => l.image), ...(x.lines || []).map((l) => l.voice)])]
  for (const f of files) if (f && !existsSync(resolve(base, f))) err.push('file not found: ' + f)
  if (err.length) { err.forEach((e) => console.error('ERROR ' + e)); process.exit(1) }
  return { doc, base }
}
