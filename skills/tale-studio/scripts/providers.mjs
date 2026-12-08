// providers.mjs: where the pictures come from. One shape for all: { name, external, edits, usd(req), image(req) }.
//   fake   draws tiny pictures, spends nothing, sends nothing (tests, demo).
//   local  draws pictures by code (sky, hills, a figure), spends nothing, sends nothing (a free draft of the book).
//   azure  an Azure OpenAI image deployment (generation; edit with a reference image when the deployment accepts it).
// Tripo (image to 3D) is not an image provider: see tripo.mjs.
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { createHash } from 'node:crypto'
import { encodePng } from './png.mjs'
import { KEYCHAIN, checkUrl, keychain, redact } from './safety.mjs'

// US$ per image: ESTIMATES (medium is the ~0.01 the owner's Azure shows; low and high are not measured). The project can
// override them in studio.json `prices`; the first real run should measure and correct them.
export const PRICES = { azure: { low: 0.004, medium: 0.01, high: 0.05 }, fake: { low: 0, medium: 0, high: 0 }, local: { low: 0, medium: 0, high: 0 } }
export const SIZES = { sheet: '1024x1024', background: '1536x1024', piece: '1024x1024' }

// ---------- drawing by code (fake and local) ----------
function draw({ kind, prompt, transparent, scale }) {
  const seed = createHash('sha256').update(prompt).digest()
  const [w, h] = kind === 'background' ? [96 * scale, 64 * scale] : [64 * scale, 64 * scale]
  const px = Buffer.alloc(w * h * 4)
  const col = (i) => [seed[i], seed[i + 1], seed[i + 2]]
  const sky = col(0).map((c) => 120 + (c >> 1)), ground = col(3).map((c) => 40 + (c >> 1)), body = col(6), skin = col(9).map((c) => 150 + (c >> 2))
  const put = (x, y, c, a = 255) => { const i = (y * w + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = a }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (kind === 'background') {
      const hill = h * 0.62 + Math.sin(x / (w / 7) + seed[12]) * h * 0.08, t = y / h
      put(x, y, y > hill ? ground : sky.map((c) => c - Math.round(t * 50)))
      if ((x - w * 0.75) ** 2 + (y - h * 0.22) ** 2 < (h * 0.1) ** 2) put(x, y, [250, 230, 150])
    } else {
      const head = (x - w / 2) ** 2 + (y - h * 0.28) ** 2 < (w * 0.16) ** 2
      const torso = Math.abs(x - w / 2) < w * 0.2 && y > h * 0.42 && y < h * 0.9
      if (head) put(x, y, skin); else if (torso) put(x, y, body); else put(x, y, [0, 0, 0], transparent === false ? 255 : 0)
    }
  }
  return encodePng(w, h, px)
}
const drawing = (name, scale, usd) => ({
  name, external: false, edits: true, usd: () => usd,
  async image(req) { return { png: draw({ kind: req.kind, prompt: req.prompt, transparent: req.transparent, scale }), model: name, edit: !!req.refs?.length } },
})

// ---------- Azure OpenAI ----------
const MODELS = ['gpt-image-2.5-flare', 'gpt-image-2']

function azure(prices) {
  let endpoint, key
  const secrets = () => { if (!endpoint) { endpoint = keychain(KEYCHAIN.azureEndpoint).replace(/\/+$/, ''); key = keychain(KEYCHAIN.azureKey); checkUrl(endpoint) } }
  async function call(path, body, headers) {
    const res = await fetch(endpoint + path, { method: 'POST', headers: { 'api-key': key, ...headers }, body, signal: AbortSignal.timeout(240000) })
    const text = await res.text()
    let data = null
    try { data = JSON.parse(text) } catch {}
    if (!res.ok) { const e = new Error(`Azure ${path} answered ${res.status}: ${redact(data?.error?.message ?? 'no message').slice(0, 300)}`); e.status = res.status; throw e }
    const b64 = data?.data?.[0]?.b64_json
    if (!b64) throw new Error(`Azure ${path} answered no picture`)
    return Buffer.from(b64, 'base64')
  }
  return {
    name: 'azure', external: true, edits: null, // null: not known until one edit is tried
    usd: (req) => prices.azure[req.quality] ?? prices.azure.medium,
    async image(req) {
      secrets()
      let prompt = req.prompt
      const fields = { prompt, size: req.size, quality: req.quality, n: 1, output_format: 'png' }
      if (req.transparent) { fields.background = 'transparent'; fields.prompt += ' The subject is isolated on a fully transparent background: no backdrop, no frame.' }
      let lastError
      for (const model of req.model ? [req.model] : MODELS) {
        try {
          if (req.refs?.length) { // edit: the reference pictures go as image[] (multipart), numbered in the prompt
            const form = new FormData()
            for (const [k, v] of Object.entries({ ...fields, model })) form.set(k, String(v))
            for (const r of req.refs) form.append('image[]', new Blob([readFileSync(r.path)], { type: 'image/png' }), basename(r.path))
            return { png: await call('/images/edits', form, {}), model, edit: true }
          }
          return { png: await call('/images/generations', JSON.stringify({ ...fields, model }), { 'Content-Type': 'application/json' }), model, edit: false }
        } catch (e) { lastError = e; if (![400, 404].includes(e.status) || req.refs?.length) throw e } // a missing deployment: the next one
      }
      throw lastError
    },
  }
}

/** The provider by name; `prices` is studio.json's `prices` over the defaults. */
export function provider(name, overrides = {}) {
  const prices = { azure: { ...PRICES.azure, ...overrides.azure }, fake: PRICES.fake, local: PRICES.local }
  if (name === 'fake') return drawing('fake', 1, 0)
  if (name === 'local' || name === 'none') return drawing('local', 6, 0)
  if (name === 'azure') return azure(prices)
  throw new Error(`no image provider named «${name}» (azure, fake, local; none is local; tripo makes 3D models, see --stage models)`)
}
