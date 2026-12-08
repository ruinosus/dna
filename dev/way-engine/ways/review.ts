// Spec 2026-10-30 (stage-door): what does not hold in a Way of Working, read from the definition itself — the same
// rules the map checks while it is drawn (mapWarnings.ts: a stage that delivers nothing, no gate, a gate nobody
// approves, a phase with no deliverable, no stage that measures, a lane with no stage) and the ones the drawing skill
// points out by reading (a role that is a person, a ritual or an environment made a stage or a phase, a gate with no
// criteria). Pure: the stage-door's build and map show these as «Para olhar»; each says where and why, in en and pt.
import { MEASURE } from './mapWarnings'
import { threadOf } from './thread'
import { agreementWho, approvalsOf, type WayDef } from '../murals/way'

export interface Look {
  key: 'outputs' | 'noGate' | 'approver' | 'criteria' | 'phase' | 'environment' | 'measure' | 'lane' | 'person' | 'ritual' | 'unknownApprover' | 'idleRole' | 'inputNowhere' | 'lateInput' | 'unusedOutput' | 'gateNoOutputs' | 'ritualNoOutputs' | 'ritualNobody' | 'agreementNobody'
  /** What it is about: a stage, a gate, a phase, a lane, a role or an output id. */
  at?: { stage?: string; gate?: string; phase?: string; lane?: string; role?: string; output?: string; ritual?: string; agreement?: string }
  en: string
  pt: string
}

// An environment or a system is where a stage happens, never a phase.
const ENVIRONMENT = /^(dev|desenvolvimento|qa|hml|homolog(a[çc][ãa]o)?|staging|stage|uat|prd|prod|produ[çc][ãa]o|production|sandbox)$/i
// A ritual has a cadence and stays out of the flow.
const RITUAL = /(^|\s)(daily|dailies|planning|planejamento|refinement|refinamento|grooming|retro|retrospectiva|retrospective|sprint review|review da sprint|stand-?up)(\s|$)/i
// A role's name that reads as a person's: two or three capitalised words and none of the words of a function.
const FUNCTION = /(^|\s)(owner|lead|leader|manager|master|analyst|engineer|developer|designer|tester|architect|director|head|coordinator|specialist|team|squad|gerente|l[ií]der|analista|engenheir[oa]|desenvolvedor[a]?|arquitet[oa]|diretor[a]?|coordenador[a]?|especialista|time|equipe|comit[êe]|qualidade|produto|neg[óo]cio|dono|respons[áa]vel)(\s|$)/i
const PERSON = /^[A-ZÀ-Ý][a-zà-ÿ]+(\s+(da|de|do|dos|das|e)?\s*[A-ZÀ-Ý][a-zà-ÿ]+){1,2}$/

export function reviewWay(way: WayDef): Look[] {
  const out: Look[] = []
  const stages = way.stages
  const gates = way.gates ?? []
  const roles = way.roles ?? []
  const name = (id: string) => stages.find((s) => s.id === id)?.name ?? id
  // a stage that delivers nothing (the last one and an optional one aside)
  for (const s of stages.slice(0, -1)) {
    if ((s.outputs ?? []).length || s.optional) continue
    out.push({ key: 'outputs', at: { stage: s.id }, en: `«${s.name}» delivers nothing: what comes out of it?`, pt: `«${s.name}» não entrega nada: o que sai dela?` })
  }
  if (stages.length > 1 && !gates.length) out.push({ key: 'noGate', en: 'No gate: where does someone decide the work goes on?', pt: 'Nenhum gate: onde alguém decide que o trabalho segue?' })
  // the definition keeps a role's id; a hand-written file may say its acronym
  const acronyms = new Set(roles.map((r) => r.acronym.toLowerCase()).concat(roles.map((r) => r.id.toLowerCase())))
  const isRole = (r: (typeof roles)[number], x?: string | null) => !!x && (x === r.id || x.toLowerCase() === r.acronym.toLowerCase())
  for (const g of gates) {
    const by = approvalsOf(g).map((a) => a.by)
    if (!by.length) out.push({ key: 'approver', at: { gate: g.id }, en: `Nobody approves the gate «${g.name}»`, pt: `Ninguém aprova o gate «${g.name}»` })
    else for (const x of by.filter((x) => roles.length && !acronyms.has(x.toLowerCase()))) out.push({ key: 'unknownApprover', at: { gate: g.id }, en: `The gate «${g.name}» is approved by «${x}», which is not one of the roles`, pt: `O gate «${g.name}» é aprovado por «${x}», que não é um dos papéis` })
    if (!(g.criteria ?? []).length) out.push({ key: 'criteria', at: { gate: g.id }, en: `The gate «${g.name}» (after «${name(g.after)}») says nothing about what must be ready`, pt: `O gate «${g.name}» (depois de «${name(g.after)}») não diz o que precisa estar pronto` })
  }
  for (const p of way.phases) {
    if (ENVIRONMENT.test(p.name.trim()) || ENVIRONMENT.test(p.id)) {
      out.push({ key: 'environment', at: { phase: p.id }, en: `The phase «${p.name}» is an environment: it is where stages happen (their «where»), not a milestone`, pt: `A fase «${p.name}» é um ambiente: é onde as etapas acontecem («onde»), não um marco` })
      continue
    }
    const inside = stages.filter((s) => s.phase === p.id)
    if (way.phases.length > 1 && inside.length && !inside.some((s) => (s.outputs ?? []).length || gates.some((g) => g.after === s.id)))
      out.push({ key: 'phase', at: { phase: p.id }, en: `The phase «${p.name}» has no deliverable and no gate closes it`, pt: `A fase «${p.name}» não tem entrega e nenhum gate a fecha` })
  }
  if (stages.length >= 3 && !stages.some((s) => MEASURE.test(s.name) || (s.outputs ?? []).some((o) => o.kpi)))
    out.push({ key: 'measure', en: 'No stage measures the result: what number shows it worked, and where is it measured?', pt: 'Nenhuma etapa mede o resultado: que número mostra que deu certo, e onde se mede?' })
  for (const s of stages) {
    if (RITUAL.test(s.name)) out.push({ key: 'ritual', at: { stage: s.id }, en: `«${s.name}» is a ritual (it has a cadence): it stays out of the flow, under rituals`, pt: `«${s.name}» é um ritual (tem cadência): fica fora do fluxo, em rituals` })
  }
  for (const l of way.lanes) {
    if (stages.length && !stages.some((s) => s.lane === l.id)) out.push({ key: 'lane', at: { lane: l.id }, en: `No stage is led by «${l.name}»`, pt: `Nenhuma etapa é liderada por «${l.name}»` })
  }
  for (const r of roles) {
    const n = (r.name ?? '').trim()
    if (n && PERSON.test(n) && !FUNCTION.test(n)) out.push({ key: 'person', at: { role: r.id }, en: `«${n}» reads as a person: a role is a function (who does it is a lane's «sub»)`, pt: `«${n}» parece uma pessoa: papel é uma função (quem faz fica no «sub» da raia)` })
    const takesPart = stages.some((s) => (s.roles ?? []).some((x) => isRole(r, x))) || gates.some((g) => approvalsOf(g).some((a) => isRole(r, a.by))) || (way.rituals ?? []).some((x) => (x.who ?? []).some((y) => isRole(r, y)))
    if (stages.length && !takesPart) out.push({ key: 'idleRole', at: { role: r.id }, en: `The role «${r.acronym}» takes part in no stage and approves no gate`, pt: `O papel «${r.acronym}» não participa de nenhuma etapa nem aprova gate` })
  }
  // rituals and agreements: a ritual nothing comes out of, a ritual nobody takes part in, an agreement that binds nobody
  for (const x of way.rituals ?? []) {
    if (!(x.outputs ?? []).length) out.push({ key: 'ritualNoOutputs', at: { ritual: x.id }, en: `The ritual «${x.name}» says nothing about what comes out of it (a decision, a list, a plan)`, pt: `O ritual «${x.name}» não diz o que sai dele (uma decisão, uma lista, um plano)` })
    if (!(x.who ?? []).length) out.push({ key: 'ritualNobody', at: { ritual: x.id }, en: `Nobody takes part in the ritual «${x.name}»`, pt: `Ninguém participa do ritual «${x.name}»` })
  }
  for (const a of way.agreements ?? []) {
    if (!agreementWho(a).length) out.push({ key: 'agreementNobody', at: { agreement: a.id }, en: `The agreement «${a.text}» binds nobody: who keeps it? (a role, or all)`, pt: `O acordo «${a.text}» não diz quem o cumpre: um papel, ou all` })
  }
  // Spec 2026-10-30 (stage-door, entradas): the thread, only when the way describes inputs
  const thread = threadOf(way)
  if (thread.uses) {
    const nameOf = (id?: string) => stages.find((s) => s.id === id)?.name ?? gates.find((g) => g.id === id)?.name ?? id ?? ''
    for (const s of stages)
      for (const x of thread.inputs[s.id] ?? []) {
        if (x.kind === 'nowhere') out.push({ key: 'inputNowhere', at: { stage: s.id }, en: `«${s.name}» receives «${x.name}» and nothing before it delivers that: does it come from outside?`, pt: `«${s.name}» recebe «${x.name}» e nada antes dela entrega isso: vem de fora?` })
        else if (x.late) out.push({ key: 'lateInput', at: { stage: s.id }, en: `«${s.name}» receives «${x.name}», which only «${nameOf(x.from)}» delivers, at or after it`, pt: `«${s.name}» recebe «${x.name}», que só «${nameOf(x.from)}» entrega, nela ou depois dela` })
      }
    // what comes out of a stage and nobody takes (the last stage's go out of the way; a number is read, not passed on)
    for (const s of stages.slice(0, -1))
      for (const o of s.outputs ?? [])
        if (!o.kpi && !(thread.receivers[o.id] ?? []).length) out.push({ key: 'unusedOutput', at: { stage: s.id, output: o.id }, en: `«${o.name}» comes out of «${s.name}» and no stage or gate receives it: who is it for?`, pt: `«${o.name}» sai de «${s.name}» e nenhuma etapa nem gate o recebe: é para quem?` })
    for (const g of gates)
      if (!(g.outputs ?? []).length) out.push({ key: 'gateNoOutputs', at: { gate: g.id }, en: `The gate «${g.name}» says nothing about what comes out of it (the decision, what was approved)`, pt: `O gate «${g.name}» não diz o que sai dele (a decisão, o que foi aprovado)` })
  }
  return out
}
