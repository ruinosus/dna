// The shapes of a delivery flow (lanes, phases, steps, arrows, gates). Only the types: the platform's calls to its API are not part of the engine.
export type LaneColor = 'prod' | 'tech' | 'qa' | 'forge' | 'slate' | 'coral'
export type StepState = 'todo' | 'done' | 'prog' | 'block' | 'par' | 'tbd' | 'ext'
export interface FlowLane {
  id: string
  name: string
  sub: string
  note: string
  color: LaneColor
  // A lane of the team (the first ones); the others are outside it.
  inside: boolean
}
export interface FlowPhase {
  id: string
  name: string
  start: number
  end: number
  tbd: boolean
  chip: string
}
export interface FlowStep {
  id: string
  lane: string
  col: number
  title: string[]
  who: string
  state: StepState
  // A post-it of the board: the step takes its state from it.
  item?: string | null
  text: string
  note: string
  // The lane was suggested and the person has not confirmed it (the "?").
  check?: boolean
  // Fase 101, drawn from a Way of Working: the roles that take part (pills in their lanes), "× 2 hipóteses" on a stage
  // run per sub-item, and a stage one may skip.
  roles?: { acronym: string; lane: string }[]
  many?: string
  optional?: boolean
  // Finding 18: where it happens (an environment or a system, "Staging QA"); never a phase.
  where?: string
  // Finding 18: what is done inside it (the Way stage's activities), drawn as "▤ N atividades" and edited beside it.
  activities?: { id: string; name: string; required?: boolean }[]
  // 20/10: the stages of before it took over when the copilot remodeled the flow (ways/reconcile.ts): their outputs
  // follow it, and the board's version switch maps them to it.
  absorbed?: string[]
}
export interface FlowLink {
  source: string
  target: string
  kind: 'next' | 'back' | 'also'
  label: string
}
// Fase 101: a gate drawn on the arrow after its stage (a diamond), with the initiative's result when decided.
export interface FlowGate {
  id: string
  name: string
  after: string
  result?: string
  ok?: boolean
  // For the initiative drawn, not decided yet: how many of its criteria are still missing.
  missing?: number
}
export interface Flow {
  title: string
  kicker: string
  tracked: string
  here?: string | null
  // Built from the board's post-its, imported from a map, or drawn by hand; or (never saved) drawn from a Way of Working.
  origin?: 'board' | 'map' | 'hand' | 'way'
  groups: { inside: string; outside: string }
  lanes: FlowLane[]
  phases: FlowPhase[]
  steps: FlowStep[]
  links: FlowLink[]
  en: Record<string, string>
  gates?: FlowGate[]
  // The process that comes next (drawn outside the bracket, like the Downstream).
  next?: string | null
}
