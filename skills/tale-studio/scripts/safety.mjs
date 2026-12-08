// safety.mjs: the two guards in front of every external service.
//  1. secrets: read ONLY from the macOS Keychain, held in memory, never printed (everything that may reach the screen or a
//     file goes through redact()).
//  2. privacy: a prompt is refused, before it leaves the machine, when it holds a term of the project's privacy.deny, a
//     proper name, an e-mail, a link or a long number.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// ---------- secrets ----------
export const KEYCHAIN = { azureEndpoint: 'azure-openai-image-endpoint', azureKey: 'azure-openai-image-key', tripoKey: 'tripo-api-key' }
const known = new Set()

export function keychain(service) {
  const r = spawnSync('security', ['find-generic-password', '-s', service, '-w'], { encoding: 'utf8' })
  const v = (r.stdout || '').trim()
  if (r.error || r.status !== 0 || !v) throw new Error(`missing macOS Keychain item '${service}' (this tool reads its secrets only from the Keychain)`)
  known.add(v)
  return v
}
/** Any text that may be shown or written, with every secret read so far (and its host part) hidden. */
export function redact(text) {
  let s = String(text)
  for (const v of known) if (v.length >= 4) s = s.split(v).join('***')
  return s
}
/** Secrets are only sent over https; plain http is for a local test server on this machine. */
export function checkUrl(url) {
  const u = new URL(url)
  if (u.protocol === 'https:') return url
  if (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) return url
  throw new Error('refusing to send a secret to a non-https address')
}

// ---------- privacy ----------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** privacy.deny: one term per line (# starts a comment). It must exist: the owner makes it on purpose (init writes it). */
export function loadDeny(dir) {
  const f = join(dir, 'privacy.deny')
  if (!existsSync(f)) throw new Error('privacy.deny is missing in the project: run init, or create it (one forbidden term per line, # for comments); nothing is sent without it')
  return readFileSync(f, 'utf8').split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean)
}
/** privacy.allow (optional): capitalised words that are fine mid-sentence (a style name, a place word). */
export function loadAllow(dir) {
  const f = join(dir, 'privacy.allow')
  return new Set(existsSync(f) ? readFileSync(f, 'utf8').split('\n').map((l) => l.replace(/#.*$/, '').trim().toLowerCase()).filter(Boolean) : [])
}

/** The reasons a prompt must not leave the machine ([] when it may). */
export function privacyProblems(prompt, deny, allow = new Set()) {
  const out = []
  for (const t of deny) if (new RegExp(`(?<![\\p{L}\\p{N}])${esc(t)}(?![\\p{L}\\p{N}])`, 'iu').test(prompt)) out.push(`term from privacy.deny: «${t}»`)
  // a capitalised word that does not open a sentence is a proper name
  for (const m of prompt.matchAll(/(?<prev>[^\s]*\s)?(?<w>\p{Lu}[\p{Ll}'’-]+)/gu)) {
    const before = prompt.slice(0, m.index + (m.groups.prev?.length ?? 0)).trimEnd()
    if (before === '' || /[.!?:;]$/.test(before) || /["“(]$/.test(before)) continue
    if (!allow.has(m.groups.w.toLowerCase())) out.push(`proper name «${m.groups.w}» (rewrite without it, or list it in privacy.allow if it is not a name)`)
  }
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(prompt)) out.push('an e-mail address')
  if (/https?:\/\/|www\./i.test(prompt)) out.push('a link')
  if (/\d{6,}/.test(prompt.replace(/(?<=\d)[\s-](?=\d)/g, ''))) out.push('a long number (phone, document)')
  return [...new Set(out)]
}
