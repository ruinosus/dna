// Fase 101: a Way of Working, pure — what a gate still misses on an initiative (the same order the API answers its
// 409 with), what a stage has done and to do (outputs, activities, the on-demand questions, the sub-items by result),
// the Way drawn as the Fase 100 map (the stages in the lanes of who leads, the roles that take part as pills, the gates
// as diamonds, "× 2 hipóteses", the initiative's "agora") and a draft Way from a flow (the board's or an imported map).
import { formatNumber } from '../i18n/format'
import type { Flow, FlowGate, FlowLane, FlowLink, FlowPhase, FlowStep, LaneColor, StepState } from './api'
import { columnsOf, order, shortTitle } from './flow'

export interface WayLane {
  id: string
  name: string
  sub?: string
  color?: LaneColor
  inside?: boolean
}
export interface WayRole {
  id: string
  acronym: string
  name?: string
  lane: string
}
export interface WayResult {
  id: string
  label: string
  ok?: boolean
}
export interface WayOutput {
  id: string
  name: string
  description?: string
  by?: string | null
  // Finding 18: a number the initiative carries (starting volume, target, measured): its note shows on the post-it.
  kpi?: boolean
}
export interface WayActivity {
  id: string
  name: string
  required?: boolean
}
export interface WayStage {
  id: string
  name: string
  phase: string
  lane: string
  roles?: string[]
  description?: string
  scope?: 'initiative' | 'subitem'
  inputs?: string[]
  // Spec 2026-10-30 (stage-door, entradas): the inputs that come from outside the way (by name); an input whose name
  // is an output's comes from it (ways/thread.ts). The API keeps only `inputs` and leaves this out.
  outside?: string[]
  outputs?: WayOutput[]
  fields?: { id: string; name: string; kind?: 'text' | 'choice'; options?: string[] }[]
  copilot?: { instructions?: string; actions?: string[] }
  question?: string
  activities?: WayActivity[]
  metrics?: string[]
  work_type?: string | null
  optional?: boolean
  col?: number | null
  // Finding 18: where it happens (an environment or a system); never a phase.
  where?: string
  // Spec 2026-10-27 (quadro kanban): how many items it takes at once; the board warns above it.
  wip?: number | null
}
export type WayCriterion =
  | { kind: 'outputs'; outputs: string[] }
  | { kind: 'subitems'; min: number; result: string }
  | { kind: 'activities'; stage: string }
  | { kind: 'kpis'; kpis: string[] }
// 20/10 (AL1): a number every initiative of the way carries, where it is filled and where it comes from.
export interface WayKpi {
  id: string
  name: string
  // per_year: a volume; percent: a change; hours and days: a duration (an SLA, a lead time)
  unit: 'per_year' | 'percent' | 'hours' | 'days'
  stage: string
  source: 'opportunity' | 'person' | 'measured'
  since?: string | null
}
// A ritual (a ceremony with a cadence: a planning, a daily, a review, a retro) stays out of the flow — it is not a
// stage — and has its own list: who takes part, what it asks, what goes in and comes out, and the stage or gate it
// serves, if any.
export interface WayRitual {
  id: string
  name: string
  cadence?: string
  who?: string[]
  question?: string
  inputs?: string[]
  outputs?: string[]
  stage?: string | null
  gate?: string | null
}
// A working agreement: a rule the team keeps (who it binds — role ids, or "all" — why, and how it is checked).
export interface WayAgreement {
  id: string
  text: string
  who?: string[] | string
  why?: string
  check?: string
}
/** Who an agreement binds, as a list: "all" (or nothing) is everyone. */
export const agreementWho = (a: WayAgreement): string[] => (Array.isArray(a.who) ? a.who : a.who ? [a.who] : [])
// Spec 2026-11-02 (aprovações no gate): one more role that approves the gate, perhaps only when something holds.
export interface WayApproval {
  by: string
  /** When it applies, as people say it («mudança em pagamento»); none: always. */
  when?: string
}
export interface WayGate {
  id: string
  after: string
  name: string
  /** The one role that approves it: the shorthand of `approvals: [{ by }]`. */
  approver?: string | null
  /** Every approval the gate needs, all of them; with it, no `approver`. */
  approvals?: WayApproval[]
  results: WayResult[]
  criteria?: WayCriterion[]
  on_fail?: string | null
  description?: string
  roles?: string[]
  metrics?: string[]
  // Spec 2026-10-30 (stage-door, entradas): what comes out of the gate (the decision, what was approved, the minutes),
  // which a later stage may receive. The API leaves it out.
  outputs?: WayOutput[]
}
export interface WayTrigger {
  id: string
  stage: string
  question: string
  activities: (WayActivity & { stage: string })[]
}
export interface WayDef {
  lanes: WayLane[]
  roles?: WayRole[]
  phases: { id: string; name: string }[]
  subitem?: { name: string; plural: string; results: WayResult[] } | null
  stages: WayStage[]
  gates?: WayGate[]
  links?: FlowLink[]
  next?: { way: string; per: string } | null
  work_types?: { id: string; name: string; parents?: string[] }[]
  triggers?: WayTrigger[]
  kpis?: WayKpi[]
  rituals?: WayRitual[]
  agreements?: WayAgreement[]
  discard?: boolean
  // Fase 102: the stages and gates the copilot built that the person has not confirmed yet.
  suggested?: string[]
  en?: Record<string, string>
}

// An initiative's progress (a post-it's refs.way), as the API keeps it.
export interface Mark {
  done?: boolean
  note?: string
}
export interface Progress {
  stage?: string
  outputs?: Record<string, Mark>
  activities?: Record<string, Mark>
  triggers?: Record<string, boolean>
  subitems?: { id: string; title: string; result?: string | null; fields?: Record<string, string>; evidence?: string[] }[]
  children?: { id: string; type: string; title: string; parent?: string | null; done?: boolean }[]
  gates?: Record<string, { result: string; by: string; at: string }>
  discarded?: { by: string; at: string; note: string }
  // 20/10 (AL4): the board's opportunity it works on, its KPIs' values and the month it went live.
  opportunity?: string
  kpis?: Record<string, { value: number; source?: string; at?: string }>
  golive?: string
}

const done = (m?: Record<string, Mark>) => new Set(Object.entries(m ?? {}).filter(([, v]) => v.done).map(([k]) => k))

// A stage's activities: its own, and those the on-demand processes answered "yes" add to it.
export function activitiesOf(way: WayDef, stage: string, answers: Record<string, boolean> = {}) {
  const own = (way.stages.find((s) => s.id === stage)?.activities ?? []).map((a) => ({ ...a, added: false }))
  const added = (way.triggers ?? []).flatMap((t) =>
    answers[t.id] ? t.activities.filter((a) => a.stage === stage).map((a) => ({ ...a, added: true })) : [],
  )
  return [...own, ...added]
}

// The initiative's type on a stage: the stage's, or the last one set before it.
export function workTypeOf(way: WayDef, stage?: string): string | undefined {
  let found: string | undefined
  for (const s of way.stages) {
    found = s.work_type || found
    if (s.id === stage) return found
  }
  return found
}

export interface GateState {
  gate: WayGate
  missing: string[]
  decided?: WayResult
}

// What a gate's criteria still miss (empty: it can pass), as the API checks it, and its result when decided.
export function gateState(way: WayDef, gateId: string, p: Progress = {}): GateState | undefined {
  const gate = way.gates?.find((g) => g.id === gateId)
  if (!gate) return undefined
  const names = new Map(way.stages.flatMap((s) => (s.outputs ?? []).map((o) => [o.id, o.name] as const)))
  const outs = done(p.outputs)
  const acts = done(p.activities)
  const answers = p.triggers ?? {}
  const missing: string[] = []
  for (const c of gate.criteria ?? []) {
    if (c.kind === 'outputs') missing.push(...c.outputs.filter((o) => !outs.has(o)).map((o) => names.get(o) ?? o))
    else if (c.kind === 'activities') {
      missing.push(...(way.triggers ?? []).filter((t) => t.stage === c.stage && !(t.id in answers)).map((t) => t.question))
      missing.push(...activitiesOf(way, c.stage, answers).filter((a) => a.required !== false && !acts.has(a.id)).map((a) => a.name))
    } else if (c.kind === 'kpis') {
      missing.push(...c.kpis.filter((k) => p.kpis?.[k]?.value == null).map((k) => way.kpis?.find((x) => x.id === k)?.name ?? k))
    } else {
      const got = (p.subitems ?? []).filter((x) => x.result === c.result).length
      if (got < c.min) {
        const label = way.subitem?.results.find((r) => r.id === c.result)?.label ?? c.result
        missing.push(`${c.min} ${way.subitem?.name ?? 'sub-item'} ${label} (há ${got})`)
      }
    }
  }
  const taken = p.gates?.[gate.id]
  return { gate, missing, decided: taken ? gate.results.find((r) => r.id === taken.result) : undefined }
}

// 20/10 (prancha AK1): what a gate checks, each with whether it holds — the decision's list (gateState says only what is
// missing).
export function gateChecks(way: WayDef, gateId: string, p: Progress = {}): { label: string; done: boolean }[] {
  const gate = way.gates?.find((g) => g.id === gateId)
  if (!gate) return []
  const names = new Map(way.stages.flatMap((s) => (s.outputs ?? []).map((o) => [o.id, o.name] as const)))
  const outs = done(p.outputs)
  const acts = done(p.activities)
  const answers = p.triggers ?? {}
  return (gate.criteria ?? []).flatMap((c) => {
    if (c.kind === 'outputs') return c.outputs.map((o) => ({ label: names.get(o) ?? o, done: outs.has(o) }))
    if (c.kind === 'activities')
      return [
        ...(way.triggers ?? []).filter((t) => t.stage === c.stage).map((t) => ({ label: t.question, done: t.id in answers })),
        ...activitiesOf(way, c.stage, answers).filter((a) => a.required !== false).map((a) => ({ label: a.name, done: acts.has(a.id) })),
      ]
    if (c.kind === 'kpis') return c.kpis.map((k) => ({ label: way.kpis?.find((x) => x.id === k)?.name ?? k, done: p.kpis?.[k]?.value != null }))
    const got = (p.subitems ?? []).filter((x) => x.result === c.result).length
    const label = way.subitem?.results.find((r) => r.id === c.result)?.label ?? c.result
    return [{ label: `${c.min} ${way.subitem?.name ?? 'sub-item'} ${label} (há ${got})`, done: got >= c.min }]
  })
}

// 20/10 (pranchas AK2, AK3): the last gate the initiative passed (decided with a passing result), with when — the
// post-it's seal and the decision the initiative's page offers to undo.
export function lastPassed(way: WayDef, p: Progress = {}): { gate: WayGate; at?: string } | undefined {
  const order = way.stages.map((s) => s.id)
  const passed = (way.gates ?? [])
    .filter((g) => {
      const taken = p.gates?.[g.id]
      return taken && g.results.find((r) => r.id === taken.result)?.ok
    })
    .sort((x, y) => order.indexOf(y.after) - order.indexOf(x.after))[0]
  return passed && { gate: passed, at: (p.gates?.[passed.id] as { at?: string } | undefined)?.at }
}

export interface StageProgress {
  outputs: (WayOutput & { done: boolean })[]
  activities: (WayActivity & { added: boolean; done: boolean })[]
  questions: { id: string; question: string; answer?: boolean }[]
  subitems: { total: number; byResult: Record<string, number> }
  // The gate after the stage, if it has one.
  gate?: GateState
}

// What a stage has done and still to do: its outputs ✓/○, its activities (with the ones a "yes" added), the on-demand
// questions asked there and the sub-items by result.
export function stageProgress(way: WayDef, stageId: string, p: Progress = {}): StageProgress | undefined {
  const stage = way.stages.find((s) => s.id === stageId)
  if (!stage) return undefined
  const outs = done(p.outputs)
  const acts = done(p.activities)
  const answers = p.triggers ?? {}
  const byResult: Record<string, number> = {}
  for (const x of p.subitems ?? []) if (x.result) byResult[x.result] = (byResult[x.result] ?? 0) + 1
  const gate = way.gates?.find((g) => g.after === stageId)
  return {
    outputs: (stage.outputs ?? []).map((o) => ({ ...o, done: outs.has(o.id) })),
    activities: activitiesOf(way, stageId, answers).map((a) => ({ ...a, done: acts.has(a.id) })),
    questions: (way.triggers ?? []).filter((t) => t.stage === stageId).map((t) => ({ id: t.id, question: t.question, answer: answers[t.id] })),
    subitems: { total: p.subitems?.length ?? 0, byResult },
    gate: gate ? gateState(way, gate.id, p) : undefined,
  }
}

// Where each stage goes on the grid: its column when it has one, else its order; a phase spans its stages' columns.
function columns(way: WayDef): Map<string, number> {
  return new Map(way.stages.map((s, i) => [s.id, s.col ?? i]))
}

function stepState(way: WayDef, i: number, p?: Progress): StepState {
  if (!p?.stage) return 'todo'
  const at = way.stages.findIndex((s) => s.id === p.stage)
  // A stage one may skip, behind: dimmed like a step in parallel (we do not know if it waited there).
  if (i < at) return way.stages[i].optional ? 'par' : 'done'
  if (i === at) return p.discarded ? 'block' : 'prog'
  return 'todo'
}

export interface ToFlowOptions {
  title?: string
  kicker?: string
  groups?: { inside: string; outside: string }
  // The initiative drawn: its progress, and its name ("agora" is its stage).
  progress?: Progress
  tracked?: string
}

export const NEXT = '_next'

// A stage's name in the node: one line up to 12 characters, else two lines as even as the words allow (as the map's
// author breaks them: "Plan the / release"), else the cut title of the flow.
export function stageTitle(name: string): string[] {
  const words = name.replace(/\s+/g, ' ').trim().split(' ')
  if (name.length <= 12 || words.length < 2) return shortTitle(name)
  let best: string[] | undefined
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    if (!best || Math.max(...two.map((l) => l.length)) < Math.max(...best.map((l) => l.length))) best = two
  }
  return best && Math.max(...best.map((l) => l.length)) <= 16 ? best : shortTitle(name)
}

// The Way as the Fase 100 map: the stages in the lanes of who leads, the next arrows (the Way's own, or one stage
// after another), the roles that take part as pills in their lanes, the gates on their arrows, the initiative, and the
// process that comes next as a lane of its own outside the bracket ("depois", like the Downstream).
export function toFlow(way: WayDef, opts: ToFlowOptions = {}): Flow {
  const col = columns(way)
  const p = opts.progress
  const roles = new Map((way.roles ?? []).map((r) => [r.id, r]))
  const lanes: FlowLane[] = way.lanes.map((l) => ({
    id: l.id,
    name: l.name,
    sub: l.sub ?? '',
    note: '',
    color: l.color ?? 'slate',
    inside: l.inside ?? true,
  }))
  const phases: FlowPhase[] = way.phases
    .map((ph) => {
      const cols = way.stages.filter((s) => s.phase === ph.id).map((s) => col.get(s.id)!)
      return cols.length ? { id: ph.id, name: ph.name, start: Math.min(...cols), end: Math.max(...cols), tbd: false, chip: '' } : undefined
    })
    .filter((x): x is FlowPhase => !!x)
    .sort((a, b) => a.start - b.start)
  const per = way.subitem
  const steps: FlowStep[] = way.stages.map((s, i) => {
    const n = s.scope === 'subitem' && per ? (p?.subitems?.length ?? 0) : 0
    return {
      id: s.id,
      lane: s.lane,
      col: col.get(s.id)!,
      title: stageTitle(s.name),
      who: '',
      state: stepState(way, i, p),
      text: s.description ?? '',
      note: '',
      roles: (s.roles ?? [])
        .map((r) => roles.get(r))
        .filter((r): r is WayRole => !!r && r.lane !== s.lane)
        .map((r) => ({ acronym: r.acronym, lane: r.lane })),
      ...(s.scope === 'subitem' && per && { many: `× ${n || 'N'} ${n === 1 ? per.name : per.plural}` }),
      ...(s.optional && { optional: true }),
      ...(s.where && { where: s.where }),
      ...((s.activities ?? []).length > 0 && { activities: s.activities!.map((a) => ({ ...a })) }),
    }
  })
  const own = way.links ?? []
  const links: FlowLink[] = own.some((l) => l.kind === 'next')
    ? own
    : [
        ...way.stages.slice(1).map((s, i) => ({ source: way.stages[i].id, target: s.id, kind: 'next' as const, label: '' })),
        ...own,
      ]
  const gates: FlowGate[] = (way.gates ?? []).map((g) => {
    const st = p ? gateState(way, g.id, p) : undefined
    if (st?.decided) return { id: g.id, name: g.name, after: g.after, result: st.decided.label, ok: !!st.decided.ok }
    return { id: g.id, name: g.name, after: g.after, ...(st && { missing: st.missing.length }) }
  })
  if (way.next?.way) {
    const last = way.stages[way.stages.length - 1]
    const c = Math.max(...steps.map((s) => s.col)) + 1
    lanes.push({ id: NEXT, name: way.next.way, sub: '', note: '', color: 'slate', inside: false })
    phases.push({ id: NEXT, name: way.next.way, start: c, end: c, tbd: false, chip: '' })
    // The node says what goes there (each Feature of the backlog), the lane names the way.
    const per = way.stages.flatMap((s) => s.outputs ?? []).find((o) => o.id === way.next!.per)?.name ?? way.next.way
    steps.push({ id: NEXT, lane: NEXT, col: c, title: shortTitle(per), who: '', state: 'ext', text: '', note: '' })
    links.push({ source: last.id, target: NEXT, kind: 'also', label: '' })
  }
  return {
    title: opts.title ?? '',
    kicker: opts.kicker ?? '',
    origin: 'way',
    tracked: opts.tracked ?? '',
    here: p?.stage && !p.discarded ? p.stage : null,
    groups: opts.groups ?? { inside: '', outside: '' },
    lanes,
    phases,
    steps,
    links,
    en: way.en ?? {},
    gates,
    next: way.next?.way ?? null,
  }
}

// Fase 103: the Way to draw on (the map's editor): its map, and the phases without a stage yet after it, two columns
// each, so a stage can be put in them.
export function wayCanvas(way: WayDef): Flow {
  const f = toFlow(way)
  const drawn = new Set(f.phases.map((p) => p.id))
  let at = columnsOf(f)
  const empty = way.phases.filter((p) => !drawn.has(p.id)).map((p) => ({ id: p.id, name: p.name, start: at, end: (at += 2) - 1, tbd: false, chip: '' }))
  return { ...f, phases: [...f.phases, ...empty] }
}

// A draft Way from a flow (the board's, or an imported map): its lanes, its phases, its steps in order as stages in the
// phase their column falls in, its arrows. The rest (roles, gates, outputs) the person or the copilot adds.
export function wayFromFlow(f: Flow): WayDef {
  const phaseOf = (c: number) => (f.phases.find((ph) => c >= ph.start && c <= ph.end) ?? f.phases[0])?.id ?? 'fase'
  const steps = order(f)
  const kept = new Set(steps.map((s) => s.id))
  return {
    lanes: f.lanes.map((l) => ({ id: l.id, name: l.name, sub: l.sub, color: l.color, inside: l.inside })),
    roles: [],
    phases: f.phases.length ? f.phases.map((ph) => ({ id: ph.id, name: ph.name })) : [{ id: 'fase', name: 'Fase' }],
    stages: steps.map((s) => ({
      id: s.id,
      name: s.title.join(' ').trim() || s.id,
      phase: phaseOf(s.col),
      lane: s.lane,
      description: s.text,
      col: s.col,
      ...(s.where && { where: s.where }),
      ...((s.activities ?? []).length > 0 && { activities: s.activities }),
    })),
    gates: [],
    links: f.links.filter((l) => kept.has(l.source) && kept.has(l.target)),
    en: {},
  }
}

// What the map's screen and page need of a Way to show a stage's panel: the Way and the initiative drawn.
export interface WayPanel {
  def: WayDef
  progress?: Progress
}

// Fase 101f: a board on a Way — each post-it (not a reply) is an initiative: its progress as the API keeps it, on the
// stage it recorded, else the first stage of the lane it sits in (the lanes are the stages, or their phases).
// Finding 18 (AJ3): what an initiative's post-it says of its Way — the numbers it carries (the outputs marked kpi that
// have a note: starting volume, target, measured) and its stage's activities (done of total, the missing ones).
export function boardSigns(way: WayDef, p: Progress) {
  const kpis = way.stages
    .flatMap((s) => s.outputs ?? [])
    .filter((o) => o.kpi && (p.outputs?.[o.id]?.note ?? '').trim())
    .map((o) => ({ name: o.name, note: p.outputs![o.id].note!.trim() }))
  // 20/10 (AL4): and the KPIs of the Way that have a value.
  for (const k of way.kpis ?? []) {
    const v = p.kpis?.[k.id]?.value
    if (v != null) kpis.push({ name: k.name, note: k.unit === 'percent' ? `${v > 0 ? '+' : ''}${formatNumber(v)}%` : k.unit === 'hours' ? `${formatNumber(v)} h` : k.unit === 'days' ? `${formatNumber(v)} d` : formatNumber(Math.round(v)) })
  }
  const acts = p.stage ? activitiesOf(way, p.stage, p.triggers ?? {}) : []
  const doneActs = done(p.activities)
  const missing = acts.filter((a) => !doneActs.has(a.id)).map((a) => a.name)
  // 21/10 (AM3): the KPIs the gate after its stage asks and that have no value yet ("Meta: —").
  const gate = p.stage ? (way.gates ?? []).find((g) => g.after === p.stage) : undefined
  const asked = new Set((gate?.criteria ?? []).flatMap((c) => (c.kind === 'kpis' ? c.kpis : [])))
  const wanting = (way.kpis ?? []).filter((k) => asked.has(k.id) && p.kpis?.[k.id]?.value == null).map((k) => k.name)
  return { kpis, wanting, acts: acts.length ? { done: acts.length - missing.length, total: acts.length, missing } : undefined, passed: lastPassed(way, p)?.gate.name }
}

// Finding 18 (AJ3): the reason of the board's blocker that holds a post-it, if any.
export const heldBy = (blockers: { reason: string; holds: string[] }[] | undefined, id: string) =>
  (blockers ?? []).find((b) => b.holds.includes(id))?.reason

export function initiativesOf(way: WayDef, items: { id: string; text: string; reply_to?: string | null; refs?: object | null }[]) {
  return items
    .filter((e) => !e.reply_to)
    .map((e) => {
      const refs = (e.refs ?? {}) as { way?: Progress; stage?: string }
      const lane = refs.stage
      const stage =
        // Fase 117: the column is a stage (up to 8, or the board shows stages) or a phase (its first stage).
        refs.way?.stage ?? way.stages.find((s) => s.id === lane)?.id ?? way.stages.find((s) => s.phase === lane)?.id
      return { id: e.id, title: e.text.split('\n')[0].slice(0, 60), progress: { ...(refs.way ?? {}), ...(stage && { stage }) } as Progress }
    })
}

// Achado 16: where each initiative stands, for the map with all of them — its stage, the gate ahead (the first not yet
// decided, at its stage or later) and how many stages, its own included, until that gate.
export interface Place {
  id: string
  title: string
  stage?: string
  gate?: string
  until?: number
}

export function placesOf(way: WayDef, initiatives: { id: string; title: string; progress: Progress }[]): Place[] {
  const order = way.stages.map((s) => s.id)
  return initiatives.map((x) => {
    const at = x.progress.stage ? order.indexOf(x.progress.stage) : -1
    if (at < 0) return { id: x.id, title: x.title }
    const gate = (way.gates ?? [])
      .filter((g) => order.indexOf(g.after) >= at && !x.progress.gates?.[g.id])
      .sort((a, b) => order.indexOf(a.after) - order.indexOf(b.after))[0]
    return { id: x.id, title: x.title, stage: order[at], ...(gate && { gate: gate.name, until: order.indexOf(gate.after) - at + 1 }) }
  })
}

// The gate a move crosses going forward from one stage to a later one (the first, when there are several); none going
// back or to the same stage. Moving through a gate is deciding it.
export function gateBetween(way: WayDef, from: string | undefined, to: string): WayGate | undefined {
  const order = way.stages.map((s) => s.id)
  const a = from ? order.indexOf(from) : -1
  const b = order.indexOf(to)
  if (a < 0 || b <= a) return undefined
  return (way.gates ?? []).filter((g) => order.indexOf(g.after) >= a && order.indexOf(g.after) < b).sort((x, y) => order.indexOf(x.after) - order.indexOf(y.after))[0]
}

// Fase 102 (prancha X4): what an initiative still needs to pass the next gate — the gate ahead (at its stage or later),
// what its criteria still miss, and the first output not yet done from the stage up to that gate (what the copilot can
// draft). A pure count, no model; nothing when the initiative stands nowhere or nothing is ahead.
export function nextStep(way: WayDef, p: Progress = {}): { gate?: WayGate; missing: string[]; draft?: WayOutput } | undefined {
  const order = way.stages.map((s) => s.id)
  const at = p.stage ? order.indexOf(p.stage) : -1
  if (at < 0 || p.discarded) return undefined
  const gate = (way.gates ?? []).filter((g) => order.indexOf(g.after) >= at).sort((x, y) => order.indexOf(x.after) - order.indexOf(y.after))[0]
  const missing = gate ? (gateState(way, gate.id, p)?.missing ?? []) : []
  const done = new Set(Object.entries(p.outputs ?? {}).filter(([, v]) => v.done).map(([k]) => k))
  const until = gate ? order.indexOf(gate.after) : at
  const draft = way.stages.slice(at, until + 1).flatMap((s) => s.outputs ?? []).find((o) => !done.has(o.id))
  if (!gate && !draft) return undefined
  return { gate, missing, draft }
}

// Spec 2026-10-24 (quadro guiado pelo WoW): what the next gate still waits for (or the stage's next output when no gate
// is ahead), up to three names — what the copilot reads as a post-it's `next` and the stuck sign shows.
export function waitsFor(way: WayDef, p: Progress) {
  const step = nextStep(way, p)
  return (step ? (step.missing.length ? step.missing : step.draft ? [step.draft.name] : []) : []).slice(0, 3)
}

// Prancha W1: a post-it stuck on its stage — STUCK_DAYS or more there (since it arrived, refs.moved_at) and something it
// still waits for. Worked out here, never by the model.
export const STUCK_DAYS = 3
export function stuckSign(way: WayDef, p: Progress, movedAt: string | undefined, now = Date.now()) {
  if (!movedAt || !p.stage) return undefined
  const days = Math.floor((now - Date.parse(movedAt)) / 86_400_000)
  if (!(days >= STUCK_DAYS)) return undefined
  const missing = waitsFor(way, p).slice(0, 2)
  if (!missing.length) return undefined
  const gate = nextStep(way, p)?.gate
  return { days, ...(gate && { gate: gate.name }), missing }
}

// Finding 16: what changes from one version of a Way to another — the stages and gates that come in, go out or are
// renamed (by id). What a board shows before it takes the newer version.
export interface WayChanges {
  stagesIn: WayStage[]
  stagesOut: WayStage[]
  renamed: { id: string; from: string; to: string }[]
  gatesIn: WayGate[]
  gatesOut: WayGate[]
}

export function wayChanges(before: WayDef, after: WayDef): WayChanges {
  const was = new Map(before.stages.map((s) => [s.id, s]))
  const is = new Set(after.stages.map((s) => s.id))
  const gateWas = new Set((before.gates ?? []).map((g) => g.id))
  const gateIs = new Set((after.gates ?? []).map((g) => g.id))
  return {
    stagesIn: after.stages.filter((s) => !was.has(s.id)),
    stagesOut: before.stages.filter((s) => !is.has(s.id)),
    renamed: after.stages.filter((s) => was.has(s.id) && was.get(s.id)!.name !== s.name).map((s) => ({ id: s.id, from: was.get(s.id)!.name, to: s.name })),
    gatesIn: (after.gates ?? []).filter((g) => !gateWas.has(g.id)),
    gatesOut: (before.gates ?? []).filter((g) => !gateIs.has(g.id)),
  }
}


/** The gate's approvals: `approvals`, or the one `approver` as the shorthand it is; [] when nobody approves. */
export const approvalsOf = (g: Pick<WayGate, 'approver' | 'approvals'>): WayApproval[] =>
  g.approvals?.length ? g.approvals : g.approver ? [{ by: g.approver }] : []

/** When `role` approves the gate: null always, the condition's text, or undefined when it does not approve. */
export const approvesWhen = (g: Pick<WayGate, 'approver' | 'approvals'>, role: string): string | null | undefined => {
  const a = approvalsOf(g).find((x) => x.by === role)
  return a ? (a.when ?? null) : undefined
}

/** The gate's approvals on one line — «TL · SEG (mudança em pagamento)» — each role as `name` says it; '' when none. */
export const approvalsLabel = (g: Pick<WayGate, 'approver' | 'approvals'>, name: (id: string) => string): string =>
  approvalsOf(g)
    .map((a) => (a.when ? `${name(a.by)} (${a.when})` : name(a.by)))
    .join(' · ')
