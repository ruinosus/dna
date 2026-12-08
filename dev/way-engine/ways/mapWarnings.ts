// Fase 103 (prancha X7): what the map warns about while a Way of Working is drawn — the stages that produce nothing
// yet (as one line, pointing to the first; the last stage often produces nothing of its own) and no gate at all.
// Fase 104: `outputs`, what the copilot's answers already said a step delivers (they wait beside the map).
// Fase 111 (X25): also a gate nobody approves yet (`approvers`, by the gate's step, wait beside the map too) and a lane
// with no stage — what the map checks by code and the copilot turns into questions.
// Finding 18: and a phase with no deliverable, and no stage that measures the result (a written rule the copilot skipped).
import type { Flow } from '../murals/api'
import { order } from '../murals/flow'
import type { T, Warning } from '../murals/flowWarnings'
import { approvalsOf, NEXT, type WayDef } from '../murals/way'

// A stage whose name says it measures the result (pt-BR and en).
export const MEASURE = /\b(medir|medi[çc][ãa]o|medida|resultado|meta|measur\w*|outcome|kpi)\b/i

export function wayWarnings(t: T, base: WayDef, outputs: Record<string, string[]> = {}, approvers: Record<string, unknown> = {}) {
  return (f: Flow): Warning[] => {
    const steps = order(f).filter((s) => s.id !== NEXT)
    const empty = steps.slice(0, -1).filter((s) => {
      const stage = base.stages.find((x) => x.id === s.id)
      if (outputs[s.id]?.length) return false
      return !stage || (!(stage.outputs ?? []).length && !stage.optional)
    })
    const out: Warning[] = []
    if (empty.length)
      out.push({ key: 'outputs', text: t('ways.blank.noOutputs', { count: empty.length, name: empty[0].title.join(' ') }), pick: { kind: 'step', id: empty[0].id } })
    if (steps.length && !(f.gates ?? []).length) out.push({ key: 'gates', text: t('ways.blank.noGate') })
    const loose = (f.gates ?? []).filter((g) => !approvers[g.after] && !approvalsOf((base.gates ?? []).find((x) => x.after === g.after) ?? {}).length)
    if (loose.length) out.push({ key: 'approver', text: t('ways.blank.noApprover', { count: loose.length, name: loose[0].name }) })
    // Finding 18: a phase is a milestone — none of its stages delivers anything and no gate closes it (often a phase that
    // is an environment).
    const delivers = (id: string) => !!outputs[id]?.length || !!(base.stages.find((x) => x.id === id)?.outputs ?? []).length
    const hollow = f.phases.filter((p) => {
      const inside = steps.filter((s) => s.col >= p.start && s.col <= p.end)
      return p.id !== NEXT && inside.length && !inside.some((s) => delivers(s.id) || (f.gates ?? []).some((g) => g.after === s.id))
    })
    if (f.phases.length > 1 && hollow.length)
      out.push({ key: 'phase', text: t('ways.blank.hollowPhase', { count: hollow.length, name: hollow[0].name }), pick: { kind: 'phase', id: hollow[0].id } })
    // Finding 18: the flow closes in a stage that measures what it delivers (a target and how it is measured): one whose
    // name says so, or one with an output marked as a KPI. Only on a flow of 3 stages or more.
    const measures = (s: { id: string; title: string[] }) =>
      MEASURE.test(s.title.join(' ')) || (base.stages.find((x) => x.id === s.id)?.outputs ?? []).some((o) => o.kpi)
    if (steps.length >= 3 && !steps.some(measures)) out.push({ key: 'measure', text: t('ways.blank.noMeasure') })
    const idle = f.lanes.filter((l) => l.id !== NEXT && !steps.some((s) => s.lane === l.id))
    if (steps.length && idle.length) out.push({ key: 'lane', text: t('ways.blank.emptyLane', { count: idle.length, name: idle[0].name }) })
    return out
  }
}
