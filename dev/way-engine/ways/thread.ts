// Spec 2026-10-30 (stage-door, entradas): the thread between stages — where each input of a stage comes from (an output
// of an earlier stage or gate, outside the way, or nowhere) and who receives each output (the stages that take it in and
// the gates that check it). By name: the definition keeps an input as the name of what comes in (the platform's API
// keeps only that), and `outside` says which come from outside. In the flow's order a gate sits after its stage, so an
// output of the gate after stage 3 reaches stage 4 on.
import type { WayDef, WayOutput } from '../murals/way'

export interface Source {
  name: string
  /** stage/gate: an output of that stage or gate; outside: said to come from outside; nowhere: nothing delivers it. */
  kind: 'stage' | 'gate' | 'outside' | 'nowhere'
  /** The stage or gate it comes from, and that output's id. */
  from?: string
  output?: string
  /** Delivered only at or after the stage that receives it. */
  late?: boolean
}
export interface Thread {
  /** Whether the way describes inputs at all (the checks of the thread only apply then). */
  uses: boolean
  inputs: Record<string, Source[]>
  /** An output's id → the stages and gates that receive it, in the flow's order. */
  receivers: Record<string, string[]>
}

interface Made {
  at: number
  by: string
  kind: 'stage' | 'gate'
  output: WayOutput
}

export function threadOf(way: WayDef): Thread {
  const gates = way.gates ?? []
  // where each stage and gate sits in the flow: stage i at 2i, the gate after it at 2i + 1
  const at = new Map<string, number>()
  way.stages.forEach((s, i) => at.set(s.id, 2 * i))
  for (const g of gates) at.set(g.id, (at.get(g.after) ?? 0) + 1)
  const made: Made[] = [
    ...way.stages.flatMap((s) => (s.outputs ?? []).map((output) => ({ at: at.get(s.id)!, by: s.id, kind: 'stage' as const, output }))),
    ...gates.flatMap((g) => (g.outputs ?? []).map((output) => ({ at: at.get(g.id)!, by: g.id, kind: 'gate' as const, output }))),
  ].sort((a, b) => a.at - b.at)
  const inputs: Record<string, Source[]> = {}
  const receivers: Record<string, string[]> = {}
  const receive = (output: string, who: string) => {
    if (!(receivers[output] ??= []).includes(who)) receivers[output].push(who)
  }
  for (const s of way.stages) {
    const here = at.get(s.id)!
    inputs[s.id] = (s.inputs ?? []).map((name): Source => {
      if ((s.outside ?? []).includes(name)) return { name, kind: 'outside' }
      const same = made.filter((m) => m.output.name.trim().toLowerCase() === name.trim().toLowerCase())
      // the nearest earlier one; failing that, the first one (delivered at or after this stage)
      const before = same.filter((m) => m.at < here).at(-1)
      const m = before ?? same[0]
      if (!m) return { name, kind: 'nowhere' }
      receive(m.output.id, s.id)
      return { name, kind: m.kind, from: m.by, output: m.output.id, ...(before ? {} : { late: true }) }
    })
  }
  for (const g of gates) for (const c of g.criteria ?? []) if (c.kind === 'outputs') for (const o of c.outputs) receive(o, g.id)
  for (const k of Object.keys(receivers)) receivers[k].sort((a, b) => (at.get(a) ?? 0) - (at.get(b) ?? 0))
  return { uses: way.stages.some((s) => (s.inputs ?? []).length), inputs, receivers }
}
