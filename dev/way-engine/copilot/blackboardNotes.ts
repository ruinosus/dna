// The shapes of a board's post-it (an entry and what it refs). Only the types: what the voice does with them is not part of the engine.

export type Relation = 'answers' | 'continues' | 'replaces' | 'comments' | 'plans'

export interface BlackboardEntry {
  id: string
  author: string
  kind: string
  text: string
  topic: string
  say: 'silent' | 'when_free'
  at: string
  // Fase 85e-5: the history's (the list with all=true).
  state?: 'live' | 'done'
  expires_at?: string | null
  // Fase 85e-6: the project it belongs to (none: the general board).
  workspace_slug?: string | null
  // Fase 92: the board (mural) it is on, if any.
  mural_id?: string | null
  // Fase 88a: the entry this one reacts to, and how.
  reply_to?: string | null
  relation?: Relation | null
  // Fase 90: a request (refs.request), a plan (refs.plan, refs.status, refs.uses), the blocks a result made, where it
  // sits on the mural (refs.pos).
  refs?: EntryRefs
}

export interface PlanStep {
  specialist: 'designer' | 'researcher' | 'writer' | 'organizer' | 'web'
  task: string
  brief: string
  deliverable?: 'mock' | 'diagram' | 'table' | 'note' | 'image'
}
export interface PlanRefs {
  specialist: 'designer' | 'researcher' | 'writer' | 'organizer' | 'web'
  task: string
  brief: string
  deliverable?: 'mock' | 'diagram' | 'table' | 'note' | 'image'
  // Fase 93b: a mural's plan in steps (the first one leads), and the one web search the person approves with it.
  steps?: PlanStep[]
  query?: string
}
export interface EntryRefs {
  // 15/10 (prototype G): the red strings from this post-it to others of its board, each saying how.
  links?: { to: string; kind: 'asks' | 'depends' | 'became' | 'replaces' | 'relates'; by: string }[]
  // Fase 98b: on a board's lane that tells the person (on_enter "notify"): it waits for them on Hoje until it moves on.
  notify?: { board: string; stage: string }
  // When it was last moved between a board's lanes.
  moved_at?: string
  // Fase 93a: the sources the item was written with ("Compor").
  sources?: { title: string; ref: string }[]
  // 14/10: a web find's source (an https address; the text is masked).
  link?: string
  request?: {
    status: 'planning' | 'planned' | 'working' | 'done'
    at?: string
    done_at?: string
    // Fase 93 (Concluído): when "Fazer" started it, the stage it left and went to when done, what its steps cost.
    started_at?: string
    moved_from?: string
    moved_to?: string
    usd?: number
  }
  plan?: PlanRefs
  status?: 'proposed' | 'approved'
  uses?: string[]
  blocks?: string[]
  pos?: { x: number; y: number }
  conversation?: string
  // Fase 91: when a request was done; the specialist of a step the orchestrator chained after it.
  next?: string
  // Fase 99 (the tech lead's board): who outside has it, its checklist, its Jira key (and state), its premise.
  holder?: Holder
  // Fase 117: who it waits on, beside who has it.
  waiting?: Waiting
  checklist?: CheckItem[]
  jira?: { key: string; state?: string; at?: string }
  premise?: Premise
}

export interface Holder {
  who: string
  // YYYY-MM-DD.
  since: string
  due?: string | null
}
export interface Waiting {
  who: string
  // YYYY-MM-DD.
  since: string
}
export interface CheckItem {
  text: string
  done: boolean
}
export type PremiseState = 'confirmado' | 'ajustado' | 'corrigido' | 'atencao' | 'validar' | 'nao_verificado'
export interface Premise {
  state: PremiseState
  source?: string
  checked?: string | null
}
