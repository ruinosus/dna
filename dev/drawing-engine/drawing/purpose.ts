// back-of-napkin (spec 2026-11-01): what a drawing of each purpose usually misses, read from its steps without drawing
// it — a pitch with no ask at the end, an architecture with no failure, a decision that does not say which option
// wins, data with no source, a timeline with no line. The build prints them for the model to fix; they never stop it.
import { chaptersFor, type Scene, type Step } from './recipe'

export interface Warning {
  key: string
  text: string
}

/** Every step, those inside repeat, when, row, column, grid and chain too. */
function all(steps: Step[]): Step[] {
  return steps.flatMap((s) => {
    const inner = 'steps' in s && Array.isArray(s.steps) ? s.steps : 'step' in s && s.step ? [s.step as Step] : []
    return [s, ...all(inner)]
  })
}

export function purposeWarnings(scene: Scene): Warning[] {
  const steps = all(scene.steps)
  const last = chaptersFor(scene).at(-1)
  const endsLit = last ? all(scene.steps.slice(last.start, last.end + 1)).some((s) => s.type === 'highlight') : false
  const switches = Object.keys(scene.switches ?? {}).length > 0
  const params = Object.keys(scene.params ?? {}).length > 0
  const out: Warning[] = []
  switch (scene.kind) {
    case 'pitch':
      if (!endsLit) out.push({ key: 'pitch-ask', text: 'the pitch does not end with an ask (no highlight in its last chapter)' })
      break
    case 'arch':
      if (!switches && !steps.some((s) => s.type === 'when')) out.push({ key: 'arch-failure', text: 'no failure drawn: what happens when something goes down? (no switch, no when)' })
      break
    case 'decision':
      if (!endsLit && !params && !switches) out.push({ key: 'decision-winner', text: 'the decision does not say which option wins, nor why (no highlight in its last chapter, no value)' })
      break
    case 'data':
      if (!scene.source?.trim()) out.push({ key: 'data-source', text: 'where do these numbers come from? (no source)' })
      break
    case 'timeline':
      if (!steps.some((s) => s.type === 'timeline')) out.push({ key: 'timeline-line', text: 'the timeline has no line (no timeline step)' })
      break
  }
  return out
}
