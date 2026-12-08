// tripo.mjs: Tripo (image to 3D) through its HTTP API. The API balance is SEPARATE from the website plan and is bought by
// the owner; the key is the Keychain item `tripo-api-key`. Before and after every model the balance is read, so the spend
// is the measured difference, not a guess. Rendering 2D views of the model as pieces is a second step (render_views.py).
// The REST routes follow Tripo's public OpenAPI; they were NOT exercised against the real service by the authors.
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { KEYCHAIN, checkUrl, keychain, redact } from './safety.mjs'

export const TRIPO = { creditsPerModel: 15, usdPerCredit: 0.01 } // HD model, no texture (15 credits measured on a first use), ~US$ 0.01 a credit

export function tripo(overrides = {}) {
  const base = (process.env.TALE_STUDIO_TRIPO_BASE || 'https://api.tripo3d.ai/v2/openapi').replace(/\/+$/, '')
  const cfg = { ...TRIPO, ...overrides }
  let key
  const api = async (path, init = {}) => {
    key ??= keychain(KEYCHAIN.tripoKey)
    checkUrl(base)
    const res = await fetch(base + path, { ...init, headers: { Authorization: `Bearer ${key}`, ...init.headers }, signal: AbortSignal.timeout(120000) })
    const text = await res.text()
    let data = null
    try { data = JSON.parse(text) } catch {}
    if (!res.ok || (data && data.code && data.code !== 0)) throw new Error(`Tripo ${path} answered ${res.status}${data?.code ? ` code ${data.code}` : ''}: ${redact(data?.message ?? 'no message').slice(0, 200)}`)
    return data
  }
  const balance = async () => { const d = await api('/user/balance'); const b = d?.data?.balance; if (typeof b !== 'number') throw new Error('Tripo did not say the balance'); return b }
  return {
    name: 'tripo', external: true, cfg,
    credits: () => cfg.creditsPerModel,
    usd: () => cfg.creditsPerModel * cfg.usdPerCredit,
    balance,
    /** sheet PNG -> GLB at `out`; { before, after, spent } in credits. Refuses when the balance cannot pay for it. */
    async model(sheet, out) {
      const before = await balance()
      if (before < cfg.creditsPerModel) throw new Error(`the Tripo balance (${before} credits) does not cover a model (${cfg.creditsPerModel} credits)`)
      const form = new FormData(); form.set('file', new Blob([readFileSync(sheet)], { type: 'image/png' }), basename(sheet))
      const up = await api('/upload', { method: 'POST', body: form })
      const token = up?.data?.image_token
      if (!token) throw new Error('Tripo gave no image token')
      const task = await api('/task', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'image_to_model', file: { type: 'png', file_token: token }, texture: false, pbr: false }) })
      const id = task?.data?.task_id
      if (!id) throw new Error('Tripo gave no task id')
      for (let i = 0; i < 120; i++) {
        const t = (await api(`/task/${id}`))?.data
        if (t?.status === 'success') {
          const url = t.output?.model ?? t.output?.pbr_model
          if (!url) throw new Error('Tripo finished without a model file')
          const file = await fetch(checkUrl(url), { signal: AbortSignal.timeout(120000) })
          if (!file.ok) throw new Error(`the model download answered ${file.status}`)
          writeFileSync(out, Buffer.from(await file.arrayBuffer()))
          const after = await balance()
          return { before, after, spent: before - after }
        }
        if (['failed', 'cancelled', 'banned', 'expired'].includes(t?.status)) throw new Error(`the Tripo task ended as ${t.status}`)
        await new Promise((r) => setTimeout(r, Number(process.env.TALE_STUDIO_POLL_MS ?? 5000)))
      }
      throw new Error('the Tripo task did not finish in time')
    },
  }
}
