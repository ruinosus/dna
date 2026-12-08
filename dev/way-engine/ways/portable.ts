// Fase 111 (prancha X24): a Way of Working as a file, YAML or JSON, the same format both ways. Reading one never goes
// through the model: it is checked here, pure, and each problem says its line. What names nothing (a stage on a lane
// that does not exist, a gate after a stage that does not exist, a repeated id) can be left out; the rest is repaired.
import { isMap, isSeq, LineCounter, parseDocument, stringify } from 'yaml'
import type { WayDef } from '../murals/way'
import { repair } from './edit'

export const FORMAT = 'hubs.way/v1'
// Spec 2026-10-30 (stage-door): the same definition as a public file, without what only the platform uses (a stage's
// copilot and board fields and column, what the copilot suggested, the English names). Both are read.
export const STAGE_DOOR = 'stage-door/v1'
const FORMATS = new Set([FORMAT, STAGE_DOOR])
// DNA (Domain Notation of Anything, ruinosus/dna): the same public file under its owner and its kind — apiVersion and
// kind instead of format, the name in metadata — the rest as stage-door/v1. Read beside the other two.
export const DNA_API = 'github.com/ruinosus/dna/v1'
export const DNA_KIND = 'WayOfWorking'
export const DNA = 'dna'
const isDna = (raw: Obj) => raw.apiVersion === DNA_API && raw.kind === DNA_KIND

export type Problem =
  | { line: number; key: 'syntax'; detail: string }
  | { line: number; key: 'format' }
  | { line: number; key: 'noLanes' }
  | { line: number; key: 'shape'; what: string }
  | { line: number; key: 'duplicate'; what: string; id: string }
  | { line: number; key: 'laneUnknown'; stage: string; lane: string; lanes: string }
  | { line: number; key: 'phaseUnknown'; stage: string; phase: string; phases: string }
  | { line: number; key: 'gateUnknown'; gate: string; after: string }
  | { line: number; key: 'inputUnknown'; stage: string; from: string }

export interface Read {
  name: string
  // What can be imported: everything, or what is left without the problems that can be left out.
  def?: WayDef
  problems: Problem[]
  // A problem nothing can be left out of (the file does not read, is not a Way, has no lane).
  fatal: boolean
  summary: { lanes: number; phases: number; stages: number; gates: number; outputs: number }
}

// The file: its format, its name, then the definition as the API keeps it (without the English names, kept apart).
export function exportWay(name: string, def: WayDef, as: 'yaml' | 'json', format: typeof FORMAT | typeof STAGE_DOOR | typeof DNA = FORMAT): string {
  const { en: _en, ...rest } = def // eslint-disable-line @typescript-eslint/no-unused-vars -- left out on purpose
  const own = format === FORMAT ? rest : publicOf(rest)
  const file = format === DNA ? { apiVersion: DNA_API, kind: DNA_KIND, metadata: { name }, ...own } : { format, name, ...own }
  return as === 'json' ? JSON.stringify(file, null, 2) + '\n' : stringify(file, { lineWidth: 0 })
}

/** The definition without what only the platform uses, and with nothing empty (left out, a field reads the same). */
function publicOf(def: Omit<WayDef, 'en'>): Omit<WayDef, 'en'> {
  const { suggested: _s, ...rest } = def // eslint-disable-line @typescript-eslint/no-unused-vars -- left out on purpose
  // an input back as the output it names (`from`), a thing from outside (`name`), or the text it was
  const ids = outputIds(rest as WayDef)
  return compact({
    ...rest,
    stages: rest.stages.map(({ copilot: _c, fields: _f, col: _o, outside, ...s }) => ({ ...s, inputs: (s.inputs ?? []).map((n) => (outside?.includes(n) ? { name: n } : ids.has(n) ? { from: ids.get(n) } : n)) })), // eslint-disable-line @typescript-eslint/no-unused-vars -- left out on purpose
  }) as Omit<WayDef, 'en'>
}
// An output's name to its id, the stages' and the gates' (the first one with that name).
function outputIds(w: WayDef): Map<string, string> {
  const m = new Map<string, string>()
  for (const o of [...w.stages.flatMap((s) => s.outputs ?? []), ...(w.gates ?? []).flatMap((g) => g.outputs ?? [])]) if (!m.has(o.name)) m.set(o.name, o.id)
  return m
}
const compact = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(compact)
    : isObj(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, compact(x)]).filter(([, x]) => x != null && x !== '' && !(Array.isArray(x) && !x.length)))
      : v

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function readWay(text: string): Read {
  const lines = new LineCounter()
  const doc = parseDocument(text, { lineCounter: lines, prettyErrors: false })
  const at = (path: (string | number)[]) => {
    const node = doc.getIn(path, true) as { range?: [number, number, number] } | undefined
    return node?.range ? lines.linePos(node.range[0]).line : 1
  }
  const empty = { lanes: 0, phases: 0, stages: 0, gates: 0, outputs: 0 }
  if (doc.errors.length) {
    const e = doc.errors[0]
    return { name: '', problems: [{ line: lines.linePos(e.pos[0]).line, key: 'syntax', detail: e.code }], fatal: true, summary: empty }
  }
  const raw = doc.toJS() as unknown
  if (!isObj(raw) || !(FORMATS.has(String(raw.format)) || isDna(raw)) || !isMap(doc.contents)) return { name: '', problems: [{ line: at([isObj(raw) && 'apiVersion' in raw ? 'apiVersion' : 'format']), key: 'format' }], fatal: true, summary: empty }
  const problems: Problem[] = []
  const list = (k: string): Obj[] => {
    const v = raw[k]
    if (v == null) return []
    if (!Array.isArray(v) || !isSeq(doc.getIn([k], true))) {
      problems.push({ line: at([k]), key: 'shape', what: k })
      return []
    }
    return v.map((x, i) => {
      if (isObj(x) && str(x.id)) return x
      problems.push({ line: at([k, i]), key: 'shape', what: `${k}[${i}]` })
      return undefined
    }).filter((x): x is Obj => !!x)
  }
  const lanes = list('lanes')
  const phases = list('phases')
  const stages = list('stages')
  const gates = list('gates')
  if (!lanes.length) return { name: str(raw.name), problems: [...problems, { line: at(['lanes']), key: 'noLanes' }], fatal: true, summary: empty }
  // A repeated id: the later one is left out.
  const once = (k: string, xs: Obj[]) => {
    const seen = new Set<string>()
    return xs.filter((x) => {
      const id = str(x.id)
      if (!seen.has(id)) {
        seen.add(id)
        return true
      }
      problems.push({ line: at([k, (raw[k] as Obj[]).indexOf(x), 'id']), key: 'duplicate', what: k, id })
      return false
    })
  }
  const keptLanes = once('lanes', lanes)
  const keptPhases = once('phases', phases)
  const laneIds = new Set(keptLanes.map((l) => str(l.id)))
  const phaseIds = new Set(keptPhases.map((p) => str(p.id)))
  const keptStages = once('stages', stages).filter((s) => {
    const i = (raw.stages as Obj[]).indexOf(s)
    if (!laneIds.has(str(s.lane))) {
      problems.push({ line: at(['stages', i, 'lane']), key: 'laneUnknown', stage: str(s.id), lane: str(s.lane), lanes: [...laneIds].join(', ') })
      return false
    }
    if (keptPhases.length && !phaseIds.has(str(s.phase))) {
      problems.push({ line: at(['stages', i, 'phase']), key: 'phaseUnknown', stage: str(s.id), phase: str(s.phase), phases: [...phaseIds].join(', ') })
      return false
    }
    return true
  })
  // Spec 2026-10-30 (stage-door, entradas): an input is a text, an output by its id (`from`) or a thing from outside
  // (`name`); the definition keeps names (`inputs`) and which come from outside (`outside`).
  const named = new Map([...stages, ...gates].flatMap((x) => (Array.isArray(x.outputs) ? x.outputs : [])).filter(isObj).map((o) => [str(o.id), str(o.name)]))
  const readStages = keptStages.map((s) => {
    if (!Array.isArray(s.inputs)) return s
    const i = (raw.stages as Obj[]).indexOf(s)
    const inputs: string[] = []
    const outside: string[] = []
    s.inputs.forEach((x, k) => {
      if (typeof x === 'string' && x.trim()) inputs.push(x.trim())
      else if (isObj(x) && str(x.from)) {
        const n = named.get(str(x.from))
        if (n) inputs.push(n)
        else problems.push({ line: at(['stages', i, 'inputs', k]), key: 'inputUnknown', stage: str(s.id), from: str(x.from) })
      } else if (isObj(x) && str(x.name)) {
        inputs.push(str(x.name))
        outside.push(str(x.name))
      } else problems.push({ line: at(['stages', i, 'inputs', k]), key: 'shape', what: `stages[${i}].inputs[${k}]` })
    })
    return { ...s, inputs, ...(outside.length ? { outside } : {}) }
  })
  const stageIds = new Set(keptStages.map((s) => str(s.id)))
  const keptGates = once('gates', gates).filter((g) => {
    if (stageIds.has(str(g.after))) return true
    problems.push({ line: at(['gates', (raw.gates as Obj[]).indexOf(g), 'after']), key: 'gateUnknown', gate: str(g.id), after: str(g.after) })
    return false
  })
  const { format: _f, name: _n, apiVersion: _a, kind: _k, metadata: _m, ...given } = raw // eslint-disable-line @typescript-eslint/no-unused-vars -- the file's own keys
  const def = repair({
    ...(given as unknown as WayDef),
    lanes: keptLanes as unknown as WayDef['lanes'],
    phases: keptPhases as unknown as WayDef['phases'],
    stages: readStages as unknown as WayDef['stages'],
    gates: keptGates.map((g) => ({ ...g, results: g.results ?? [] })) as unknown as WayDef['gates'],
    en: {},
  })
  const summary = {
    lanes: def.lanes.length,
    phases: def.phases.length,
    stages: def.stages.length,
    gates: (def.gates ?? []).length,
    outputs: def.stages.reduce((n, s) => n + (s.outputs ?? []).length, 0),
  }
  return { name: str(raw.name ?? (isObj(raw.metadata) ? raw.metadata.name : '')), def, problems, fatal: false, summary }
}
