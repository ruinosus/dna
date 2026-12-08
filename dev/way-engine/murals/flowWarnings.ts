// Fase 103: what the flow's editor warns about and what a warning points to. The board's warnings: a step without a
// post-it (many, as one line), a post-it gone, a phase without steps.
import type { Flow } from './api'
import { problems } from './flow'
import type { BlackboardEntry } from '../copilot/blackboardNotes'

// What a warning points to (an arrow's id is "source>target").
export interface Target {
  kind: 'step' | 'link' | 'lane' | 'phase' | 'gate'
  id: string
}

export type Chosen = { kind: 'flow' } | Target
export interface Warning {
  key: string
  text: string
  pick?: Chosen
}
export type T = (key: string, options?: Record<string, unknown>) => string

export const nameIn = (f: Flow, id: string) => f.steps.find((s) => s.id === id)?.title.join(' ') ?? f.phases.find((p) => p.id === id)?.name ?? id

export function boardWarnings(t: T, items: BlackboardEntry[]) {
  return (f: Flow): Warning[] => {
    const warn = problems(f, items)
    const loose = warn.filter((w) => w.kind === 'loose')
    return [
      ...(loose.length > 1
        ? [{ key: 'loose', text: t('murals.flow.editor.problems.looseMany', { count: loose.length, name: nameIn(f, loose[0].id) }), pick: { kind: 'step' as const, id: loose[0].id } }]
        : []),
      ...warn
        .filter((w) => w.kind !== 'loose' || loose.length === 1)
        .map((w) => ({
          key: `${w.kind}:${w.id}`,
          text: t(`murals.flow.editor.problems.${w.kind}`, { name: nameIn(f, w.id) }),
          pick: { kind: w.kind === 'empty' ? ('phase' as const) : ('step' as const), id: w.id },
        })),
    ]
  }
}
