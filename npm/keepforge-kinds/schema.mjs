// The pieces of JSON Schema the Kinds are made of, and the rules they share.
export const ID = { type: 'string', pattern: '^[a-z0-9_-]+$' }
export const str = { type: 'string', minLength: 1 }
export const int = (minimum = 0, more) => ({ type: 'integer', minimum, ...more })
export const num = (more) => ({ type: 'number', ...more })
export const list = (items, more) => ({ type: 'array', items, ...more })
export const obj = (required, properties) => ({ type: 'object', additionalProperties: false, required, properties })
export const map = (values, more) => ({ type: 'object', additionalProperties: values, ...more })
export const ids = (items) => (Array.isArray(items) ? items.map((x) => x?.id).filter((x) => typeof x === 'string') : [])
const q = JSON.stringify

/** Every id of `items` (a list at `path`) once. */
export function unique(items, path, what) {
  const seen = new Set(), e = []
  ;(items || []).forEach((x, i) => {
    if (seen.has(x?.id)) e.push({ path: [...path, i, 'id'], msg: `${what} ${q(x.id)} is there twice` })
    seen.add(x?.id)
  })
  return e
}

/** Each of `names` (at `path`) is one of `known`. */
export function among(names, known, path, what, of) {
  const e = []
  ;(names || []).forEach((n, i) => { if (!known.includes(n)) e.push({ path: [...path, i], msg: `${q(n)} is not ${what}${of ? ` (${of}: ${known.slice(0, 12).join(', ')}${known.length > 12 ? '…' : ''})` : ''}` }) })
  return e
}
