// Fase 99 (the tech lead's board): what is with someone outside and for how long, what is locked by what it depends on
// and how much a post-it holds (the chain), the critical path, a checklist's progress and the premises to check again.
// Pure, for the board, the post-it and Hoje.
import type { BlackboardEntry, CheckItem, PremiseState } from '../copilot/blackboardNotes'

export const PREMISE_STATES: PremiseState[] = ['confirmado', 'ajustado', 'corrigido', 'atencao', 'validar', 'nao_verificado']

const DAY = 86_400_000
const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
const today = (now: number) => day(new Date(now).toISOString())

export const finished = (e: BlackboardEntry) => e.state === 'done' || e.refs?.request?.status === 'done'

export interface Held {
  who: string
  days: number
  due?: string
  // ok, warn (3+ days, or due in 2 days), late (5+ days without a due date, or past it).
  tone: 'ok' | 'warn' | 'late'
}

export function held(e: BlackboardEntry, now = Date.now()): Held | undefined {
  const h = e.refs?.holder
  if (!h || finished(e)) return undefined
  const t = today(now)
  const days = Math.max(0, Math.floor((t - day(h.since)) / DAY))
  const due = h.due ?? undefined
  const left = due ? Math.floor((day(due) - t) / DAY) : undefined
  const tone = left !== undefined ? (left < 0 ? 'late' : left <= 2 ? 'warn' : 'ok') : days >= 5 ? 'late' : days >= 3 ? 'warn' : 'ok'
  return { who: h.who, days, ...(due && { due }), tone }
}

// What a post-it depends on that is not done yet ("depende de" strings from it).
export function lockedBy(e: BlackboardEntry, items: BlackboardEntry[]): BlackboardEntry[] {
  if (finished(e)) return []
  const ids = new Set((e.refs?.links ?? []).filter((l) => l.kind === 'depends').map((l) => l.to))
  return items.filter((x) => ids.has(x.id) && !finished(x))
}

// How many open post-its wait on this one, along the chain.
export function holds(id: string, items: BlackboardEntry[]): number {
  const seen = new Set<string>()
  const walk = (target: string) => {
    for (const x of items) {
      if (seen.has(x.id) || finished(x)) continue
      if ((x.refs?.links ?? []).some((l) => l.kind === 'depends' && l.to === target)) {
        seen.add(x.id)
        walk(x.id)
      }
    }
  }
  walk(id)
  seen.delete(id)
  return seen.size
}

// The critical path: what is with someone outside, what is locked, and what holds something.
export function critical(items: BlackboardEntry[], now = Date.now()): Set<string> {
  return new Set(items.filter((e) => !finished(e) && (held(e, now) || lockedBy(e, items).length || holds(e.id, items))).map((e) => e.id))
}

export function progress(list: CheckItem[] | undefined): { done: number; total: number; missing: string[] } | undefined {
  if (!list?.length) return undefined
  return { done: list.filter((x) => x.done).length, total: list.length, missing: list.filter((x) => !x.done).map((x) => x.text) }
}

// A premise to check again: not confirmed, never checked, or checked over 30 days ago.
export function toCheck(e: BlackboardEntry, now = Date.now()): boolean {
  const p = e.refs?.premise
  if (!p || finished(e)) return false
  return p.state !== 'confirmado' || !p.checked || today(now) - day(p.checked) > 30 * DAY
}

// Fase 117: who a post-it waits on, read as Hoje reads who has it (its days, amber then red).
function waitedOn(e: BlackboardEntry, now: number): Held | undefined {
  const w = e.refs?.waiting
  if (!w || finished(e)) return undefined
  const days = Math.max(0, Math.floor((today(now) - day(w.since)) / DAY))
  return { who: w.who, days, tone: days >= 5 ? 'late' : days >= 3 ? 'warn' : 'ok' }
}

// Hoje's "Esperando outros" (who has it, or who it waits on): the late first, then the oldest.
export function othersWaiting(items: BlackboardEntry[], now = Date.now()): { entry: BlackboardEntry; held: Held }[] {
  const rank = { late: 0, warn: 1, ok: 2 }
  return items
    .flatMap((entry) => {
      const h = held(entry, now) ?? waitedOn(entry, now)
      return h ? [{ entry, held: h }] : []
    })
    .sort((a, b) => rank[a.held.tone] - rank[b.held.tone] || b.held.days - a.held.days)
}
