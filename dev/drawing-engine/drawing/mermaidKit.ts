// Spec 2026-10-30 (chalk-talk, o Mermaid inteiro): what the translators of mermaidCharts.ts and mermaidChartsB.ts share —
// the pieces they draw with, the notes that open the chapters, and the recipe they make.

export type Obj = Record<string, unknown>
export type XY = [number, number]
/** What Mermaid's getDiagramFromText gives: the diagram's kind and its parsed data. */
export type MermaidDiagram = { type: string; db: any } // eslint-disable-line @typescript-eslint/no-explicit-any

export const W = 900
export const INK = '#2B2B2B'
export const GREY = '#8C8578'
export const BLUE = '#2F5BEA'
export const RED = '#C8442C'
export const GREEN = '#2E8F62'
// Fills for slices, bars and lanes, then strokes for the lines that go with them.
export const FILLS = ['#A8C1FF', '#FFB4A2', '#93E2AE', '#FFE45C', '#CFC9BC', '#D9B8FF', '#FFD08A', '#9EDDE6']
export const STROKES = [BLUE, RED, GREEN, '#B8860B', GREY, '#7B4FC9', '#C77700', '#1B8A9A']

export const r1 = (v: number) => Math.round(v * 10) / 10
export const pt = (p: XY): XY => [r1(p[0]), r1(p[1])]
export const text = (at: XY, t: string, size = 22, anchor: 'start' | 'middle' | 'end' = 'start', color?: string): Obj =>
  ({ type: 'text', at: pt(at), text: t, size, anchor, ...(color ? { style: { color } } : {}) })
export const line = (a: XY, b: XY, style?: Obj): Obj => ({ type: 'line', from: pt(a), to: pt(b), ...(style ? { style } : {}) })
export const arrow = (a: XY, b: XY, style?: Obj): Obj => ({ type: 'arrow', from: pt(a), to: pt(b), ...(style ? { style } : {}) })
export const polygon = (ps: XY[], style?: Obj): Obj => ({ type: 'polygon', points: ps.map(pt), ...(style ? { style } : {}) })
export const polyline = (ps: XY[], style?: Obj): Obj => ({ type: 'polyline', points: ps.map(pt), ...(style ? { style } : {}) })
export const curve = (ps: XY[], style?: Obj): Obj => ({ type: 'curve', points: ps.map(pt), ...(style ? { style } : {}) })
export const circle = (c: XY, r: number, style?: Obj): Obj => ({ type: 'circle', center: pt(c), r: r1(r), ...(style ? { style } : {}) })
export const box = (x: number, y: number, w: number, h: number, style?: Obj) => polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], style)
/** Roughly how wide a text is (the hand font is narrow). */
export const widthOf = (t: string, size: number) => t.length * size * 0.48
/** A text cut into lines that fit `width`. */
export function wrap(t: string, size: number, width: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const word of t.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word
    if (cur && widthOf(next, size) > width) {
      out.push(cur)
      cur = word
    } else cur = next
  }
  if (cur) out.push(cur)
  return out.length ? out : ['']
}

export const FRONT = /^---\s*\n([\s\S]*?)\n---[^\n]*\n?/

/** One thing the source declares, and the steps that draw it; `name` is its automatic chapter (a section, a column). */
export interface Group { steps: Obj[]; name?: string }

/** The notes (`%% #`, `%% >`) of the source, keyed by the ordinal of the line `isItem` accepts that they come before;
 * `%% title` and the front matter's title too. */
export function notesOf(source: string, isItem: (line: string, raw: string) => boolean) {
  const notes = new Map<number, { chapter?: string; say?: string }>()
  let title: string | undefined
  let n = 0
  let pending: { chapter?: string; say?: string } = {}
  const front = source.match(FRONT)
  if (front) title = front[1].match(/^\s*title:\s*(.+)$/m)?.[1]?.trim()
  const lines = source.slice(front?.[0].length ?? 0).split(/\r?\n/)
  let first = true
  for (const raw of lines) {
    const l = raw.trim()
    if (!l) continue
    const note = l.match(/^%%\s*([#>]|title\b)\s*(.*)$/)
    if (note) {
      if (note[1] === '#') pending.chapter = note[2].trim()
      else if (note[1] === '>') pending.say = note[2].trim()
      else title = note[2].trim()
      continue
    }
    if (l.startsWith('%%')) continue
    // the first line is the keyword (`pie title …`, `gantt`): never an item
    if (first) {
      first = false
      continue
    }
    if (!isItem(l, raw)) continue
    if (pending.chapter || pending.say) notes.set(n, pending)
    pending = {}
    n++
  }
  return { notes, title, chaptered: [...notes.values()].some((v) => v.chapter) }
}

/** The recipe: the title, what comes before the items (axes, a circle), then each item's steps, with its chapter. */
export function assemble(id: string, title: string | undefined, height: number, before: Obj[], groups: Group[], notes: ReturnType<typeof notesOf>, locale?: string, width = W): Obj {
  const steps: Obj[] = []
  if (title) steps.push(text([40, 60], title, 36))
  steps.push(...before)
  const preamble = steps.length
  groups.forEach((g, i) => {
    const note = notes.notes.get(i)
    const head = g.steps[0] ?? undefined
    if (head) {
      const chapter = note?.chapter ?? (!notes.chaptered ? g.name : undefined)
      if (chapter) head.chapter = chapter
      if (note?.say) head.say = note.say
    } else if (note && groups[i + 1]) {
      // an item with nothing to draw (a git checkout) hands its note to the next one
      notes.notes.set(i + 1, { ...note, ...notes.notes.get(i + 1) })
    }
    steps.push(...g.steps)
  })
  // The title and what comes before open the first chapter instead of making one of their own.
  const first = steps.findIndex((s) => s.chapter)
  if (first > 0 && first === preamble) {
    const { chapter, say } = steps[first]
    Object.assign(steps[0], { chapter }, say ? { say } : {})
    delete steps[first].chapter
    delete steps[first].say
  }
  return {
    id: (title ?? id).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || id,
    title: title ?? id,
    width: Math.round(width),
    height: Math.round(Math.max(360, Math.min(width * 0.8, height))),
    background: 'plain',
    ...(locale ? { locale } : {}),
    steps,
  }
}

export const isSection = (l: string) => /^section\s/.test(l)
export const clean = (s: unknown) => String(s ?? '').trim()
