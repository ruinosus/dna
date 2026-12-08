// Fase 114: the shape of what the copilot's map tools send, in one place. CopilotKit turns these Zod schemas into the
// JSON Schema the model fills (nested lists and the union of operations), so the model never writes JSON inside a
// string again; it does not check the arguments against them, so each tool and card runs `safeParse` and sends the
// problem back to the copilot instead of dropping it.
import { z } from 'zod'

export const TOPICS = ['lanes', 'start', 'stages', 'gates', 'outputs'] as const

const ID = z.string().regex(/^[a-z0-9][a-z0-9-]{0,23}$/, 'ids are lowercase [a-z0-9-], up to 24 characters')
// 21/10: a number every initiative of the Way carries (WayDef.kpis), put by its name: one with the name of a KPI already
// there changes it.
const KpiFields = {
  name: z.string().min(1).max(60).describe('as the screen shows it, in the person\'s language ("Volume de partida", "Meta", "Medido")'),
  unit: z.enum(['per_year', 'percent', 'hours', 'days']).describe('per_year: requests per year (a volume); percent: a change in %; hours or days: a duration (an SLA, a lead time)'),
  stage: ID.describe('the stage where it is filled'),
  source: z
    .enum(['opportunity', 'person', 'measured'])
    .describe("opportunity: the starting volume, from the opportunity's line on the board; person: decided by the person (the target); measured: 3 months before going live against 3 after"),
  since: ID.optional().describe('measured only: the stage that marks going live'),
  gate: ID.optional().describe('the stage whose gate asks this KPI (the gate after it)'),
}
export const OpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('name'), name: z.string().min(1).max(80) }),
  z.object({
    op: z.literal('lane'),
    id: ID,
    name: z.string().min(1).max(60).describe('a role, a team or an area, never a person'),
    sub: z.string().max(60).optional().describe('the person in it, when told; never what the lane does; "" clears it'),
    inside: z.boolean().optional().describe('false for people outside the team'),
  }),
  z.object({ op: z.literal('phase'), id: ID, name: z.string().min(1).max(60) }).describe('renames a phase, or adds one at the end (up to 6)'),
  z.object({
    op: z.literal('phases'),
    phases: z
      .array(z.object({ id: ID, name: z.string().min(1).max(60), from: ID.describe('the step it starts at') }))
      .min(1)
      .max(6),
  }).describe('redraws every phase at once, in order (milestones, never environments); no step moves; applied after the rest'),
  z.object({
    op: z.literal('step'),
    id: ID,
    title: z.string().min(1).max(40),
    lane: ID,
    phase: ID.optional(),
    after: ID.optional().describe('the step it comes after'),
    text: z.string().max(600).optional(),
    where: z.string().max(40).optional().describe('the environment or system it happens in ("Staging QA"); "" clears it'),
  }).describe('an id already on the map changes that step in place (another lane or phase, a new title) and keeps its arrows: never remove a step to draw it again'),
  z.object({ op: z.literal('order'), steps: z.array(ID).min(2).max(20) }).describe(
    'puts these steps in consecutive columns in this order (the others after them): a step changed in place keeps its old column, so use it when remodeling; each phase keeps its first step, or send `phases` too',
  ),
  z.object({ op: z.literal('fold'), steps: z.array(ID).min(1).max(20), into: ID }).describe(
    'turns those steps into activities of `into` at once (what is done inside a stage is never a stage): the arrows are rewired, the outputs follow',
  ),
  z.object({ op: z.literal('activity'), step: ID, name: z.string().min(1).max(120), required: z.boolean().optional() }).describe(
    'an activity inside a stage; `required` (default true) holds the gate after it',
  ),
  z.object({ op: z.literal('link'), from: ID, to: ID, kind: z.enum(['next', 'back']), label: z.string().max(60).optional() }),
  z.object({ op: z.literal('gate'), after: ID.describe('the step it follows'), name: z.string().min(1).max(80) }).describe('one per step'),
  z.object({ op: z.literal('remove'), id: ID }).describe('a step; a lane with no steps (move them first); the last phase with no steps'),
  z.object({ op: z.literal('describe'), id: ID, text: z.string().min(1).max(600) }),
  z.object({ op: z.literal('output'), step: ID, name: z.string().min(1).max(80) }).describe('what a stage delivers'),
  z.object({
    op: z.literal('approver'),
    after: ID.describe("the gate's step"),
    role: z.string().min(1).max(12).describe('an acronym'),
    name: z.string().max(80),
  }),
  z.object({ op: z.literal('kpi'), ...KpiFields }).describe('a KPI of the Way (not an output): the starting volume, the target, the measured'),
  // 21/10: who takes part in a stage (it had no operation, and the copilot wrote it in the lanes' subtitles instead).
  z.object({
    op: z.literal('participants'),
    step: ID,
    roles: z.array(z.string().min(1).max(12)).max(12).describe('acronyms of roles ("PO", "QA"); a new one becomes a role in the stage lane'),
  }).describe("who takes part in a stage: replaces its list; [] clears it"),
  z.object({
    op: z.literal('onfail'),
    after: ID.describe("the gate's step"),
    to: ID.describe('the step a failed initiative goes back to'),
  }),
])
export const OpsSchema = z.array(OpSchema).max(60)
export const OptionSchema = z.object({ label: z.string().min(1).max(80), ops: z.array(OpSchema).max(30).describe('what picking it applies') })
// Finding 18 (B): an option that says it applies something carries its operations — only one may have none, the one
// that changes nothing ("Deixar como está"). The model broke this written rule (two options, both empty), so it is checked.
const options = (min: number, max: number) =>
  z
    .array(OptionSchema)
    .min(min)
    .max(max)
    .refine((o) => o.filter((x) => !x.ops.length).length <= 1, {
      message: 'at most one option may have no ops (the one that changes nothing); an option that applies something carries its operations',
    })
export const GapSchema = z.object({
  question: z.string().min(1).max(300),
  bet: z.string().max(300).describe('your best answer'),
  options: options(0, 3),
  topic: z.enum(TOPICS).optional(),
})
export const DoubtSchema = z.object({ text: z.string().min(1).max(300), options: options(1, 3) })

const apply = OpsSchema.optional().describe('operations applied first')
// 20/10: a long note is cut on screen, never a reason to refuse the change (it was, three times in a day).
const note = z.string().max(2000).optional().describe('one short line in the person\'s language saying what changed')
export const ChangeArgs = z.object({
  ops: OpsSchema,
  note: z.string().max(2000).describe('one short line in the person\'s language saying what changed'),
  // Finding 18 (C): editing, an applied change closes the run unless the copilot still has something to ask or change.
  more: z.boolean().optional().describe('true when you still have something to ask or change right after this one'),
})
export const AskArgs = z.object({
  question: z.string().min(1).max(300),
  bet: z.string().max(300).describe('your best answer and why'),
  source: z.string().max(120).describe('where the bet comes from, or ""'),
  why: z.string().max(300).describe('why it matters'),
  options: options(1, 4),
  left: z.number().min(0).max(20).describe('how many questions you still expect'),
  topic: z.enum(TOPICS).optional(),
  apply,
  note,
})
// 20/10 (spec "fluxo descrito por inteiro"): the whole flow as it should be — the code works out the columns, the
// arrows between stages in a row, where each phase ends and what goes (ways/reconcile.ts). Long texts are cut there,
// never refused.
const loose = (max: number) => z.string().max(max)
export const FlowShape = z.object({
  name: loose(400).optional(),
  lanes: z
    .array(z.object({ id: ID, name: loose(400).min(1).describe('a role, a team or an area, never a person'), sub: loose(400).optional().describe('the person in it, when told; never what the lane does; "" clears it'), inside: z.boolean().optional().describe('false for people outside the team') }))
    .min(1)
    .max(6),
  phases: z.array(z.object({ id: ID, name: loose(400).min(1), from: ID.describe('the stage it starts at') })).min(1).max(6).describe('milestones in order, never environments'),
  stages: z
    .array(
      z.object({
        id: ID,
        was: z.array(ID).max(20).optional().describe('the ids on the map today this stage takes over (renamed or merged into it)'),
        title: loose(400).min(1),
        lane: ID,
        where: loose(400).optional().describe('the environment or system it happens in; "" clears it'),
        text: loose(4000).optional(),
        activities: z.array(z.object({ name: loose(400).min(1), required: z.boolean().optional() })).max(20).optional().describe('what is done inside it; [] clears them'),
        outputs: z.array(loose(400).min(1)).max(12).optional().describe('what it delivers (added to what it has)'),
        kpi: loose(400).optional().describe('the output that measures the goal (its KPI): added to the outputs and marked'),
        roles: z.array(loose(12).min(1)).max(12).optional().describe('who takes part, by role acronym (replaces its list; [] clears it)'),
      }),
    )
    .min(1)
    .max(20)
    .describe('in order: the order is the flow (each one leads to the next); omit a field to keep what it has'),
  gates: z
    .array(
      z.object({
        after: ID.describe('the stage it follows'),
        name: loose(400).min(1),
        approver: z.object({ role: loose(40).min(1).describe('an acronym'), name: loose(400) }).optional(),
        onfail: ID.optional().describe('the stage a failed initiative goes back to'),
      }),
    )
    .max(20),
  back: z.array(z.object({ from: ID, to: ID, label: loose(400).optional() })).max(10).optional().describe('the arrows going back, besides the gates'),
  kpis: z.array(z.object(KpiFields)).max(8).optional().describe("the Way's KPIs (added or changed by name; the ones left out stay)"),
})
export const SetArgs = FlowShape.extend({
  note: z.string().max(2000).describe('one short line in the person\'s language saying what changed'),
  more: z.boolean().optional().describe('true when you still have something to ask or change right after this one'),
})
export type FlowWant = z.infer<typeof FlowShape>
const flow = FlowShape.optional().describe('the whole flow, drawn first (instead of many operations in `apply`)')
export const GapsArgs = z.object({ questions: z.array(GapSchema).min(1).max(6), flow, apply, note })
export const DoneArgs = z.object({ summary: z.string().max(300).describe('one sentence'), doubts: z.array(DoubtSchema).max(4), apply, note })

// 21/10 (spec "o copiloto propõe, você aceita"): editing a Way that exists, every change is a proposal the person
// accepts — by item of the way/v1 format (any field of it), or the map's operations and whole flow to remodel.
export const WayChangeSchema = z.object({
  item: z.enum(['way', 'lane', 'role', 'phase', 'stage', 'gate', 'kpi', 'link']),
  id: z.string().min(1).max(200).describe('the item\'s id in the Way ("" for the way itself; an arrow is "source>target>kind")'),
  set: z.record(z.string(), z.unknown()).optional().describe('the fields that change, with their new value (a list is replaced whole)'),
  add: z.record(z.string(), z.unknown()).optional().describe('a new item: its fields'),
  remove: z.literal(true).optional(),
})
export type WayChange = z.infer<typeof WayChangeSchema>
// At least one of changes, ops or flow: checked when the proposal is worked out (a refine would not reach the model).
export const ProposeArgs = z.object({
  changes: z.array(WayChangeSchema).max(60).optional(),
  ops: OpsSchema.optional().describe("the map's operations, applied before `changes` (fold, order, phases…)"),
  flow: FlowShape.optional().describe('the whole flow, to remodel it (as in ways_map_set), applied before the rest'),
  note: z.string().max(2000).describe("one short line in the person's language saying what you propose"),
  not_done: z.array(z.string().min(1).max(300)).max(8).optional().describe('what the person asked that you are NOT proposing, and why'),
})

export type Op = z.infer<typeof OpSchema>
export type Option = z.infer<typeof OptionSchema>
export type Gap = z.infer<typeof GapSchema>
export type Doubt = z.infer<typeof DoubtSchema>

// The problem for the copilot, short: where, and what.
export const problem = (e: z.ZodError) =>
  e.issues
    .slice(0, 5)
    .map((i) => `${i.path.join('.') || '(arguments)'}: ${i.message}`)
    .join('; ')

// Fase 115 (Z1–Z3): putting a Way to run, tidying the project's Ways, moving an initiative on its board.
const title = z.string().trim().min(1).max(80)
export const RunArgs = z.object({
  way: z.string().min(1).describe("the Way's id (from the project's Ways in your context)"),
  name: title.describe('its name, instead of a generic one like "Novo Ways of Working"'),
  board: z
    .union([z.object({ new: title.describe("the new board's name") }), z.object({ existing: z.string().min(1).describe("one of the project's boards") })])
    .describe('a new board (the default), or one the project already has (its columns become the Way\'s stages)'),
  initiatives: z.array(title).max(10).describe('what goes on the first stage (only what the person named)'),
})
export const TidyArgs = z.object({
  archive: z.array(z.string().min(1)).min(1).max(10).describe("the Ways to archive (drafts repeated by name, model copies no one uses)"),
  why: z.string().max(200).describe('one line in the person\'s language'),
})
export type RunPlan = z.infer<typeof RunArgs>
