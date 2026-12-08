// Fase 101: editing a Way of Working, pure — its summary (the card's chips), what still needs the person ("não sei,
// confirme"), and the changes the editor makes, each keeping the Way coherent the way the API checks it (a stage
// removed takes its gate, its arrows and the activities added to it; a role removed leaves no stage, output or gate
// naming it).
import type { Flow } from '../murals/api'
import { order } from '../murals/flow'
import { approvalsOf, NEXT, stageTitle, wayCanvas, type WayDef, type WayGate, type WayKpi, type WayRole, type WayStage } from '../murals/way'

export function summary(w: WayDef) {
  return {
    stages: w.stages.length,
    gates: (w.gates ?? []).length,
    roles: (w.roles ?? []).length,
    outputs: w.stages.reduce((n, s) => n + (s.outputs ?? []).length, 0),
    perSubitem: w.stages.filter((s) => s.scope === 'subitem').length,
  }
}

export interface Doubt {
  kind: 'roleName' | 'gateApprover' | 'gateFail' | 'stageOutputs'
  ids: string[]
}

// What the person should confirm: roles known only by their acronym, gates nobody approves or that do not say where a
// failed initiative goes, stages that produce nothing.
export function doubts(w: WayDef): Doubt[] {
  const out: Doubt[] = []
  const add = (kind: Doubt['kind'], ids: string[]) => {
    if (ids.length) out.push({ kind, ids })
  }
  add('roleName', (w.roles ?? []).filter((r) => !r.name?.trim()).map((r) => r.id))
  add('gateApprover', (w.gates ?? []).filter((g) => !approvalsOf(g).length).map((g) => g.id))
  add('gateFail', (w.gates ?? []).filter((g) => g.results.some((r) => !r.ok) && !g.on_fail).map((g) => g.id))
  // The last stage (Done) often produces nothing of its own.
  add('stageOutputs', w.stages.slice(0, -1).filter((s) => !(s.outputs ?? []).length && !s.optional).map((s) => s.id))
  return out
}

// An id from a name, as the API takes them ([a-z0-9-], up to 40), not one of those already used.
export function slugId(name: string, used: Iterable<string>): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 34) || 'item'
  const taken = new Set(used)
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`
}

// Every id the Way uses for its outputs and activities (they are unique across the whole Way).
export const usedIds = (w: WayDef) => [
  ...w.stages.flatMap((s) => [...(s.outputs ?? []).map((o) => o.id), ...(s.activities ?? []).map((a) => a.id)]),
  ...(w.triggers ?? []).flatMap((t) => t.activities.map((a) => a.id)),
]

// Fase 102: what the copilot made stays "o copiloto sugeriu" until the person accepts it or changes it.
export const confirm = (w: WayDef, id: string): WayDef =>
  w.suggested?.includes(id) ? { ...w, suggested: w.suggested.filter((x) => x !== id) } : w
export const acceptAll = (w: WayDef): WayDef => ({ ...w, suggested: [] })

export const patchStage = (w: WayDef, id: string, patch: Partial<WayStage>): WayDef => ({
  ...confirm(w, id),
  stages: w.stages.map((s) => (s.id === id ? { ...s, ...patch } : s)),
})

// A new stage after another (in its phase and lane), or at the end.
export function addStage(w: WayDef, name: string, after?: string): { way: WayDef; id: string } {
  const at = after ? w.stages.findIndex((s) => s.id === after) : w.stages.length - 1
  const near = w.stages[at] ?? w.stages[w.stages.length - 1]
  const id = slugId(name, w.stages.map((s) => s.id))
  const stage: WayStage = { id, name, phase: near?.phase ?? w.phases[0].id, lane: near?.lane ?? w.lanes[0].id, roles: [], inputs: [], outputs: [] }
  const stages = [...w.stages.slice(0, at + 1), stage, ...w.stages.slice(at + 1)]
  // A Way with arrows of its own gets the new one between the stage and what came after it.
  const links = w.links ?? []
  const own = links.some((l) => l.kind === 'next') && near
  return {
    id,
    way: {
      ...w,
      stages,
      links: own
        ? [
            ...links.map((l) => (l.kind === 'next' && l.source === near.id ? { ...l, source: id } : l)),
            { source: near.id, target: id, kind: 'next' as const, label: '' },
          ]
        : links,
    },
  }
}

export function removeStage(w: WayDef, id: string): WayDef {
  const stage = w.stages.find((s) => s.id === id)
  if (!stage || w.stages.length < 2) return w
  const gone = new Set((stage.outputs ?? []).map((o) => o.id))
  const into = (w.links ?? []).filter((l) => l.target === id && l.kind === 'next').map((l) => l.source)
  const outOf = (w.links ?? []).filter((l) => l.source === id && l.kind === 'next').map((l) => l.target)
  // 20/10: a KPI filled on it goes (and leaves the gates that asked it); one going live there forgets it.
  const kpisGone = new Set((w.kpis ?? []).filter((k) => k.stage === id).map((k) => k.id))
  return {
    ...w,
    kpis: (w.kpis ?? []).filter((k) => !kpisGone.has(k.id)).map((k) => (k.since === id ? { ...k, since: null } : k)),
    stages: w.stages.filter((s) => s.id !== id),
    gates: (w.gates ?? [])
      .filter((g) => g.after !== id)
      .map((g) => ({
        ...g,
        on_fail: g.on_fail === id ? null : g.on_fail,
        criteria: (g.criteria ?? [])
          .map((c) =>
            c.kind === 'outputs'
              ? { ...c, outputs: c.outputs.filter((o) => !gone.has(o)) }
              : c.kind === 'kpis'
                ? { ...c, kpis: c.kpis.filter((k) => !kpisGone.has(k)) }
                : c,
          )
          .filter(
            (c) => !(c.kind === 'outputs' && !c.outputs.length) && !(c.kind === 'activities' && c.stage === id) && !(c.kind === 'kpis' && !c.kpis.length),
          ),
      })),
    // Its arrows go, and what came into it goes on to what came after it.
    links: [
      ...(w.links ?? []).filter((l) => l.source !== id && l.target !== id),
      ...into.flatMap((a) => outOf.filter((b) => b !== a).map((b) => ({ source: a, target: b, kind: 'next' as const, label: '' }))),
    ],
    triggers: (w.triggers ?? [])
      .filter((t) => t.stage !== id)
      .map((t) => ({ ...t, activities: t.activities.filter((a) => a.stage !== id) }))
      .filter((t) => t.activities.length),
    next: w.next && gone.has(w.next.per) ? null : w.next,
    suggested: (w.suggested ?? []).filter((x) => x !== id && !(w.gates ?? []).some((g) => g.id === x && g.after === id)),
  }
}

export const patchGate = (w: WayDef, id: string, patch: Partial<WayGate>): WayDef => ({
  ...confirm(w, id),
  gates: (w.gates ?? []).map((g) => (g.id === id ? { ...g, ...patch } : g)),
})

// A gate after a stage that has none: a passing and a failing result, no criterion yet.
export function addGate(w: WayDef, after: string, name: string): { way: WayDef; id: string } {
  const id = slugId(name, (w.gates ?? []).map((g) => g.id))
  const gate: WayGate = {
    id,
    after,
    name,
    results: [
      { id: 'aprovado', label: 'aprovado', ok: true },
      { id: 'ajustes', label: 'ajustes', ok: false },
    ],
    criteria: [],
  }
  return { id, way: { ...w, gates: [...(w.gates ?? []), gate] } }
}

export const removeGate = (w: WayDef, id: string): WayDef => ({
  ...w,
  gates: (w.gates ?? []).filter((g) => g.id !== id),
  suggested: (w.suggested ?? []).filter((x) => x !== id),
})

export const patchRole = (w: WayDef, id: string, patch: Partial<WayRole>): WayDef => ({
  ...w,
  roles: (w.roles ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
})

export function addRole(w: WayDef, acronym: string, lane?: string): { way: WayDef; id: string } {
  const id = slugId(acronym, (w.roles ?? []).map((r) => r.id))
  return { id, way: { ...w, roles: [...(w.roles ?? []), { id, acronym, name: '', lane: lane ?? w.lanes[0].id }] } }
}

export function removeRole(w: WayDef, id: string): WayDef {
  return {
    ...w,
    roles: (w.roles ?? []).filter((r) => r.id !== id),
    stages: w.stages.map((s) => ({
      ...s,
      roles: (s.roles ?? []).filter((r) => r !== id),
      outputs: (s.outputs ?? []).map((o) => (o.by === id ? { ...o, by: null } : o)),
    })),
    gates: (w.gates ?? []).map((g) => {
      const approvals = g.approvals?.filter((a) => a.by !== id)
      return { ...g, approver: g.approver === id ? null : g.approver, roles: (g.roles ?? []).filter((r) => r !== id), approvals: approvals?.length ? approvals : undefined }
    }),
  }
}

const ID = /^[a-z0-9-]{1,40}$/

// A text as the API takes it: a list joined, nothing as empty, cut to its limit.
const text = (v: unknown, max: number) => (Array.isArray(v) ? v.map(String).join(' · ') : v == null ? '' : String(v)).slice(0, max)
const texts = (v: unknown, max: number, n: number) => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => text(x, max)).filter(Boolean).slice(0, n)
// "Time de Pilotos / Experimentação" given as an acronym: its initials ("TPE"), the words kept as the name.
const initials = (s: string) =>
  s
    .split(/[\s/·-]+/)
    .filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .map((w) => w[0].toUpperCase())
    .join('')
    .slice(0, 8) || s.slice(0, 20)

// The shape and the limits the API checks (the copilot may answer a list where a text goes, or longer than allowed).
function bounded(w: WayDef): WayDef {
  const lanes = (w.lanes ?? []).slice(0, 8)
  return {
    ...w,
    lanes: lanes.map((l) => ({ ...l, id: text(l.id, 60), name: text(l.name, 80) || text(l.id, 80), sub: text(l.sub, 140) })),
    roles: (w.roles ?? []).slice(0, 30).map((r) => {
      const acronym = text(r.acronym, 200)
      const long = acronym.length > 20
      return { ...r, id: text(r.id, 60), acronym: long ? initials(acronym) : acronym || 'X', name: text(r.name, 140) || (long ? acronym.slice(0, 140) : ''), lane: text(r.lane, 60) }
    }),
    phases: (w.phases ?? []).slice(0, 8).map((p) => ({ ...p, id: text(p.id, 60), name: text(p.name, 80) || text(p.id, 80) })),
    stages: (w.stages ?? []).slice(0, 30).map((s) => ({
      ...s,
      id: text(s.id, 60),
      name: text(s.name, 80) || text(s.id, 80),
      description: text(s.description, 2000),
      question: text(s.question, 140),
      inputs: texts(s.inputs, 140, 12),
      outside: texts(s.outside, 140, 12),
      metrics: texts(s.metrics, 140, 8),
      roles: texts(s.roles, 60, 20),
      outputs: (s.outputs ?? []).slice(0, 12).map((o) => ({ ...o, name: text(o.name, 120) || text(o.id, 120), description: text(o.description, 140) })),
      activities: (s.activities ?? []).slice(0, 20).map((a) => ({ ...a, name: text(a.name, 120) || text(a.id, 120) })),
      fields: (s.fields ?? []).slice(0, 12).map((f) => ({ ...f, name: text(f.name, 80) || text(f.id, 80), kind: 'text' as const })),
      copilot: { instructions: text(s.copilot?.instructions, 2000), actions: texts(s.copilot?.actions, 80, 8) },
    })),
    gates: (w.gates ?? []).slice(0, 12).map((g) => ({
      ...g,
      name: text(g.name, 80) || text(g.id, 80),
      description: text(g.description, 2000),
      metrics: texts(g.metrics, 140, 8),
      roles: texts(g.roles, 60, 20),
      outputs: (g.outputs ?? []).slice(0, 12).map((o) => ({ ...o, name: text(o.name, 120) || text(o.id, 120), description: text(o.description, 140) })),
      results: (g.results ?? []).slice(0, 6).map((r) => ({ ...r, label: text(r.label, 40) || text(r.id, 40) })),
      criteria: (g.criteria ?? []).slice(0, 6),
    })),
    work_types: (w.work_types ?? []).slice(0, 12).map((t) => ({ ...t, name: text(t.name, 40) || text(t.id, 40), parents: texts(t.parents, 60, 6) })),
    triggers: (w.triggers ?? []).slice(0, 12).map((t) => ({ ...t, question: text(t.question, 200), activities: (t.activities ?? []).slice(0, 12).map((a) => ({ ...a, name: text(a.name, 120) || text(a.id, 120) })) })),
    links: (w.links ?? []).slice(0, 40),
    subitem: w.subitem && { ...w.subitem, name: text(w.subitem.name, 40), plural: text(w.subitem.plural, 40), results: (w.subitem.results ?? []).slice(0, 8).map((r) => ({ ...r, label: text(r.label, 40) || text(r.id, 40) })) },
    en: {},
  }
}

// A draft the copilot made, made savable: every id in the API's form ([a-z0-9-], up to 40, unique in its list; outputs
// and activities unique across the Way), every reference following its renamed id, and the ones naming nothing
// dropped (what is unsure stays a doubt for the person, not a refused save).
export function repair(given: WayDef): WayDef {
  const w = bounded(given)
  const fix = (ids: string[], taken: string[] = []) => {
    const used = [...taken]
    const map = new Map<string, string>()
    for (const id of ids) {
      const ok = ID.test(id) && !used.includes(id) ? id : slugId(id.slice(0, 34), used)
      used.push(ok)
      if (!map.has(id)) map.set(id, ok)
    }
    return map
  }
  const lanes = fix(w.lanes.map((x) => x.id))
  const roles = fix((w.roles ?? []).map((x) => x.id))
  const phases = fix(w.phases.map((x) => x.id))
  const stages = fix(w.stages.map((x) => x.id))
  const gates = fix((w.gates ?? []).map((x) => x.id))
  const types = fix((w.work_types ?? []).map((x) => x.id))
  const items = fix([
    ...w.stages.flatMap((s) => [...(s.outputs ?? []).map((o) => o.id), ...(s.activities ?? []).map((a) => a.id)]),
    ...(w.gates ?? []).flatMap((g) => (g.outputs ?? []).map((o) => o.id)),
    ...(w.triggers ?? []).flatMap((t) => t.activities.map((a) => a.id)),
  ])
  const results = fix((w.subitem?.results ?? []).map((r) => r.id))
  const one = (m: Map<string, string>, id?: string | null) => (id != null && m.has(id) ? m.get(id)! : null)
  const many = (m: Map<string, string>, ids?: string[]) => (ids ?? []).filter((id) => m.has(id)).map((id) => m.get(id)!)
  const lane0 = w.lanes[0] ? lanes.get(w.lanes[0].id)! : ''
  const phase0 = w.phases[0] ? phases.get(w.phases[0].id)! : ''
  const outputIds = new Set(w.stages.flatMap((s) => (s.outputs ?? []).map((o) => o.id)))
  const kpiIds = new Set((w.kpis ?? []).filter((k) => stages.has(k.stage)).map((k) => k.id))
  return {
    ...w,
    lanes: w.lanes.map((l) => ({ ...l, id: lanes.get(l.id)! })),
    roles: (w.roles ?? []).map((r) => ({ ...r, id: roles.get(r.id)!, lane: one(lanes, r.lane) ?? lane0 })),
    phases: w.phases.map((p) => ({ ...p, id: phases.get(p.id)! })),
    subitem: w.subitem && { ...w.subitem, results: w.subitem.results.map((r) => ({ ...r, id: results.get(r.id)! })) },
    work_types: (w.work_types ?? []).map((t) => ({ ...t, id: types.get(t.id)!, parents: many(types, t.parents) })),
    stages: w.stages.map((s) => ({
      ...s,
      id: stages.get(s.id)!,
      phase: one(phases, s.phase) ?? phase0,
      lane: one(lanes, s.lane) ?? lane0,
      roles: many(roles, s.roles),
      work_type: one(types, s.work_type),
      outputs: (s.outputs ?? []).map((o) => ({ ...o, id: items.get(o.id)!, by: one(roles, o.by) })),
      activities: (s.activities ?? []).map((a) => ({ ...a, id: items.get(a.id)! })),
      fields: [...fix((s.fields ?? []).map((f) => f.id))].map(([, id], i) => ({ ...(s.fields ?? [])[i], id })),
      scope: s.scope === 'subitem' && !w.subitem ? 'initiative' : s.scope,
    })),
    gates: (w.gates ?? [])
      .filter((g) => stages.has(g.after))
      .map((g) => ({
        ...g,
        id: gates.get(g.id)!,
        after: stages.get(g.after)!,
        on_fail: one(stages, g.on_fail),
        approver: one(roles, g.approver),
        approvals: g.approvals?.filter((a) => roles.has(a.by)).map((a) => ({ ...a, by: roles.get(a.by)! })),
        roles: many(roles, g.roles),
        outputs: (g.outputs ?? []).map((o) => ({ ...o, id: items.get(o.id)!, by: one(roles, o.by) })),
        results: [...fix(g.results.map((r) => r.id))].map(([, id], i) => ({ ...g.results[i], id })),
        criteria: (g.criteria ?? [])
          .map((c) =>
            c.kind === 'outputs'
              ? { ...c, outputs: c.outputs.filter((o) => outputIds.has(o)).map((o) => items.get(o)!) }
              : c.kind === 'activities'
                ? { ...c, stage: one(stages, c.stage) ?? '' }
                : c.kind === 'kpis'
                  ? { ...c, kpis: c.kpis.filter((k) => kpiIds.has(k)) }
                  : { ...c, result: one(results, c.result) ?? '' },
          )
          .filter((c) =>
            c.kind === 'outputs' ? c.outputs.length > 0 : c.kind === 'activities' ? !!c.stage : c.kind === 'kpis' ? c.kpis.length > 0 : !!c.result,
          ),
      })),
    links: (w.links ?? []).filter((l) => stages.has(l.source) && stages.has(l.target)).map((l) => ({ ...l, source: stages.get(l.source)!, target: stages.get(l.target)! })),
    triggers: (w.triggers ?? [])
      .filter((t) => stages.has(t.stage))
      .map((t) => ({
        ...t,
        stage: stages.get(t.stage)!,
        activities: t.activities.filter((a) => stages.has(a.stage)).map((a) => ({ ...a, id: items.get(a.id)!, stage: stages.get(a.stage)! })),
      }))
      .filter((t) => t.activities.length),
    next: w.next && outputIds.has(w.next.per) ? { ...w.next, per: items.get(w.next.per)! } : null,
    suggested: (w.suggested ?? []).map((x) => stages.get(x) ?? gates.get(x)).filter((x): x is string => !!x),
    // 20/10: a KPI filled on a stage that is not there goes; its "since" too.
    kpis: (w.kpis ?? []).filter((k) => stages.has(k.stage)).map((k) => ({ ...k, stage: stages.get(k.stage)!, since: one(stages, k.since) })),
  }
}

// Fase 103: the Way drawn on the map (X7, X8) back into the Way. What the map does not show (roles, outputs, criteria,
// activities…) stays with each stage and gate that stayed; a stage gone goes as `removeStage` takes it; a new one is
// born empty, named by its title; the stages follow the drawing's order, the arrows and gates are the drawing's, and
// what the person changed there is no longer "o copiloto sugeriu". The process that comes next ("depois") is never
// edited. The map is drawn from `wayCanvas` (every phase, the empty ones too), so a phase not in the drawing is gone.
export const mergeFlow = (way: WayDef, f: Flow): WayDef => mergeFlowWith(way, f).way

// Fase 104: the same, with the ids the new steps took (a drawn step's id → its stage's).
export function mergeFlowWith(way: WayDef, f: Flow): { way: WayDef; ids: Map<string, string> } {
  const steps = order(f).filter((s) => s.id !== NEXT)
  const kept = new Set(steps.map((s) => s.id))
  // Finding 18: a stage folded into another (now one of its activities, by the same id) takes its outputs there.
  // 20/10: so does a stage another one took over (`absorbed`, ways/reconcile.ts).
  const foldedInto = new Map(steps.flatMap((s) => [...(s.activities ?? []).map((a) => a.id), ...(s.absorbed ?? [])].map((id) => [id, s.id] as const)))
  const carried = new Map<string, NonNullable<WayStage['outputs']>>()
  for (const s of way.stages) {
    const to = foldedInto.get(s.id)
    if (!kept.has(s.id) && to && s.outputs?.length) carried.set(to, [...(carried.get(to) ?? []), ...s.outputs])
  }
  let w = way
  for (const s of way.stages) if (!kept.has(s.id)) w = removeStage(w, s.id)
  const before = new Map(w.stages.map((s) => [s.id, s]))
  // A new step's id from its title, as the API takes them.
  const ids = new Map<string, string>()
  const used = [...before.keys()]
  for (const s of steps)
    if (!before.has(s.id)) {
      const id = slugId(s.title.join(' ').trim() || s.id, used)
      ids.set(s.id, id)
      used.push(id)
    }
  const idOf = (x: string) => ids.get(x) ?? x
  const drawnPhases = new Set(wayCanvas(way).phases.map((p) => p.id))
  const phases = [
    ...f.phases.filter((p) => p.id !== NEXT).map((p) => ({ id: p.id, name: p.name.trim() || p.id })),
    ...way.phases.filter((p) => !drawnPhases.has(p.id) && !f.phases.some((x) => x.id === p.id)),
  ]
  const phaseOf = (col: number) => (f.phases.find((p) => p.id !== NEXT && col >= p.start && col <= p.end) ?? f.phases[0])?.id ?? phases[0].id
  const changed: string[] = []
  const stages: WayStage[] = steps.map((s) => {
    const title = s.title.join(' ').replace(/\s+/g, ' ').trim()
    const old = before.get(s.id)
    const patch = { lane: s.lane, col: s.col, phase: phaseOf(s.col) }
    if (!old)
      return { id: idOf(s.id), name: title || s.id, ...patch, description: s.text, ...(s.where && { where: s.where }), activities: s.activities ?? [], roles: [], inputs: [], outputs: [] }
    // The name as the map drew it (two lines, maybe cut) is the same name: keep the whole one.
    const name = title === stageTitle(old.name).join(' ') ? old.name : title || old.name
    const description = s.text || old.description ? s.text : old.description
    const outputs = [...(old.outputs ?? []), ...(carried.get(s.id) ?? [])]
    const next = { ...old, ...patch, name, description, where: s.where || undefined, activities: s.activities ?? old.activities ?? [], outputs }
    if (!next.where) delete next.where
    const acts = (x?: { id: string; name: string; required?: boolean }[]) => JSON.stringify(x ?? [])
    if (next.name !== old.name || next.lane !== old.lane || next.phase !== old.phase || (next.col ?? null) !== (old.col ?? null) || next.description !== old.description || (next.where ?? '') !== (old.where ?? '') || acts(next.activities) !== acts(old.activities) || carried.has(s.id))
      changed.push(old.id)
    return next
  })
  const lanes = f.lanes
    .filter((l) => l.id !== NEXT)
    .map((l) => ({ ...way.lanes.find((x) => x.id === l.id), id: l.id, name: l.name.trim() || l.id, sub: l.sub, color: l.color, inside: l.inside }))
  const laneIds = new Set(lanes.map((l) => l.id))
  const live = new Set(stages.map((s) => s.id))
  const links = f.links
    .map((k) => ({ ...k, source: idOf(k.source), target: idOf(k.target) }))
    .filter((k) => live.has(k.source) && live.has(k.target))
  // The gates: the ones still drawn keep everything but their name; the new ones are born with a passing and a failing result.
  const drawn = new Map((f.gates ?? []).map((g) => [g.id, g]))
  let out: WayDef = {
    ...w,
    lanes,
    phases,
    stages,
    links,
    roles: (w.roles ?? []).map((r) => (laneIds.has(r.lane) ? r : { ...r, lane: lanes[0].id })),
    gates: (w.gates ?? [])
      .filter((g) => drawn.has(g.id) && live.has(g.after))
      .map((g) => {
        const name = drawn.get(g.id)!.name.trim() || g.name
        if (name !== g.name) changed.push(g.id)
        return { ...g, name }
      }),
  }
  out = { ...out, suggested: (out.suggested ?? []).filter((x) => live.has(x) || out.gates!.some((g) => g.id === x)) }
  for (const g of f.gates ?? []) if (!(way.gates ?? []).some((x) => x.id === g.id) && live.has(idOf(g.after))) out = addGate(out, idOf(g.after), g.name.trim() || 'Portão').way
  for (const id of changed) out = confirm(out, id)
  return { way: out, ids }
}

// 21/10: KPIs put on a Way by name — the copilot's (operation `kpi`, or `kpis` in the whole flow) and «Usar os de
// sempre». One with the name of a KPI already there (any case) changes it in place, keeping its id; a new one gets an id
// from its name, up to 8. `since` is kept only on a measured one, and only when that stage exists. `gates` are the gates
// that ask it: each gets the KPI in its `kpis` criterion.
export interface KpiWant {
  name: string
  unit: WayKpi['unit']
  stage: string
  source: WayKpi['source']
  since?: string | null
  gates?: string[]
}
export function upsertKpis(w: WayDef, wants: KpiWant[]): WayDef {
  const stages = new Set(w.stages.map((s) => s.id))
  let kpis = [...(w.kpis ?? [])]
  let gates = [...(w.gates ?? [])]
  for (const k of wants) {
    const name = k.name.replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!name || !stages.has(k.stage)) continue
    const since = k.source === 'measured' && k.since && stages.has(k.since) ? k.since : null
    const at = kpis.findIndex((x) => x.name.toLowerCase() === name.toLowerCase())
    if (at < 0 && kpis.length >= 8) continue
    const id = at >= 0 ? kpis[at].id : slugId(name, kpis.map((x) => x.id))
    const next: WayKpi = { id, name, unit: k.unit, stage: k.stage, source: k.source, since }
    kpis = at >= 0 ? kpis.map((x, i) => (i === at ? next : x)) : [...kpis, next]
    for (const g of k.gates ?? []) {
      gates = gates.map((x) => {
        if (x.id !== g) return x
        const now = (x.criteria ?? []).find((c) => c.kind === 'kpis')
        const ids = now?.kind === 'kpis' ? now.kpis : []
        if (ids.includes(id)) return x
        return { ...x, criteria: [...(x.criteria ?? []).filter((c) => c.kind !== 'kpis'), { kind: 'kpis' as const, kpis: [...ids, id] }] }
      })
    }
  }
  return { ...w, kpis, gates }
}

// «Usar os de sempre»: the starting volume (from the opportunity) and the target (the person's) filled in the first
// stage, the target asked by the first gate; the measured (before and after) in the last stage, going live at the stage
// whose name says production, else the last one. The names are the screen's; one the Way already has stays as it is.
export function usualKpis(w: WayDef, names: { start: string; target: string; measured: string }): WayDef {
  if (!w.stages.length) return w
  const first = w.stages[0].id
  const last = w.stages[w.stages.length - 1].id
  const live = w.stages.find((s) => /produ|go.?live|deploy|implant|release|lan[çc]/i.test(s.name))?.id ?? last
  const gate = (w.gates ?? []).find((g) => g.after === first) ?? (w.gates ?? [])[0]
  const has = new Set((w.kpis ?? []).map((k) => k.name.toLowerCase()))
  const wants: KpiWant[] = [
    { name: names.start, unit: 'per_year', stage: first, source: 'opportunity' },
    { name: names.target, unit: 'percent', stage: first, source: 'person', gates: gate ? [gate.id] : [] },
    { name: names.measured, unit: 'percent', stage: last, source: 'measured', since: live },
  ]
  // Only the missing ones: one already there keeps how the person set it.
  return upsertKpis(w, wants.filter((k) => !has.has(k.name.toLowerCase())))
}
