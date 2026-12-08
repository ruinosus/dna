// Spec 2026-10-30 (stage-door): a Way of Working as a workbook — Summary, Stages, Gates, Roles (RACI), Outputs, KPIs
// and a gate Checklist for the meeting — as sheets of rows (xlsx.ts writes them; fromSheets.ts reads them back). Every
// sheet that comes back carries the ids in a column, so what the person renames stays the same thing.
import type { LaneColor } from '../murals/api'
import { agreementWho, approvalsOf, approvesWhen, type WayCriterion, type WayDef } from '../murals/way'
import { reviewWay } from './review'
import { threadOf } from './thread'

export interface Cell {
  v: string | number
  bold?: boolean
  /** A background, as RRGGBB. */
  fill?: string
  color?: string
  center?: boolean
  wrap?: boolean
}
export type Value = string | number | Cell
export interface Sheet {
  /** Which sheet it is, the same in any language (fromSheets reads by it). */
  key: 'summary' | 'stages' | 'gates' | 'roles' | 'outputs' | 'kpis' | 'checklist' | 'thread' | 'rituals' | 'agreements'
  name: string
  columns: { title: string; width: number }[]
  rows: Value[][]
  /** The first row is a header: frozen, with a filter. */
  header: boolean
}
export type Lang = 'en' | 'pt'

// The lanes' colours, light enough to read on (the platform's names).
export const LANE_FILLS: Record<LaneColor, string> = { prod: 'DCE6FF', tech: 'DDF3E6', qa: 'FFE9D1', forge: 'ECE0FF', slate: 'E8EAED', coral: 'FFE0DA' }
const ORDER: LaneColor[] = ['prod', 'tech', 'qa', 'forge', 'slate', 'coral']

const WORDS = {
  en: {
    summary: 'Summary', stages: 'Stages', gates: 'Gates', roles: 'Roles (RACI)', outputs: 'Outputs', kpis: 'KPIs', checklist: 'Gate checklist',
    way: 'Way of working', phases: 'Phases', nStages: 'Stages', nGates: 'Gates', nRoles: 'Roles', look: 'To look at', none: 'Nothing to look at',
    raci: 'R leads (the stage’s lane) · C takes part · A approves the gate after it',
    id: 'id', order: '#', phase: 'Phase', stage: 'Stage', lane: 'Led by', roles2: 'Take part', question: 'Key question', inputs: 'Comes in', delivers: 'Delivers',
    activities: 'Activities', where: 'Where', wip: 'Limit', gate: 'Gate', after: 'After', approver: 'Approves', when: 'When', ifWord: 'if', okOf: (r: string, when: string) => `Ok from ${r}, if ${when} (n/a when not)`, criteria: 'Criteria', onFail: 'If it fails', results: 'Results',
    role: 'Role', name: 'Name', output: 'Output', description: 'Description', by: 'By', kpi: 'KPI', unit: 'Unit', source: 'Source', since: 'Since',
    check: 'What must be ready', ok: 'OK?', note: 'Note', who: 'Who confirms', yes: 'yes',
    outputsOf: (n: string) => `Outputs: ${n}`, activitiesOf: (s: string) => `Activities of «${s}» done`, subitems: (n: number, r: string) => `At least ${n} sub-items «${r}»`, kpisOf: (n: string) => `KPIs: ${n}`,
    metrics: 'Metrics', gateOut: 'What comes out', thread: 'Thread', fromCol: 'From', toCol: 'To', outsideWord: 'from outside', nobody: 'nobody',
    rituals: 'Rituals', agreements: 'Agreements', ritual: 'Ritual', cadence: 'Cadence', serves: 'Serves', agreement: 'Agreement', binds: 'Who keeps it', why: 'Why', howChecked: 'How it is checked', all: 'everyone',
    units: { per_year: 'per year', percent: '%', hours: 'hours', days: 'days' } as Record<string, string>,
  },
  pt: {
    summary: 'Resumo', stages: 'Etapas', gates: 'Gates', roles: 'Papéis (RACI)', outputs: 'Entregas', kpis: 'KPIs', checklist: 'Checklist de gate',
    way: 'Jeito de trabalhar', phases: 'Fases', nStages: 'Etapas', nGates: 'Gates', nRoles: 'Papéis', look: 'Para olhar', none: 'Nada para olhar',
    raci: 'R lidera (a raia da etapa) · C participa · A aprova o gate depois dela',
    id: 'id', order: '#', phase: 'Fase', stage: 'Etapa', lane: 'Lidera', roles2: 'Participam', question: 'Pergunta-chave', inputs: 'Entra', delivers: 'Entrega',
    activities: 'Atividades', where: 'Onde', wip: 'Limite', gate: 'Gate', after: 'Depois de', approver: 'Quem aprova', when: 'Quando', ifWord: 'se', okOf: (r: string, when: string) => `Ok de ${r}, se ${when} (n.a. quando não for)`, criteria: 'Critérios', onFail: 'Se não passar', results: 'Resultados',
    role: 'Papel', name: 'Nome', output: 'Entrega', description: 'Descrição', by: 'Por', kpi: 'KPI', unit: 'Unidade', source: 'Fonte', since: 'Desde',
    check: 'O que precisa estar pronto', ok: 'OK?', note: 'Nota', who: 'Quem confirma', yes: 'sim',
    outputsOf: (n: string) => `Entregas: ${n}`, activitiesOf: (s: string) => `Atividades de «${s}» feitas`, subitems: (n: number, r: string) => `Pelo menos ${n} subitens «${r}»`, kpisOf: (n: string) => `KPIs: ${n}`,
    metrics: 'Métricas', gateOut: 'O que sai', thread: 'Fio', fromCol: 'De', toCol: 'Para', outsideWord: 'de fora', nobody: 'ninguém',
    rituals: 'Rituais', agreements: 'Acordos', ritual: 'Ritual', cadence: 'Cadência', serves: 'Serve a', agreement: 'Acordo', binds: 'Quem cumpre', why: 'Por quê', howChecked: 'Como se confere', all: 'todos',
    units: { per_year: 'por ano', percent: '%', hours: 'horas', days: 'dias' } as Record<string, string>,
  },
}
export const SHEET_WORDS = WORDS

const HEAD: Partial<Cell> = { bold: true, fill: 'E8EEF7' }
const head = (titles: string[]) => titles.map((t) => ({ v: t, ...HEAD }))
const list = (xs: (string | undefined)[] | undefined) => (xs ?? []).filter(Boolean).join('; ')

export function workbookOf(name: string, way: WayDef, lang: Lang = 'pt'): Sheet[] {
  const w = WORDS[lang]
  const fill = (lane: string) => {
    const i = way.lanes.findIndex((l) => l.id === lane)
    const l = way.lanes[i]
    return l ? LANE_FILLS[l.color ?? ORDER[i % ORDER.length]] : undefined
  }
  const laneName = (id: string) => way.lanes.find((l) => l.id === id)?.name ?? id
  const phaseName = (id: string) => way.phases.find((p) => p.id === id)?.name ?? id
  const stageName = (id?: string | null) => (id ? (way.stages.find((s) => s.id === id)?.name ?? id) : '')
  const outputName = (id: string) => way.stages.flatMap((s) => s.outputs ?? []).find((o) => o.id === id)?.name ?? id
  const kpiName = (id: string) => (way.kpis ?? []).find((k) => k.id === id)?.name ?? id
  // a role by its acronym, as people say it (the definition keeps its id)
  const acronym = (id?: string | null) => (id ? ((way.roles ?? []).find((r) => r.id === id)?.acronym ?? id) : '')
  const criterion = (c: WayCriterion) =>
    c.kind === 'outputs' ? w.outputsOf(c.outputs.map(outputName).join(', ')) : c.kind === 'activities' ? w.activitiesOf(stageName(c.stage)) : c.kind === 'subitems' ? w.subitems(c.min, c.result) : w.kpisOf(c.kpis.map(kpiName).join(', '))
  const gates = way.gates ?? []
  const roles = way.roles ?? []
  const looks = reviewWay(way)
  // where each input comes from, said after it: «Hipótese registrada (Ideia)», «Pesquisa (de fora)»
  const thread = threadOf(way)
  const placeName = (id?: string) => way.stages.find((s) => s.id === id)?.name ?? gates.find((g) => g.id === id)?.name ?? ''
  const cameFrom = (stage: string) =>
    (thread.inputs[stage] ?? []).map((x) => (x.kind === 'outside' ? `${x.name} (${w.outsideWord})` : x.from ? `${x.name} (${placeName(x.from)})` : x.name))

  const summary: Sheet = {
    key: 'summary', name: w.summary, header: false,
    columns: [{ title: '', width: 26 }, { title: '', width: 90 }],
    rows: [
      [{ v: w.way, bold: true }, { v: name, bold: true }],
      [w.phases, way.phases.map((p) => p.name).join(' → ')],
      [w.nStages, way.stages.length],
      [w.nGates, gates.length],
      [w.nRoles, roles.map((r) => r.acronym).join(', ')],
      [],
      [{ v: w.look, bold: true }, looks.length ? '' : w.none],
      ...looks.map((l) => ['', { v: l[lang], wrap: true }] as Value[]),
    ],
  }
  const stages: Sheet = {
    key: 'stages', name: w.stages, header: true,
    columns: [{ title: w.order, width: 5 }, { title: w.id, width: 14 }, { title: w.phase, width: 14 }, { title: w.stage, width: 22 }, { title: w.lane, width: 16 }, { title: w.roles2, width: 16 },
      { title: w.question, width: 32 }, { title: w.inputs, width: 30 }, { title: w.delivers, width: 34 }, { title: w.metrics, width: 30 }, { title: w.activities, width: 30 }, { title: w.where, width: 10 }, { title: w.wip, width: 8 }, { title: w.description, width: 40 }],
    rows: [],
  }
  stages.rows = [head(stages.columns.map((c) => c.title)), ...way.stages.map((s, i) => [
    i + 1, s.id, phaseName(s.phase), { v: s.name, bold: true }, { v: laneName(s.lane), fill: fill(s.lane) }, (s.roles ?? []).map(acronym).join(', '),
    { v: s.question ?? '', wrap: true }, { v: list(cameFrom(s.id)), wrap: true }, { v: list((s.outputs ?? []).map((o) => o.name)), wrap: true }, { v: list(s.metrics), wrap: true },
    { v: list((s.activities ?? []).map((a) => a.name)), wrap: true }, s.where ?? '', s.wip ?? '', { v: s.description ?? '', wrap: true },
  ] as Value[])]
  // Spec 2026-11-02 (aprovações no gate): a row per approval; the «When» column only when some approval has a condition
  const conditional = gates.some((g) => approvalsOf(g).some((a) => a.when))
  const gateSheet: Sheet = {
    key: 'gates', name: w.gates, header: true,
    columns: [{ title: w.id, width: 16 }, { title: w.gate, width: 26 }, { title: w.after, width: 20 }, { title: w.approver, width: 12 }, ...(conditional ? [{ title: w.when, width: 28 }] : []), { title: w.criteria, width: 46 }, { title: w.onFail, width: 20 }, { title: w.gateOut, width: 34 }, { title: w.metrics, width: 30 }, { title: w.results, width: 20 }],
    rows: [],
  }
  gateSheet.rows = [head(gateSheet.columns.map((c) => c.title)), ...gates.flatMap((g) => {
    const [first, ...more] = approvalsOf(g).length ? approvalsOf(g) : [undefined]
    const when = (a?: { when?: string }) => (conditional ? [a?.when ?? ''] : [])
    return [
      [
        g.id, { v: g.name, bold: true }, stageName(g.after), acronym(first?.by), ...when(first), { v: (g.criteria ?? []).map(criterion).join('\n'), wrap: true }, stageName(g.on_fail),
        { v: list((g.outputs ?? []).map((o) => o.name)), wrap: true }, { v: list(g.metrics), wrap: true }, g.results.map((r) => r.label).join(' / '),
      ] as Value[],
      ...more.map((a) => [g.id, '', '', acronym(a!.by), ...when(a), '', '', '', '', ''] as Value[]),
    ]
  })]
  // RACI: R the roles of the stage's lane that take part, C the others that take part, A who approves the gate after it.
  const mark = (role: (typeof roles)[number], s: WayDef['stages'][number]) => {
    const marks: string[] = []
    if ((s.roles ?? []).includes(role.id)) marks.push(role.lane === s.lane ? 'R' : 'C')
    for (const g of gates.filter((x) => x.after === s.id)) {
      const when = approvesWhen(g, role.id)
      if (when !== undefined) marks.push(when ? `A (${w.ifWord} ${when})` : 'A')
    }
    return marks.join('/')
  }
  const raci: Sheet = {
    key: 'roles', name: w.roles, header: true,
    columns: [{ title: w.role, width: 10 }, { title: w.name, width: 22 }, { title: w.lane, width: 16 }, ...way.stages.map((s) => ({ title: s.name, width: Math.max(9, Math.min(18, s.name.length + 2)) }))],
    rows: [],
  }
  raci.rows = [
    head(raci.columns.map((c) => c.title)),
    ...roles.map((r) => [{ v: r.acronym, bold: true }, r.name ?? '', { v: laneName(r.lane), fill: fill(r.lane) }, ...way.stages.map((s) => ({ v: mark(r, s), center: true, bold: true }))] as Value[]),
    [],
    [{ v: w.raci, color: '6B6B6B' }],
  ]
  const outputs: Sheet = {
    key: 'outputs', name: w.outputs, header: true,
    columns: [{ title: w.stage, width: 20 }, { title: w.id, width: 14 }, { title: w.output, width: 32 }, { title: w.description, width: 40 }, { title: w.by, width: 10 }, { title: w.kpi, width: 8 }],
    rows: [],
  }
  outputs.rows = [head(outputs.columns.map((c) => c.title)), ...way.stages.flatMap((s) => (s.outputs ?? []).map((o) => [stageName(s.id), o.id, { v: o.name, bold: true }, { v: o.description ?? '', wrap: true }, acronym(o.by), o.kpi ? w.yes : ''] as Value[]))]
  const kpis: Sheet = {
    key: 'kpis', name: w.kpis, header: true,
    columns: [{ title: w.id, width: 14 }, { title: w.name, width: 30 }, { title: w.unit, width: 12 }, { title: w.stage, width: 20 }, { title: w.source, width: 14 }, { title: w.since, width: 20 }],
    rows: [],
  }
  kpis.rows = [head(kpis.columns.map((c) => c.title)), ...(way.kpis ?? []).map((k) => [k.id, { v: k.name, bold: true }, w.units[k.unit] ?? k.unit, stageName(k.stage), k.source, stageName(k.since)] as Value[])]
  // The checklist for the meeting: each gate, what must be ready (one line each), who confirms, and room to mark it.
  const checklist: Sheet = {
    key: 'checklist', name: w.checklist, header: true,
    columns: [{ title: w.gate, width: 26 }, { title: w.check, width: 48 }, { title: w.who, width: 14 }, { title: w.ok, width: 8 }, { title: w.note, width: 36 }],
    rows: [],
  }
  checklist.rows = [head(checklist.columns.map((c) => c.title))]
  for (const g of gates) {
    const items = (g.criteria ?? []).flatMap((c) => (c.kind === 'outputs' ? c.outputs.map((o) => outputName(o)) : [criterion(c)]))
    const always = approvalsOf(g).filter((a) => !a.when).map((a) => acronym(a.by)).join(', ')
    checklist.rows.push(...(items.length ? items : ['—']).map((t, i) => [i === 0 ? { v: g.name, bold: true } : '', `☐ ${t}`, always, '', ''] as Value[]))
    for (const a of approvalsOf(g).filter((x) => x.when)) checklist.rows.push(['', `☐ ${w.okOf(acronym(a.by), a.when!)}`, acronym(a.by), '', ''] as Value[])
  }
  // The thread (SIPOC): each output, who delivers it and who receives it; what comes from outside, and from nowhere.
  const fio: Sheet = {
    key: 'thread', name: w.thread, header: true,
    columns: [{ title: w.fromCol, width: 26 }, { title: w.output, width: 34 }, { title: w.toCol, width: 40 }],
    rows: [],
  }
  const made = [...way.stages.flatMap((s) => [...(s.outputs ?? []).map((o) => [s.id, o] as const), ...gates.filter((g) => g.after === s.id).flatMap((g) => (g.outputs ?? []).map((o) => [g.id, o] as const))])]
  fio.rows = [
    head(fio.columns.map((c) => c.title)),
    ...made.map(([by, o]) => [placeName(by), { v: o.name, bold: true }, { v: list((thread.receivers[o.id] ?? []).map(placeName)) || `(${w.nobody})`, wrap: true }] as Value[]),
    ...way.stages.flatMap((s) => (thread.inputs[s.id] ?? []).filter((x) => x.kind === 'outside' || x.kind === 'nowhere').map((x) => [`(${x.kind === 'outside' ? w.outsideWord : w.nobody})`, { v: x.name, bold: true }, s.name] as Value[])),
  ]
  // Rituals and agreements, when the way has them: read-only sheets (the workbook back leaves them as they are).
  const who = (ids: string[]) => (ids.length ? ids.map((x) => (x === 'all' ? w.all : acronym(x))).join(', ') : '')
  const ritualSheet: Sheet = {
    key: 'rituals', name: w.rituals, header: true,
    columns: [{ title: w.id, width: 14 }, { title: w.ritual, width: 24 }, { title: w.cadence, width: 18 }, { title: w.roles2, width: 16 }, { title: w.question, width: 34 }, { title: w.inputs, width: 30 }, { title: w.delivers, width: 30 }, { title: w.serves, width: 22 }],
    rows: [],
  }
  ritualSheet.rows = [head(ritualSheet.columns.map((c) => c.title)), ...(way.rituals ?? []).map((r) => [
    r.id, { v: r.name, bold: true }, r.cadence ?? '', who(r.who ?? []), { v: r.question ?? '', wrap: true }, { v: list(r.inputs), wrap: true }, { v: list(r.outputs), wrap: true },
    r.gate ? placeName(r.gate) : stageName(r.stage),
  ] as Value[])]
  const agreementSheet: Sheet = {
    key: 'agreements', name: w.agreements, header: true,
    columns: [{ title: w.id, width: 14 }, { title: w.agreement, width: 52 }, { title: w.binds, width: 18 }, { title: w.why, width: 40 }, { title: w.howChecked, width: 36 }],
    rows: [],
  }
  agreementSheet.rows = [head(agreementSheet.columns.map((c) => c.title)), ...(way.agreements ?? []).map((a) => [
    a.id, { v: a.text, bold: true, wrap: true }, who(agreementWho(a)), { v: a.why ?? '', wrap: true }, { v: a.check ?? '', wrap: true },
  ] as Value[])]
  return [summary, stages, gateSheet, raci, outputs, kpis, ...((way.rituals ?? []).length ? [ritualSheet] : []), ...((way.agreements ?? []).length ? [agreementSheet] : []), checklist, fio]
}
