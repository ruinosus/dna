// 21/10 (spec "o copiloto propõe, você aceita", pranchas PR1–PR3): editing a Way that exists, the copilot proposes and
// the person accepts. Pure: the copilot's changes by item of the way/v1 format applied on a copy (any field of the
// format, not one operation per field), the copy checked by the format's rules, the difference from the Way of now in
// rows of one field each (what the card shows — computed here, never the copilot's own words), and only the rows the
// person picked applied.
import { z } from 'zod'
import type { FlowLink } from '../murals/api'
import { agreementWho, NEXT, type WayDef, type WayGate, type WayKpi, type WayLane, type WayRole, type WayStage } from '../murals/way'
import { removeGate, removeRole, removeStage, slugId, usedIds } from './edit'
import type { WayChange } from './toolSchemas'

export const ITEMS = ['way', 'lane', 'role', 'phase', 'stage', 'gate', 'kpi', 'link'] as const
export type Item = (typeof ITEMS)[number]

// The fields of each item as zod schemas, built on first use: only applying the copilot's changes needs them (and a
// bundle that never applies them leaves zod out).
let built: ReturnType<typeof schemas> | undefined
const fieldSchemas = () => (built ??= schemas())
function schemas() {
  const ID = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'ids are lowercase [a-z0-9-], up to 40 characters')
  const ref = z.string().min(1).max(60)
  const refs = (n: number) => z.array(ref).max(n)
  const texts = (max: number, n: number) => z.array(z.string().max(max)).max(n)
  // The fields of each item, as the API keeps them (the API's definition of a way); a field not here is refused.
  const FIELDS = {
    lane: z.object({ name: z.string().min(1).max(80), sub: z.string().max(140), inside: z.boolean() }),
    role: z.object({ acronym: z.string().min(1).max(20), name: z.string().max(140), lane: ref }),
    phase: z.object({ name: z.string().min(1).max(80) }),
    stage: z.object({
      name: z.string().min(1).max(80),
      phase: ref,
      lane: ref,
      roles: refs(20),
      description: z.string().max(2000),
      scope: z.enum(['initiative', 'subitem']),
      inputs: texts(140, 12),
      outputs: z
        .array(z.object({ id: ID.optional(), name: z.string().min(1).max(120), description: z.string().max(140).optional(), by: ref.nullable().optional(), kpi: z.boolean().optional() }).strict())
        .max(12),
      fields: z
        .array(z.object({ id: ID.optional(), name: z.string().min(1).max(80), kind: z.enum(['text', 'choice']).optional(), options: texts(80, 12).optional() }).strict())
        .max(12),
      copilot: z.object({ instructions: z.string().max(2000).optional(), actions: texts(80, 8).optional() }).strict(),
      question: z.string().max(140),
      activities: z.array(z.object({ id: ID.optional(), name: z.string().min(1).max(120), required: z.boolean().optional() }).strict()).max(20),
      metrics: texts(140, 8),
      work_type: ref.nullable(),
      optional: z.boolean(),
      col: z.number().int().min(0).max(40).nullable(),
      where: z.string().max(40),
      wip: z.number().int().min(1).max(50).nullable(),
    }),
    gate: z.object({
      after: ref,
      name: z.string().min(1).max(80),
      approver: ref.nullable(),
      // Spec 2026-11-02 (aprovações no gate): every approval the gate needs, each perhaps only when something holds.
      approvals: z.array(z.object({ by: ref, when: z.string().min(1).max(80).optional() }).strict()).min(1).max(6),
      results: z.array(z.object({ id: ID.optional(), label: z.string().min(1).max(40), ok: z.boolean().optional() }).strict()).min(1).max(6),
      criteria: z
        .array(
          z.discriminatedUnion('kind', [
            z.object({ kind: z.literal('outputs'), outputs: refs(12) }),
            z.object({ kind: z.literal('subitems'), min: z.number().int().min(1), result: ref }),
            z.object({ kind: z.literal('activities'), stage: ref }),
            z.object({ kind: z.literal('kpis'), kpis: refs(8) }),
          ]),
        )
        .max(6),
      on_fail: ref.nullable(),
      description: z.string().max(2000),
      roles: refs(20),
      metrics: texts(140, 8),
    }),
    kpi: z.object({ name: z.string().min(1).max(60), unit: z.enum(['per_year', 'percent', 'hours', 'days']), stage: ref, source: z.enum(['opportunity', 'person', 'measured']), since: ref.nullable() }),
    link: z.object({ source: ref, target: ref, kind: z.enum(['next', 'back']), label: z.string().max(60) }),
    way: z.object({
      subitem: z.object({ name: z.string().min(1).max(40), plural: z.string().min(1).max(40), results: z.array(z.object({ id: ID, label: z.string().min(1).max(40), ok: z.boolean().optional() })).max(8) }).nullable(),
      next: z.object({ way: z.string().min(1).max(80), per: ref }).nullable(),
      discard: z.boolean(),
    }),
  } as const
  return { ID, FIELDS }
}
// What a new one must have (the rest takes its empty value).
const REQUIRED: Record<Exclude<Item, 'way'>, string[]> = {
  lane: ['name'],
  role: ['acronym', 'lane'],
  phase: ['name'],
  stage: ['name', 'phase', 'lane'],
  gate: ['after', 'name'],
  kpi: ['name', 'unit', 'stage', 'source'],
  link: ['source', 'target', 'kind'],
}
// The fields shown, in this order (the rest of an item is never a row).
export const SHOWN: Record<Item, string[]> = {
  way: ['order', 'subitem', 'next', 'discard'],
  lane: ['name', 'sub', 'inside'],
  role: ['acronym', 'name', 'lane'],
  phase: ['name'],
  stage: ['name', 'lane', 'phase', 'roles', 'description', 'where', 'inputs', 'outside', 'outputs', 'activities', 'fields', 'question', 'copilot', 'metrics', 'scope', 'work_type', 'optional', 'wip'],
  gate: ['name', 'after', 'approver', 'approvals', 'on_fail', 'criteria', 'results', 'description', 'roles', 'metrics', 'outputs'],
  kpi: ['name', 'unit', 'stage', 'source', 'since'],
  link: [],
}

type List = 'lanes' | 'roles' | 'phases' | 'stages' | 'gates' | 'kpis'
const LIST: Record<Exclude<Item, 'way' | 'link'>, List> = { lane: 'lanes', role: 'roles', phase: 'phases', stage: 'stages', gate: 'gates', kpi: 'kpis' }
type Entity = { id: string } & Record<string, unknown>
const listOf = (w: WayDef, item: Exclude<Item, 'way' | 'link'>) => ((w[LIST[item]] ?? []) as unknown as Entity[])
const put = (w: WayDef, item: Exclude<Item, 'way' | 'link'>, xs: Entity[]): WayDef => ({ ...w, [LIST[item]]: xs })

export const linkKey = (l: Pick<FlowLink, 'source' | 'target' | 'kind'>) => `${l.source}>${l.target}>${l.kind}`
// The arrows as a set: the process that comes next is drawn by the map, and an arrow twice is once.
const ownLinks = (w: WayDef) => {
  const seen = new Map<string, FlowLink>()
  for (const l of w.links ?? []) if (l.source !== NEXT && l.target !== NEXT && !seen.has(linkKey(l))) seen.set(linkKey(l), l)
  return seen
}

// Nothing, an empty text, an empty list and an object of nothing are the same "empty".
export function norm(v: unknown): unknown {
  if (v == null || v === '') return undefined
  if (Array.isArray(v)) {
    const xs = v.map(norm).filter((x) => x !== undefined)
    return xs.length ? xs : undefined
  }
  if (typeof v === 'object') {
    const kept = Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => [k, norm(x)] as const)
      .filter(([, x]) => x !== undefined)
    return kept.length ? Object.fromEntries(kept.sort(([a], [b]) => a.localeCompare(b))) : undefined
  }
  return v
}
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b))

// The stages in the order of the flow (column, then as listed).
const order = (w: WayDef) =>
  w.stages
    .map((s, i) => ({ s, k: s.col ?? i, i }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.s.id)

// The Way as the copilot reads it (the English names and the "suggested" marks are the screen's).
export function wayForModel(w: WayDef): Omit<WayDef, 'en' | 'suggested'> {
  const { en: _en, suggested: _suggested, ...rest } = w // eslint-disable-line @typescript-eslint/no-unused-vars -- left out on purpose
  return rest
}

// ---- the problems of a Way, by the format's rules ----

export type Problem =
  | { key: 'duplicate'; item: Item; id: string }
  | { key: 'missing'; item: Item; id: string; field: string; to: string }
  | { key: 'twoGates'; stage: string }
  | { key: 'approvals'; gate: string; why: 'both' | 'many' | 'repeated' | 'when' }
  | { key: 'limit'; item: Item; max: number }
  | { key: 'empty'; item: Item }
  // rituals and agreements: a repeated id, or a name that is not there (a role, a stage, a gate)
  | { key: 'listDuplicate'; list: 'rituals' | 'agreements'; id: string }
  | { key: 'listMissing'; list: 'rituals' | 'agreements'; id: string; field: string; to: string }
const LIMIT: Record<Exclude<Item, 'way' | 'link'>, number> = { lane: 6, role: 30, phase: 6, stage: 30, gate: 12, kpi: 8 }

export function checkWay(w: WayDef): Problem[] {
  const out: Problem[] = []
  for (const item of ['lane', 'role', 'phase', 'stage', 'gate', 'kpi'] as const) {
    const xs = listOf(w, item)
    if (xs.length > LIMIT[item]) out.push({ key: 'limit', item, max: LIMIT[item] })
    const seen = new Set<string>()
    for (const x of xs) {
      if (seen.has(x.id)) out.push({ key: 'duplicate', item, id: x.id })
      seen.add(x.id)
    }
  }
  for (const item of ['lane', 'phase', 'stage'] as const) if (!listOf(w, item).length) out.push({ key: 'empty', item })
  if ((w.links ?? []).length > 40) out.push({ key: 'limit', item: 'link', max: 40 })
  const has = (item: Exclude<Item, 'way' | 'link'>, id: string) => listOf(w, item).some((x) => x.id === id)
  const outputs = new Set(w.stages.flatMap((s) => (s.outputs ?? []).map((o) => o.id)))
  const need = (ok: boolean, item: Item, id: string, field: string, to: string) => {
    if (!ok) out.push({ key: 'missing', item, id, field, to })
  }
  for (const r of w.roles ?? []) need(has('lane', r.lane), 'role', r.id, 'lane', r.lane)
  for (const s of w.stages) {
    need(has('lane', s.lane), 'stage', s.id, 'lane', s.lane)
    need(has('phase', s.phase), 'stage', s.id, 'phase', s.phase)
    for (const r of s.roles ?? []) need(has('role', r), 'stage', s.id, 'roles', r)
    for (const o of s.outputs ?? []) if (o.by) need(has('role', o.by), 'stage', s.id, 'outputs', o.by)
  }
  const after = new Set<string>()
  for (const g of w.gates ?? []) {
    need(has('stage', g.after), 'gate', g.id, 'after', g.after)
    if (after.has(g.after)) out.push({ key: 'twoGates', stage: g.after })
    after.add(g.after)
    if (g.approver) need(has('role', g.approver), 'gate', g.id, 'approver', g.approver)
    if (g.approvals?.length) {
      if (g.approver) out.push({ key: 'approvals', gate: g.id, why: 'both' })
      if (g.approvals.length > 6) out.push({ key: 'approvals', gate: g.id, why: 'many' })
      if (new Set(g.approvals.map((a) => a.by)).size < g.approvals.length) out.push({ key: 'approvals', gate: g.id, why: 'repeated' })
      if (g.approvals.some((a) => (a.when ?? '').length > 80)) out.push({ key: 'approvals', gate: g.id, why: 'when' })
      for (const a of new Set(g.approvals.map((x) => x.by))) need(has('role', a), 'gate', g.id, 'approvals', a)
    }
    if (g.on_fail) need(has('stage', g.on_fail), 'gate', g.id, 'on_fail', g.on_fail)
    for (const r of g.roles ?? []) need(has('role', r), 'gate', g.id, 'roles', r)
    for (const c of g.criteria ?? []) {
      if (c.kind === 'outputs') for (const o of c.outputs) need(outputs.has(o), 'gate', g.id, 'criteria', o)
      if (c.kind === 'kpis') for (const k of c.kpis) need(has('kpi', k), 'gate', g.id, 'criteria', k)
      if (c.kind === 'activities') need(has('stage', c.stage), 'gate', g.id, 'criteria', c.stage)
    }
  }
  for (const k of w.kpis ?? []) {
    need(has('stage', k.stage), 'kpi', k.id, 'stage', k.stage)
    need(['per_year', 'percent', 'hours', 'days'].includes(k.unit), 'kpi', k.id, 'unit', k.unit)
    if (k.since) need(has('stage', k.since), 'kpi', k.id, 'since', k.since)
  }
  // rituals and agreements: their own ids, and what they name must be there
  for (const list of ['rituals', 'agreements'] as const) {
    const seen = new Set<string>()
    for (const x of w[list] ?? []) {
      if (seen.has(x.id)) out.push({ key: 'listDuplicate', list, id: x.id })
      seen.add(x.id)
    }
  }
  const missing = (ok: boolean, list: 'rituals' | 'agreements', id: string, field: string, to: string) => {
    if (!ok) out.push({ key: 'listMissing', list, id, field, to })
  }
  for (const r of w.rituals ?? []) {
    for (const x of r.who ?? []) missing(has('role', x) || x === 'all', 'rituals', r.id, 'who', x)
    if (r.stage) missing(has('stage', r.stage), 'rituals', r.id, 'stage', r.stage)
    if (r.gate) missing(has('gate', r.gate), 'rituals', r.id, 'gate', r.gate)
  }
  for (const a of w.agreements ?? []) for (const x of agreementWho(a)) missing(has('role', x) || x === 'all', 'agreements', a.id, 'who', x)
  for (const l of ownLinks(w).values()) {
    need(has('stage', l.source), 'link', linkKey(l), 'source', l.source)
    need(has('stage', l.target), 'link', linkKey(l), 'target', l.target)
  }
  return out
}

const APPROVALS_WHY = {
  both: 'use approver or approvals, not both (put the approver in approvals)',
  many: 'at most 6',
  repeated: 'a role approves once',
  when: 'a condition is at most 80 characters',
}
// For the copilot, in English.
export const problemText = (p: Problem) =>
  p.key === 'duplicate'
    ? `${p.item} ${p.id} is repeated`
    : p.key === 'missing'
      ? `${p.item} ${p.id} · ${p.field}: "${p.to}" does not exist`
      : p.key === 'twoGates'
        ? `two gates after stage ${p.stage} (one per stage). Another approval on the same gate? use approvals:, with when: for the condition`
        : p.key === 'approvals'
          ? `gate ${p.gate} · approvals: ${APPROVALS_WHY[p.why]}`
          : p.key === 'limit'
          ? `more than ${p.max} ${p.item}s`
          : p.key === 'listDuplicate'
            ? `${p.list} ${p.id} is repeated`
            : p.key === 'listMissing'
              ? `${p.list} ${p.id} · ${p.field}: "${p.to}" does not exist`
              : `no ${p.item} left`

// ---- the copilot's changes, applied on a copy ----

// A role named by its acronym where an id goes (the copilot often does) is that role.
function roleIds(w: WayDef, v: unknown): unknown {
  const of = (x: unknown) => (typeof x === 'string' ? ((w.roles ?? []).find((r) => r.id === x) ?? (w.roles ?? []).find((r) => r.acronym.toLowerCase() === x.toLowerCase()))?.id ?? x : x)
  return Array.isArray(v) ? v.map(of) : of(v)
}
// Sub-items without an id get one, unique across the Way (outputs and activities) or in their list.
function withIds(w: WayDef, item: Item, fields: Record<string, unknown>): Record<string, unknown> {
  const used = usedIds(w)
  const give = <T extends { id?: string; name?: string; label?: string }>(xs: T[] | undefined, across: string[]) =>
    xs?.map((x) => {
      if (x.id) return x
      const id = slugId(x.name ?? x.label ?? 'item', across)
      across.push(id)
      return { ...x, id }
    })
  const out = { ...fields }
  if (item === 'stage') {
    if (out.outputs) out.outputs = give(out.outputs as { id?: string; name: string }[], used)
    if (out.activities) out.activities = give(out.activities as { id?: string; name: string }[], used)
    if (out.fields) out.fields = give(out.fields as { id?: string; name: string }[], [])
    for (const k of ['roles'] as const) if (out[k]) out[k] = roleIds(w, out[k])
    if (Array.isArray(out.outputs)) out.outputs = (out.outputs as { by?: string | null }[]).map((o) => (o.by ? { ...o, by: roleIds(w, o.by) as string } : o))
  }
  if (item === 'gate') {
    if (out.results) out.results = give(out.results as { id?: string; label: string }[], [])
    if (out.approver) out.approver = roleIds(w, out.approver)
    if (Array.isArray(out.approvals)) out.approvals = (out.approvals as { by: string; when?: string }[]).map((a) => ({ ...a, by: roleIds(w, a.by) as string }))
    if (out.roles) out.roles = roleIds(w, out.roles)
  }
  return out
}
const EMPTY: Partial<Record<Item, Record<string, unknown>>> = {
  lane: { sub: '', inside: true },
  role: { name: '' },
  stage: { roles: [], inputs: [], outputs: [] },
  gate: {
    results: [
      { id: 'aprovado', label: 'aprovado', ok: true },
      { id: 'ajustes', label: 'ajustes', ok: false },
    ],
    criteria: [],
  },
  kpi: { since: null },
}

// Removing an item takes what hangs on it (a stage's arrows and gate, a role from where it takes part).
function removeItem(w: WayDef, item: Item, id: string): WayDef {
  if (item === 'stage') return removeStage(w, id)
  if (item === 'role') return removeRole(w, id)
  if (item === 'gate') return removeGate(w, id)
  if (item === 'kpi')
    return {
      ...w,
      kpis: (w.kpis ?? []).filter((k) => k.id !== id),
      gates: (w.gates ?? []).map((g) => ({
        ...g,
        criteria: (g.criteria ?? []).map((c) => (c.kind === 'kpis' ? { ...c, kpis: c.kpis.filter((k) => k !== id) } : c)).filter((c) => !(c.kind === 'kpis' && !c.kpis.length)),
      })),
    }
  if (item === 'link') return { ...w, links: (w.links ?? []).filter((l) => linkKey(l) !== id) }
  if (item === 'way') return w
  return put(w, item, listOf(w, item).filter((x) => x.id !== id))
}

export function applyChanges(way: WayDef, changes: WayChange[]): { way: WayDef; problems: string[] } {
  let w: WayDef = structuredClone(way)
  const problems: string[] = []
  for (const c of changes) {
    const at = `${c.item} ${c.id}`
    const what = [c.set && 'set', c.add && 'add', c.remove && 'remove'].filter(Boolean)
    if (what.length !== 1) {
      problems.push(`${at}: say one of set, add or remove`)
      continue
    }
    const shape = fieldSchemas().FIELDS[c.item]
    if (c.remove) {
      if (c.item === 'way') problems.push(`${at}: the Way itself is not removed`)
      else if (c.item === 'link' ? !ownLinks(w).has(c.id) : !listOf(w, c.item).some((x) => x.id === c.id)) problems.push(`${at}: nothing has this id`)
      else w = removeItem(w, c.item, c.id)
      continue
    }
    const given = (c.set ?? c.add)!
    const got = (c.add ? shape.partial() : shape.partial()).strict().safeParse(given)
    if (!got.success) {
      problems.push(...got.error.issues.slice(0, 4).map((i) => `${at} · ${i.path.join('.') || i.message}: ${i.message}`))
      continue
    }
    const fields = withIds(w, c.item, got.data as Record<string, unknown>)
    if (c.item === 'way') {
      if (c.add) problems.push(`${at}: the Way is changed with set`)
      else w = { ...w, ...(fields as Partial<WayDef>) }
      continue
    }
    if (c.item === 'link') {
      const l = { label: '', ...fields } as FlowLink
      if (c.set) problems.push(`${at}: an arrow is added or removed, not changed`)
      else if (REQUIRED.link.some((k) => !(k in fields))) problems.push(`${at}: an arrow needs source, target and kind`)
      else w = { ...w, links: [...(w.links ?? []), l] }
      continue
    }
    const xs = listOf(w, c.item)
    const old = xs.find((x) => x.id === c.id)
    if (c.set) {
      if (!old) problems.push(`${at}: nothing has this id (to make one, use add)`)
      else w = put(w, c.item, xs.map((x) => (x.id === c.id ? { ...x, ...fields } : x)))
      continue
    }
    if (!fieldSchemas().ID.safeParse(c.id).success) problems.push(`${at}: ids are lowercase [a-z0-9-]`)
    else if (old) problems.push(`${at}: already exists (to change it, use set)`)
    else if (REQUIRED[c.item].some((k) => !(k in fields))) problems.push(`${at}: a new ${c.item} needs ${REQUIRED[c.item].join(', ')}`)
    else {
      const col = c.item === 'stage' && !('col' in fields) ? { col: Math.max(-1, ...w.stages.map((s, i) => s.col ?? i)) + 1 } : {}
      w = put(w, c.item, [...xs, { ...EMPTY[c.item], ...col, ...fields, id: c.id } as Entity])
    }
  }
  return { way: w, problems: [...problems, ...checkWay(w).map(problemText)] }
}

// ---- what changes, in rows of one field ----

export interface Row {
  key: string
  item: Item
  id: string
  field?: string
  kind: 'add' | 'remove' | 'set'
  before?: unknown
  after?: unknown
  // Removing anything, changing who approves a gate or what it checks: unticked until the person ticks it.
  risky: boolean
  // A stage that leaves by going inside another (taken over, or folded as an activity): that stage, and no risk.
  into?: string
}

// A field left out is its default (a lane is the team's, a stage is for the initiative and not optional).
const DEFAULT: Partial<Record<Item, Record<string, unknown>>> = { lane: { inside: true }, stage: { scope: 'initiative', optional: false } }
const valueOf = (item: Item, x: Record<string, unknown>, field: string) => x[field] ?? DEFAULT[item]?.[field]

// `taken`: the stages a remodel puts inside another (by the stage that takes them).
export function wayDiff(before: WayDef, after: WayDef, taken: Record<string, string> = {}): Row[] {
  const rows: Row[] = []
  const ob = order(before)
  const oa = order(after)
  const common = (xs: string[], ys: string[]) => xs.filter((x) => ys.includes(x))
  // The order of the stages both have (a new or removed stage is its own row), or their columns: a stage added alone
  // would land among them by its own column.
  const col = (w: WayDef, id: string) => {
    const i = w.stages.findIndex((s) => s.id === id)
    return w.stages[i].col ?? i
  }
  const moved = common(ob, oa).some((id) => col(before, id) !== col(after, id))
  if (moved || !same(common(ob, oa), common(oa, ob))) rows.push({ key: 'way::order', item: 'way', id: '', field: 'order', kind: 'set', before: ob, after: oa, risky: false })
  for (const f of ['subitem', 'next', 'discard'] as const)
    if (!same(before[f], after[f])) rows.push({ key: `way::${f}`, item: 'way', id: '', field: f, kind: 'set', before: before[f], after: after[f], risky: false })
  for (const item of ['lane', 'role', 'phase', 'stage', 'gate', 'kpi'] as const) {
    const b = new Map(listOf(before, item).map((x) => [x.id, x]))
    const a = new Map(listOf(after, item).map((x) => [x.id, x]))
    for (const [id, x] of a) {
      const was = b.get(id)
      if (!was) {
        rows.push({ key: `${item}:${id}`, item, id, kind: 'add', after: x, risky: false })
        continue
      }
      for (const field of SHOWN[item])
        if (!same(valueOf(item, was, field), valueOf(item, x, field)))
          rows.push({
            key: `${item}:${id}:${field}`,
            item,
            id,
            field,
            kind: 'set',
            before: was[field],
            after: x[field],
            risky: item === 'gate' && ((field === 'approver' && !!norm(was[field])) || field === 'criteria'),
          })
    }
    for (const [id, x] of b)
      if (!a.has(id)) {
        const into = item === 'stage' && a.has(taken[id]) ? taken[id] : undefined
        rows.push({ key: `${item}:${id}`, item, id, kind: 'remove', before: x, risky: !into, ...(into && { into }) })
      }
  }
  const lb = ownLinks(before)
  const la = ownLinks(after)
  for (const [k, l] of la) if (!lb.has(k)) rows.push({ key: `link:${k}`, item: 'link', id: k, kind: 'add', after: l, risky: false })
  // An arrow of a stage that goes is not a row of its own: it goes with the stage.
  const gone = new Set(before.stages.filter((s) => !after.stages.some((x) => x.id === s.id)).map((s) => s.id))
  for (const [k, l] of lb) if (!la.has(k) && !gone.has(l.source) && !gone.has(l.target)) rows.push({ key: `link:${k}`, item: 'link', id: k, kind: 'remove', before: l, risky: true })
  return rows
}

// Only the rows the person picked, on the Way of now: what is added first, the fields, then what goes.
export function applyRows(before: WayDef, after: WayDef, picked: Row[]): WayDef {
  let w: WayDef = structuredClone(before)
  const rank = { add: 0, set: 1, remove: 2 } as const
  const lists: Item[] = ['lane', 'role', 'phase', 'stage', 'gate', 'kpi', 'link', 'way']
  const sorted = [...picked].sort((x, y) => rank[x.kind] - rank[y.kind] || lists.indexOf(x.item) - lists.indexOf(y.item))
  for (const r of sorted) {
    if (r.kind === 'remove') w = removeItem(w, r.item, r.id)
    else if (r.item === 'link') {
      if (r.kind === 'add' && !ownLinks(w).has(r.id)) w = { ...w, links: [...(w.links ?? []), r.after as FlowLink] }
    } else if (r.item === 'way') {
      if (r.field === 'order') {
        const col = new Map(after.stages.map((s, i) => [s.id, s.col ?? i]))
        w = { ...w, stages: w.stages.map((s) => (col.has(s.id) ? { ...s, col: col.get(s.id) } : s)) }
      } else w = { ...w, [r.field!]: r.after }
    } else if (r.kind === 'add') w = put(w, r.item, [...listOf(w, r.item), structuredClone(r.after) as Entity])
    else w = put(w, r.item, listOf(w, r.item).map((x) => (x.id === r.id ? { ...x, [r.field!]: structuredClone(r.after) } : x)))
  }
  // An arrow left after a removal that the other rows also bring is one arrow.
  return { ...w, links: [...(w.links ?? []).filter((l) => l.source === NEXT || l.target === NEXT), ...ownLinks(w).values()] }
}

// A row for the copilot: ids and raw values, short.
const short = (v: unknown) => {
  const s = JSON.stringify(norm(v) ?? '')
  return s.length > 120 ? `${s.slice(0, 117)}…` : s
}
export const rowText = (r: Row) =>
  r.kind === 'add' ? `add ${r.item} ${r.id}` : r.kind === 'remove' ? `remove ${r.item} ${r.id}` : `${r.item}${r.id ? ` ${r.id}` : ''} · ${r.field}: ${short(r.before)} → ${short(r.after)}`

// Where a row is on the map (the stage it marks), when it is on a stage.
export function rowStage(r: Row, w: WayDef): string | undefined {
  if (r.item === 'stage') return r.id
  if (r.item === 'gate') return ((r.after ?? r.before) as WayGate | undefined)?.after ?? (w.gates ?? []).find((g) => g.id === r.id)?.after
  if (r.item === 'kpi') return ((r.after ?? r.before) as WayKpi | undefined)?.stage
  return undefined
}

// ---- how a value reads on screen ----

export interface Words {
  empty: string
  yes: string
  no: string
  criteria: (c: NonNullable<WayGate['criteria']>[number]) => string
}
// The references by what they name (a role's acronym, a stage's or a lane's name).
const REFS: Partial<Record<string, 'lane' | 'phase' | 'role' | 'stage' | 'output' | 'kpi'>> = {
  'stage.lane': 'lane',
  'stage.phase': 'phase',
  'stage.roles': 'role',
  'role.lane': 'lane',
  'gate.after': 'stage',
  'gate.approver': 'role',
  'gate.on_fail': 'stage',
  'gate.roles': 'role',
  'kpi.stage': 'stage',
  'kpi.since': 'stage',
  'way.order': 'stage',
}
export function show(item: Item, field: string, v: unknown, ws: WayDef[], words: Words): string {
  if (norm(v) === undefined) return words.empty
  const kind = REFS[`${item}.${field}`]
  const name = (id: string) => {
    for (const w of ws) {
      const found =
        kind === 'role'
          ? (w.roles ?? []).find((r) => r.id === id)?.acronym
          : kind === 'lane'
            ? w.lanes.find((l) => l.id === id)?.name
            : kind === 'phase'
              ? w.phases.find((p) => p.id === id)?.name
              : kind === 'stage'
                ? w.stages.find((s) => s.id === id)?.name
                : undefined
      if (found) return found
    }
    return id
  }
  if (kind) return Array.isArray(v) ? v.map((x) => name(String(x))).join(field === 'order' ? ' → ' : ', ') : name(String(v))
  if (typeof v === 'boolean') return v ? words.yes : words.no
  if (field === 'criteria') return (v as NonNullable<WayGate['criteria']>).map(words.criteria).join(' · ')
  if (field === 'approvals') {
    const role = (id: string) => ws.map((w) => (w.roles ?? []).find((r) => r.id === id)?.acronym).find(Boolean) ?? id
    return (v as NonNullable<WayGate['approvals']>).map((a) => (a.when ? `${role(a.by)} (${a.when})` : role(a.by))).join(' · ')
  }
  if (field === 'copilot') return (v as { instructions?: string }).instructions || (v as { actions?: string[] }).actions?.join(', ') || words.empty
  if (field === 'subitem') return (v as { plural: string }).plural
  if (field === 'next') return (v as { way: string }).way
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' && x ? String((x as { name?: string; label?: string }).name ?? (x as { label?: string }).label ?? '') : String(x))).join(', ')
  return String(v)
}

// The name of the item a row is about, as the card's group says it.
export function itemName(r: Row, ws: WayDef[]): string {
  const x = (r.after ?? r.before) as (Partial<WayStage & WayGate & WayKpi & WayLane> & Partial<WayRole> & Partial<FlowLink>) | undefined
  const find = <T extends { id: string }>(get: (w: WayDef) => T[] | undefined) => ws.map((w) => get(w)?.find((y) => y.id === r.id)).find(Boolean)
  if (r.item === 'way') return ''
  if (r.item === 'link') {
    const [s, t] = r.id.split('>')
    const n = (id: string) => ws.map((w) => w.stages.find((y) => y.id === id)?.name).find(Boolean) ?? id
    return `${n(s)} → ${n(t)}`
  }
  if (r.item === 'role') return (x?.acronym as string) ?? find((w) => w.roles)?.acronym ?? r.id
  const named = find((w) => listOf(w, r.item as Exclude<Item, 'way' | 'link'>) as unknown as { id: string; name?: string }[])
  return (named?.name as string) ?? (x?.name as string) ?? r.id
}
