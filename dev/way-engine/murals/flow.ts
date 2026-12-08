// Fase 100: a board's delivery flow, pure — the grid of the delivery-flow map (lanes × columns), where each step
// and arrow goes, a step's state taken from its post-it, the step the tracked item is on ("agora"), the chips of the
// phases, what "Só o que falta" dims, the English texts and what the editor warns about. The screen and the page it
// exports draw from these.
import type { BlackboardEntry } from '../copilot/blackboardNotes'
import type { Flow, FlowLane, FlowLink, FlowPhase, FlowStep, LaneColor, StepState } from './api'
import { finished, holds, lockedBy } from './tracking'

export const GRID = { X0: 200, CW: 99, NW: 89, NH: 62, TOP: 82, LH: 104 }
const { X0, CW, NW, NH, TOP, LH } = GRID

// The state drawn: the written ones, plus "here" (where the tracked item is).
export type Shown = StepState | 'here'
export type Lang = 'pt' | 'en'

export const columnsOf = (f: Flow) => (f.phases.length ? f.phases[f.phases.length - 1].end + 1 : 1)
// `lh`: a lane's height (Fase 109: the Way of Working's map stretches its lanes to the room it has).
// 20/10: a gate after a step of the last column sits on the grid's edge, and its name under it is centred there: room
// for both (the DFD map cut «Meta ati…»).
const GATE_ROOM = 64
// 21/10: the gates' names go under the grid, below the tags of the last lane's steps too («Onde» and the activities
// hang under a box past its lane's edge, and covered «◆ Dry run» and «◆ Aceite» on the DFD map).
export function gateLabelY(f: Flow, lh = LH): number {
  const tags = (s: FlowStep) => (s.many ? 22 : 0) + (s.where ? 22 : 0) + ((s.activities?.length ?? 0) > 0 ? 22 : 0)
  const below = f.steps.filter((s) => tags(s) > 0).map((s) => pos(f, s, lh).y + NH + tags(s))
  return Math.max(TOP + f.lanes.length * lh + 16, ...below.map((y) => y + 14))
}

export const size = (f: Flow, lh = LH) => {
  const last = Math.max(-1, ...f.steps.map((s) => s.col))
  const edge = (f.gates ?? []).some((g) => f.steps.find((s) => s.id === g.after)?.col === last)
  const bottom = (f.gates ?? []).length ? gateLabelY(f, lh) + 6 : TOP + f.lanes.length * lh + 22
  return { w: X0 + columnsOf(f) * CW + 7 + (edge ? GATE_ROOM : 0), h: Math.max(TOP + f.lanes.length * lh + 22, bottom) }
}

// Fase 109 (X19): the lanes' height that fills the room the map has, in the drawing's own units (the SVG is drawn at most
// its own width and at least 1400 px, so the room is scaled by how wide it ends up); never shorter than the usual.
export function laneHeight(box: { width: number; height: number }, f: Flow): number {
  if (!f.lanes.length || box.width <= 0 || box.height <= 0) return LH
  const { w } = size(f)
  const drawn = Math.min(w, Math.max(box.width, Math.min(1400, w)))
  const room = (box.height * w) / drawn - TOP - 22
  return Math.max(LH, Math.floor(room / f.lanes.length))
}
// Fase 109 (X19): where the floating edit goes, in the frame's coordinates. In the free band beside the drawn grid when
// there is one (so it never covers the cells where the next step goes), else beside the item; level with the item.
type Box = { left: number; top: number; right: number; bottom: number }
export function popPlace(item: Box, grid: Box, frame: { width: number; height: number }, wide = 330): { left: number; top: number } {
  const gap = 12
  const left =
    frame.width - grid.right >= wide + 2 * gap
      ? grid.right + gap
      : grid.left >= wide + 2 * gap
        ? grid.left - wide - gap
        : item.right + gap + wide <= frame.width
          ? item.right + gap
          : Math.max(gap, item.left - wide - gap)
  return { left, top: Math.max(56, Math.min(item.top - 20, frame.height - 420)) }
}
export const laneIndex = (f: Flow, lane: string) => Math.max(0, f.lanes.findIndex((l) => l.id === lane))

export function pos(f: Flow, s: Pick<FlowStep, 'lane' | 'col'>, lh = LH) {
  return { x: X0 + s.col * CW + (CW - NW) / 2, y: TOP + laneIndex(f, s.lane) * lh + (lh - NH) / 2 }
}

// The cell under a point of the drawing (the editor's drop), or none outside the grid.
export function cellAt(f: Flow, x: number, y: number, lh = LH): { lane: string; col: number } | undefined {
  const col = Math.floor((x - X0) / CW)
  const lane = Math.floor((y - TOP) / lh)
  if (col < 0 || col >= columnsOf(f) || lane < 0 || lane >= f.lanes.length) return undefined
  return { lane: f.lanes[lane].id, col }
}

// The numbered steps: all but the ones outside the flow, by column and then by lane.
export function order(f: Flow): FlowStep[] {
  return f.steps.filter((s) => s.state !== 'ext').sort((a, b) => a.col - b.col || laneIndex(f, a.lane) - laneIndex(f, b.lane))
}

// A step's state: from its post-it when it has one (done, or locked by what it depends on), else the one written.
export function effective(s: FlowStep, items: BlackboardEntry[], origin?: Flow['origin']): StepState {
  const e = s.item ? items.find((x) => x.id === s.item) : undefined
  if (!e) return s.state
  if (finished(e)) return 'done'
  // An imported map keeps the states its author wrote; its post-it only makes a step done.
  if (origin === 'map') return s.state
  if (lockedBy(e, items).length) return 'block'
  // With someone outside (an outside team has it): in progress, there.
  if (e.refs?.holder) return 'prog'
  return s.state === 'done' ? 'todo' : s.state
}

const passed = new Set<StepState>(['done', 'par', 'ext', 'tbd'])

// Where the tracked item is: the step pinned; else the step whose post-it holds the most others open (the 558, that
// holds four); else the first in order that is not done (nor in parallel, outside or tbd).
export function hereOf(f: Flow, items: BlackboardEntry[]): string | undefined {
  if (f.here && f.steps.some((s) => s.id === f.here)) return f.here
  // A Way of Working's map has an "agora" only for the initiative followed on it.
  if (f.origin === 'way') return undefined
  const open = order(f).filter((s) => !passed.has(effective(s, items, f.origin)))
  const held = open
    .map((s) => ({ s, n: s.item ? holds(s.item, items) : 0 }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
  return (held[0]?.s ?? open[0])?.id
}

export function states(f: Flow, items: BlackboardEntry[]): Record<string, Shown> {
  const here = hereOf(f, items)
  return Object.fromEntries(f.steps.map((s) => [s.id, s.id === here ? 'here' : effective(s, items, f.origin)]))
}

export function edgeClass(a: Shown, b: Shown): 'done' | 'pend' | 'here' | 'tbd' {
  if (a === 'tbd' || b === 'tbd') return 'tbd'
  if (a === 'here' || b === 'here') return 'here'
  const ok = (x: Shown) => x === 'done' || x === 'prog'
  return ok(a) && ok(b) ? 'done' : 'pend'
}

export interface Edge {
  link: FlowLink
  d: string
  cls: 'done' | 'pend' | 'here' | 'tbd' | 'loop' | 'ext'
  label?: { x: number; y: number; anchor: 'middle' | 'start' }
}

// The arrows, as the map draws them: right along a lane, down a column, or an elbow just before the target's column;
// a "back" link goes over the steps ("ajustes → Andre"); an "also" link is dotted ("também para as outras squads").
export function edges(f: Flow, shown: Record<string, Shown>, lh = LH): Edge[] {
  const by = new Map(f.steps.map((s) => [s.id, s]))
  const out: Edge[] = []
  for (const link of f.links) {
    const a = by.get(link.source)
    const b = by.get(link.target)
    if (!a || !b) continue
    const pa = pos(f, a, lh)
    const pb = pos(f, b, lh)
    if (link.kind === 'back') {
      const ax = pa.x + NW / 2
      const bx = pb.x + NW / 2
      const top = Math.min(pa.y, pb.y) - 12
      out.push({ link, cls: 'loop', d: `M${ax} ${pa.y} V${top} H${bx} V${pb.y - 2}`, label: { x: (ax + bx) / 2, y: top - 5, anchor: 'middle' } })
      continue
    }
    const elbow = () => {
      const x1 = pa.x + NW
      const y1 = pa.y + NH / 2
      const x2 = pb.x
      const y2 = pb.y + NH / 2
      if (y1 === y2) return `M${x1} ${y1} H${x2 - 2}`
      const mx = x2 - (CW - NW) / 2 - 1
      return `M${x1} ${y1} H${mx} V${y2} H${x2 - 2}`
    }
    const down = (dx: number) => (pb.y > pa.y ? `M${pa.x + dx} ${pa.y + NH} V${pb.y - 2}` : `M${pa.x + dx} ${pa.y} V${pb.y + NH + 2}`)
    if (link.kind === 'also') {
      const d = a.col === b.col ? down(14) : elbow()
      // Beside its own line: the vertical one (same column), or the elbow's.
      const label =
        a.col === b.col
          ? { x: pa.x + 22, y: (pa.y + NH + pb.y) / 2 + 4, anchor: 'start' as const }
          : { x: pb.x - (CW - NW) / 2 + 3, y: (pa.y + pb.y + NH) / 2 + 4, anchor: 'start' as const }
      out.push({ link, cls: 'ext', d, label })
      continue
    }
    out.push({ link, cls: edgeClass(shown[a.id], shown[b.id]), d: a.col === b.col ? down(NW / 2) : elbow() })
  }
  return out
}

// The brackets on the left: the team's lanes ("THE SQUAD") and the others ("FORA DA SQUAD").
export function brackets(f: Flow, lh = LH) {
  const n = f.lanes.filter((l) => l.inside).length
  const out: { inside: boolean; y0: number; y1: number }[] = []
  if (n) out.push({ inside: true, y0: TOP + 6, y1: TOP + n * lh - 6 })
  if (n < f.lanes.length) out.push({ inside: false, y0: TOP + n * lh + 6, y1: TOP + f.lanes.length * lh - 6 })
  return out
}

// A text in the language asked, when the flow has it (the English ones by key), else the one written.
export function text(f: Flow, lang: Lang, key: string, fallback: string): string {
  return (lang === 'en' && f.en?.[key]?.trim()) || fallback
}
export const stepTitle = (f: Flow, lang: Lang, s: FlowStep) => text(f, lang, `step.${s.id}.title`, s.title.join('\n')).split('\n').slice(0, 2)

// "Fluxo de entrega de *agentes especialistas*": the part between asterisks is highlighted.
export function titleParts(t: string): { text: string; em: boolean }[] {
  return t
    .split('*')
    .map((part, i) => ({ text: part, em: i % 2 === 1 }))
    .filter((p) => p.text)
}

export interface Chip {
  id: string
  name: string
  tone: 'done' | 'here' | 'block' | 'tbd' | 'prog' | 'todo'
  // The text written for it (or the step and who, for "agora"); without one the screen says the tone.
  text: string
}

// The chips over the map: one per phase — done when all its steps are (the one with the tracked item aside), tbd
// when all are to be defined, else blocked — and "Agora" right after the phase the tracked item is in.
export function chips(f: Flow, items: BlackboardEntry[], lang: Lang = 'pt'): Chip[] {
  const shown = states(f, items)
  const here = f.steps.find((s) => shown[s.id] === 'here')
  const out: Chip[] = []
  for (const p of f.phases) {
    const inside = f.steps.filter((s) => s.col >= p.start && s.col <= p.end && s.state !== 'ext' && shown[s.id] !== 'here')
    const all = (ok: (x: Shown) => boolean) => inside.length > 0 && inside.every((s) => ok(shown[s.id]))
    const some = (st: Shown) => inside.some((s) => shown[s.id] === st)
    const tone: Chip['tone'] = !inside.length
      ? 'todo'
      : p.tbd || all((x) => x === 'tbd')
        ? 'tbd'
        : all((x) => x === 'done' || x === 'par')
          ? 'done'
          : some('block')
            ? 'block'
            : some('prog')
              ? 'prog'
              : inside.length && (f.origin === 'board' || f.origin === 'way')
                ? 'todo'
                : 'block'
    out.push({ id: p.id, name: text(f, lang, `phase.${p.id}.name`, p.name), tone, text: text(f, lang, `phase.${p.id}.chip`, p.chip) })
    if (here && here.col >= p.start && here.col <= p.end)
      out.push({
        id: 'here',
        name: '',
        tone: 'here',
        text: [text(f, lang, `step.${here.id}.who`, here.who), stepTitle(f, lang, here).join(' ')].filter(Boolean).join(' · '),
      })
  }
  return out
}

// What "Só o que falta" dims: what is done, in parallel or outside the flow.
export const dimmedInGaps = (s: Shown) => s === 'done' || s === 'par' || s === 'ext'

export interface Problem {
  kind: 'loose' | 'gone' | 'empty'
  id: string
}

// What the editor warns about: a step without a post-it (except the ones to be defined or outside), a post-it linked
// that is no longer on the board, and a phase without steps.
export function problems(f: Flow, items: BlackboardEntry[]): Problem[] {
  const ids = new Set(items.map((e) => e.id))
  const out: Problem[] = []
  for (const s of f.steps) {
    if (s.item && !ids.has(s.item)) out.push({ kind: 'gone', id: s.id })
    else if (!s.item && s.state !== 'tbd' && s.state !== 'ext') out.push({ kind: 'loose', id: s.id })
  }
  for (const p of f.phases) if (!f.steps.some((s) => s.col >= p.start && s.col <= p.end)) out.push({ kind: 'empty', id: p.id })
  return out
}

// The flow's texts by key (the ones written), what "Traduzir para o inglês" sends; the answer becomes `en`.
export function flowTexts(f: Flow): Record<string, string> {
  const out: Record<string, string> = { title: f.title, kicker: f.kicker, 'groups.inside': f.groups.inside, 'groups.outside': f.groups.outside }
  for (const l of f.lanes) Object.assign(out, { [`lane.${l.id}.name`]: l.name, [`lane.${l.id}.sub`]: l.sub, [`lane.${l.id}.note`]: l.note })
  for (const p of f.phases) Object.assign(out, { [`phase.${p.id}.name`]: p.name, [`phase.${p.id}.chip`]: p.chip })
  for (const s of f.steps)
    Object.assign(out, { [`step.${s.id}.title`]: s.title.join('\n'), [`step.${s.id}.who`]: s.who, [`step.${s.id}.text`]: s.text, [`step.${s.id}.note`]: s.note })
  for (const k of f.links) if (k.label) out[`link.${k.source}.${k.target}`] = k.label
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v?.trim()))
}

// A new id not used by the flow ("e1", "e2"… for steps).
export function freshId(prefix: string, used: string[]): string {
  let n = 1
  while (used.includes(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}

// The day, as the map's top line says it ("16/10/2026", "Oct 16, 2026").
export const flowDay = (lang: Lang, at = new Date()) =>
  at.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', lang === 'en' ? { day: 'numeric', month: 'short', year: 'numeric' } : undefined)

// A post-it's text as a step's title: the part before ":" when there is one, in two short lines (the drawing shrinks
// the type of a long one).
export function shortTitle(text: string): string[] {
  const head = text.split(':')[0].trim()
  const words = (head.length >= 6 ? head : text).replace(/\s+/g, ' ').trim().split(' ')
  let first = words.shift() ?? ''
  while (words.length && (first + ' ' + words[0]).length <= 15) first += ' ' + words.shift()
  if (!words.length) return [first.slice(0, 40)]
  let second = words.shift()!
  while (words.length && (second + ' ' + words[0]).length <= 16) second += ' ' + words.shift()
  return [first.slice(0, 40), (words.length ? `${second}…` : second).slice(0, 40)]
}

// The lanes of a squad when the board has no flow yet (the person renames them in the editor).
export const SQUAD_LANES: FlowLane[] = [
  { id: 'produto', name: 'Produto e gestão', sub: '', note: '', color: 'prod', inside: true },
  { id: 'tecnico', name: 'Time técnico', sub: '', note: '', color: 'tech', inside: true },
  { id: 'qa', name: 'QA', sub: '', note: '', color: 'qa', inside: true },
]
const OUTSIDE_COLORS: LaneColor[] = ['forge', 'slate', 'coral']
const TIE_LABEL: Record<string, string> = { asks: 'pede', became: 'virou', replaces: 'substitui', relates: 'relaciona' }
const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30) || 'x'
export const stepOf = (item: string) => `p${item.replace(/-/g, '').slice(0, 30)}`

export interface Suggested {
  // A post-it's id → a lane's id, and the ones the model was not sure of.
  lanes: Record<string, string>
  unsure: string[]
}

// Fase 100 (revision): the flow born from the board. Each post-it (the open ones and the done ones, no replies) is a
// step tied to it; the board's lanes are the phases; the squad's lanes (the previous flow's, or the default ones) plus
// one outside lane per "with whom" ("com o time X" → X); a post-it's lane is the one it had in the previous flow
// (the flow remembers), else where it is held, else the suggestion, else the technical team with a "?"; within a
// phase, a column per post-it of a lane in the order of what depends on what; the "depends" strings are arrows from
// what unlocks to what waits, the other strings thin links. The tracked item comes from the board's name.
export function fromBoard(
  board: { name: string; stages: { id: string; name: string }[] },
  items: BlackboardEntry[],
  opts: { suggested?: Suggested; previous?: Flow | null; squad?: string } = {},
): Flow {
  const prev = opts.previous ?? undefined
  const posts = items.filter((e) => !e.reply_to).slice(0, 30)
  // The phases: the board's lanes (six at most: the last one gathers the rest).
  const stages = board.stages.length > 6 ? [...board.stages.slice(0, 5), board.stages[5]] : board.stages
  const phaseOf = (e: BlackboardEntry) => {
    const st = (e.refs as { stage?: string } | undefined)?.stage
    const i = board.stages.findIndex((s) => s.id === st)
    return Math.min(Math.max(i, 0), stages.length - 1)
  }
  // The lanes: the squad's, then one per who has a post-it outside.
  const inside = prev?.lanes.filter((l) => l.inside).length ? prev.lanes.filter((l) => l.inside) : SQUAD_LANES
  const outside: FlowLane[] = [...(prev?.lanes.filter((l) => !l.inside) ?? [])]
  const room = 6 - inside.length
  const outsideOf = (who: string): string => {
    const name = who.trim().slice(0, 60)
    const found = outside.find((l) => l.name.toLowerCase() === name.toLowerCase())
    if (found) return found.id
    if (outside.length >= room) return outside[outside.length - 1].id
    const used = [...inside, ...outside].map((l) => l.id)
    const base = `fora-${slug(name)}`.slice(0, 36)
    const id = used.includes(base) ? freshId(`${base}-`, used) : base
    outside.push({ id, name, sub: 'com quem está o post-it', note: '', color: OUTSIDE_COLORS[outside.length % 3], inside: false })
    return id
  }
  const prevStep = new Map((prev?.steps ?? []).filter((s) => s.item).map((s) => [s.item!, s]))
  const laneIds = () => new Set([...inside, ...outside].map((l) => l.id))
  const placed = posts.map((e) => {
    const who = e.refs?.holder?.who
    let lane: string
    let check = false
    const before = prevStep.get(e.id)
    if (who) lane = outsideOf(who)
    else if (before && laneIds().has(before.lane)) [lane, check] = [before.lane, before.check ?? false]
    else if (opts.suggested?.lanes[e.id] && laneIds().has(opts.suggested.lanes[e.id]))
      [lane, check] = [opts.suggested.lanes[e.id], opts.suggested.unsure.includes(e.id)]
    else [lane, check] = [inside.find((l) => l.id === 'tecnico')?.id ?? inside[0].id, true]
    return { e, lane, check, phase: phaseOf(e) }
  })
  // The order within a phase: what unlocks first (the depth of the "depends" chain), then the oldest.
  const ids = new Set(posts.map((e) => e.id))
  const deps = (e: BlackboardEntry) => (e.refs?.links ?? []).filter((l) => l.kind === 'depends' && ids.has(l.to)).map((l) => l.to)
  const depth = new Map<string, number>()
  const level = (e: BlackboardEntry, seen = new Set<string>()): number => {
    if (depth.has(e.id)) return depth.get(e.id)!
    if (seen.has(e.id)) return 0
    seen.add(e.id)
    const d = Math.max(0, ...deps(e).map((to) => 1 + level(posts.find((x) => x.id === to)!, seen)))
    depth.set(e.id, d)
    return d
  }
  // The columns: each phase as wide as its busiest lane.
  const phases: FlowPhase[] = []
  const cols = new Map<string, number>()
  let start = 0
  stages.forEach((stage, i) => {
    const here = placed.filter((p) => p.phase === i).sort((a, b) => level(a.e) - level(b.e) || a.e.at.localeCompare(b.e.at))
    const used = new Map<string, number>()
    for (const p of here) {
      const n = used.get(p.lane) ?? 0
      cols.set(p.e.id, start + n)
      used.set(p.lane, n + 1)
    }
    const width = Math.max(1, ...used.values())
    const name = i === 5 && board.stages.length > 6 ? `${stage.name} +` : stage.name
    phases.push({ id: stage.id, name: name.slice(0, 60), start, end: start + width - 1, tbd: false, chip: '' })
    start += width
  })
  const steps: FlowStep[] = placed.map(({ e, lane, check }) => ({
    id: stepOf(e.id),
    lane,
    col: cols.get(e.id)!,
    title: shortTitle(e.text),
    who: e.refs?.holder ? `com ${e.refs.holder.who}` : '',
    state: 'todo',
    item: e.id,
    text: e.text.slice(0, 600),
    note: [e.refs?.jira?.key, e.refs?.jira?.state].filter(Boolean).join(' · '),
    check,
  }))
  // The arrows: "depends" from what unlocks to what waits (back, over the steps, when it waits on something later);
  // the other strings, thin links named by their kind.
  const links: FlowLink[] = []
  const seenLink = new Set<string>()
  for (const e of posts)
    for (const l of e.refs?.links ?? []) {
      if (!ids.has(l.to) || links.length >= 40) continue
      const [source, target] = l.kind === 'depends' ? [stepOf(l.to), stepOf(e.id)] : [stepOf(e.id), stepOf(l.to)]
      const key = `${source}>${target}`
      if (seenLink.has(key) || source === target) continue
      seenLink.add(key)
      if (l.kind === 'depends') {
        const forward = (cols.get(e.id) ?? 0) > (cols.get(l.to) ?? 0)
        links.push({ source, target, kind: forward ? 'next' : 'back', label: forward ? '' : 'destrava' })
      } else links.push({ source, target, kind: 'also', label: TIE_LABEL[l.kind] ?? '' })
    }
  const named = board.name.match(/(?:^|\s)(?:entrega|fluxo)\s+d[aoe]s?\s+(.+)$/i)
  const tracked = named ? named[1].trim().slice(0, 24) : board.name
  return {
    title: tracked && tracked !== board.name ? `Fluxo de entrega do *${tracked}*` : board.name.slice(0, 120),
    kicker: `${board.name} · fluxo da entrega`.slice(0, 140),
    tracked: tracked !== board.name ? tracked : '',
    here: null,
    origin: 'board',
    groups: { inside: opts.squad ? `Squad ${opts.squad}`.slice(0, 40) : 'Squad', outside: 'Fora da squad' },
    lanes: [...inside, ...outside],
    phases,
    steps,
    links,
    en: prev?.en ?? {},
  }
}

// A step confirmed in a lane (the "?" answered): it goes to a free column of the same phase there, without its check;
// undefined when that lane has no room in the phase (the editor then).
export function moveToLane(f: Flow, step: string, lane: string): Flow | undefined {
  const s = f.steps.find((x) => x.id === step)
  const phase = s && f.phases.find((p) => p.start <= s.col && s.col <= p.end)
  if (!s || !phase) return undefined
  if (s.lane === lane) return { ...f, steps: f.steps.map((x) => (x.id === step ? { ...x, check: false } : x)) }
  const taken = new Set(f.steps.filter((x) => x.lane === lane).map((x) => x.col))
  const cols = [s.col, ...Array.from({ length: phase.end - phase.start + 1 }, (_, i) => phase.start + i)]
  const col = cols.find((c) => !taken.has(c))
  if (col === undefined) return undefined
  return { ...f, steps: f.steps.map((x) => (x.id === step ? { ...x, lane, col, check: false } : x)) }
}

// A new flow for a board: one phase per lane of the board (its stages), one lane, no steps.
export function starter(name: string, stages: { id: string; name: string }[]): Flow {
  return {
    title: name,
    kicker: '',
    tracked: '',
    here: null,
    origin: 'hand',
    groups: { inside: '', outside: '' },
    lanes: [{ id: 'equipe', name: 'Equipe', sub: '', note: '', color: 'tech', inside: true }],
    phases: stages.slice(0, 6).map((s, i) => ({ id: s.id, name: s.name, start: i * 2, end: i * 2 + 1, tbd: false, chip: '' })),
    steps: [],
    links: [],
    en: {},
  }
}

// Fase 103: the drawing's own edits (the right-click menu and Delete). A step out takes its arrows, its gate and "agora"
// with it; `links` counts the arrows that went, for the "Desfazer" notice.
export function removeStep(f: Flow, id: string): { flow: Flow; links: number } {
  const links = f.links.filter((k) => k.source === id || k.target === id).length
  return {
    flow: {
      ...f,
      steps: f.steps.filter((s) => s.id !== id),
      links: f.links.filter((k) => k.source !== id && k.target !== id),
      ...(f.gates && { gates: f.gates.filter((g) => g.after !== id) }),
      here: f.here === id ? null : f.here,
    },
    links,
  }
}

// A copy of the step in the nearest free cell of its lane (right first), without the post-it or the arrows.
export function duplicateStep(f: Flow, id: string): { flow: Flow; id: string } | undefined {
  const s = f.steps.find((x) => x.id === id)
  if (!s) return undefined
  const taken = new Set(f.steps.filter((x) => x.lane === s.lane).map((x) => x.col))
  const cols = columnsOf(f)
  const col = Array.from({ length: cols }, (_, i) => i)
    .filter((c) => !taken.has(c))
    .sort((a, b) => Math.abs(a - s.col) - Math.abs(b - s.col) || b - a)[0]
  if (col === undefined) return undefined
  const copy = freshId('e', f.steps.map((x) => x.id))
  return { flow: { ...f, steps: [...f.steps, { ...s, id: copy, col, item: null, check: false }] }, id: copy }
}

export const linkId = (k: Pick<FlowLink, 'source' | 'target'>) => `${k.source}>${k.target}`
export const removeLink = (f: Flow, id: string): Flow => ({ ...f, links: f.links.filter((k) => linkId(k) !== id) })
// The arrow the other way round (refused when that one is already drawn).
export function invertLink(f: Flow, id: string): Flow | undefined {
  const k = f.links.find((x) => linkId(x) === id)
  if (!k || f.links.some((x) => x.source === k.target && x.target === k.source)) return undefined
  return { ...f, links: f.links.map((x) => (x === k ? { ...x, source: k.target, target: k.source } : x)) }
}

// A lane one place up or down, never across the bracket (the team's lanes stay first).
export function moveLane(f: Flow, id: string, by: 1 | -1): Flow | undefined {
  const i = f.lanes.findIndex((l) => l.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= f.lanes.length || f.lanes[j].inside !== f.lanes[i].inside) return undefined
  const lanes = [...f.lanes]
  ;[lanes[i], lanes[j]] = [lanes[j], lanes[i]]
  return { ...f, lanes }
}

// A gate on the arrow after the step (one per step).
export function addGateAfter(f: Flow, step: string, name: string): { flow: Flow; id: string } | undefined {
  const gates = f.gates ?? []
  if (!f.steps.some((s) => s.id === step) || gates.some((g) => g.after === step)) return undefined
  const id = freshId('g', gates.map((g) => g.id))
  return { flow: { ...f, gates: [...gates, { id, name, after: step }] }, id }
}
export const removeGate = (f: Flow, id: string): Flow => ({ ...f, gates: (f.gates ?? []).filter((g) => g.id !== id) })

// A tag's word (the tracked item, an initiative): the name before a parenthesis, cut at a word to 10 characters, and
// the width it needs.
export function tagText(name: string) {
  const head = name.split(' (')[0].trim()
  const word = head.length <= 10 ? head : (head.slice(0, 11).match(/^(.*)\s/)?.[1] ?? head.slice(0, 10))
  return { text: word, w: Math.max(40, Math.round(word.length * 7.6) + 16) }
}
