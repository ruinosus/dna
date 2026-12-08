// Spec 2026-10-30 (chalk-talk, Mermaid animado): a ```mermaid flowchart — or a sequence, class, state or ER diagram —
// turned into a recipe, drawn by hand and step by step. The layout comes from the Mermaid ecosystem (@excalidraw/mermaid-to-excalidraw, which lays it out with Pele);
// the strokes, the order and the narration are ours. `%% # title` opens a chapter and `%% > sentence` is the narration
// of what follows — comments, so the same block still renders as a plain Mermaid diagram (on GitHub, for one). The
// drawing goes in the order the arrows are written; a box appears before the first arrow that reaches it. A sequence
// diagram goes from top to bottom, message by message.
// The Mermaid parser comes from the caller (parseMermaidToExcalidraw of @excalidraw/mermaid-to-excalidraw): the lib
// keeps only the conversion, so no app loads the parser it does not use. It needs a DOM — in Node, the caller provides
// DOMParser and document first (chalk-talk uses linkedom).

import { CHART_KINDS, chartToScene, type MermaidDiagram } from './mermaidCharts'

type Obj = Record<string, unknown>
type XY = [number, number]

interface Element {
  type: string
  id?: string
  x: number
  y: number
  width?: number
  height?: number
  label?: { text?: string; verticalAlign?: string } | string
  textAlign?: string
  points?: number[][]
  start?: { id?: string }
  end?: { id?: string }
  strokeStyle?: string
  text?: string
  fontSize?: number
  startArrowhead?: string | null
  endArrowhead?: string | null
}

/** The kinds of Mermaid diagram chalk-talk draws (the ones mermaid-to-excalidraw lays out as shapes; the others it
 * gives only as a picture). */
export const MERMAID_KINDS: Record<string, 'flowchart' | 'sequence' | 'class' | 'state' | 'er'> = {
  flowchart: 'flowchart', graph: 'flowchart', sequenceDiagram: 'sequence', classDiagram: 'class',
  stateDiagram: 'state', 'stateDiagram-v2': 'state', erDiagram: 'er',
}

const FRONT = /^---\s*\n([\s\S]*?)\n---[^\n]*\n?/

/** The diagram's keyword (its first word: flowchart, sequenceDiagram, pie…). */
export function mermaidKeyword(source: string): string {
  const line = source.replace(FRONT, '').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('%%'))
  return line?.split(/\s+/)[0] ?? ''
}

const PAPER_W = 900
const MIN_K = 1.2
const MAX_PAPER = 4000
// What one arrow (an edge, a message, a relation) looks like in each kind: the notes count them.
const ARROWS: Record<string, RegExp> = {
  flowchart: /(<?-->|<?==>|<?-\.->|---|-\.-|===|~~~|--[ox]|<-->)/g,
  sequence: /<{0,2}-{1,2}(?:>>|>|x|\))/g,
  class: /(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|<--|-->|<\.\.|\.\.>|--|\.\.)/g,
  state: /-->/g,
  er: /[|}o]{1,2}(?:--|\.\.)[|{o]{1,2}/g,
}

/** Chapters and narration from `%% # …` / `%% > …`, keyed by the index of the arrow they come before; the title from
 * `%% title …` or a `title:` in the front matter. */
export function mermaidNotes(source: string) {
  const notes = new Map<number, { chapter?: string; say?: string }>()
  let title: string | undefined
  let arrows = 0
  let pending: { chapter?: string; say?: string } = {}
  const arrow = ARROWS[MERMAID_KINDS[mermaidKeyword(source)] ?? 'flowchart']
  const front = source.match(FRONT)
  if (front) title = front[1].match(/^\s*title:\s*(.+)$/m)?.[1]?.trim()
  // The front matter's --- lines are not arrows.
  for (const raw of source.slice(front?.[0].length ?? 0).split(/\r?\n/)) {
    const line = raw.trim()
    const note = line.match(/^%%\s*([#>]|title\b)\s*(.*)$/)
    if (note) {
      if (note[1] === '#') pending.chapter = note[2].trim()
      else if (note[1] === '>') pending.say = note[2].trim()
      else title = note[2].trim()
      continue
    }
    if (line.startsWith('%%')) continue
    const count = (line.match(arrow) ?? []).length
    if (count && (pending.chapter || pending.say)) {
      notes.set(arrows, pending)
      pending = {}
    }
    arrows += count
  }
  return { notes, title }
}

/** The shape a flowchart node is written with — the converter keeps only rectangle, ellipse and diamond. */
export type NodeShape =
  | 'rect' | 'rounded' | 'stadium' | 'cylinder' | 'circle' | 'double' | 'diamond' | 'hexagon'
  | 'lean-r' | 'lean-l' | 'trap-b' | 'trap-t' | 'flag' | 'subroutine'

// The names of the `A@{ shape: … }` syntax, by the shape they draw.
const NAMED: Record<string, NodeShape> = {}
for (const [shape, names] of Object.entries({
  rect: 'rect proc process rectangle', rounded: 'rounded event', stadium: 'stadium pill terminal',
  cylinder: 'cyl cylinder db database', circle: 'circle circ', double: 'dbl-circ double-circle', diamond: 'diam diamond decision question',
  hexagon: 'hex hexagon prepare', 'lean-r': 'lean-r lean-right in-out', 'lean-l': 'lean-l lean-left out-in',
  'trap-b': 'trap-b trapezoid priority', 'trap-t': 'trap-t inv-trapezoid manual', flag: 'odd asymmetric flag',
  subroutine: 'fr-rect subproc subprocess subroutine framed-rectangle',
} as Record<NodeShape, string>)) for (const name of names.split(' ')) NAMED[name] = shape as NodeShape

/** Each node's shape, read from the flowchart's text: `A([…])` a stadium, `B[(…)]` a cylinder, `C{{…}}` a hexagon… */
export function mermaidShapes(source: string): Map<string, NodeShape> {
  const shapes = new Map<string, NodeShape>()
  const body = source.replace(/^---\s*\n[\s\S]*?\n---[^\n]*\n?/, '').split(/\r?\n/).filter((l) => !l.trim().startsWith('%%')).join('\n')
  const node = /(?:^|[\s&;>|])([A-Za-z0-9_][\w-]*)\s*(@\{[^}]*\}|\(\(\(|\(\[|\[\(|\[\[|\(\(|\{\{|\[\/|\[\\|>|\(|\[|\{)/gm
  for (const m of body.matchAll(node)) {
    const [, id, open] = m
    if (/^(flowchart|graph|subgraph|end|click|style|classDef|class|linkStyle|direction)$/.test(id)) continue
    let shape: NodeShape | undefined
    if (open.startsWith('@')) shape = NAMED[open.match(/shape:\s*([\w-]+)/)?.[1] ?? '']
    else if (open === '[/' || open === '[\\') {
      // The closing pair tells a parallelogram from a trapezoid: [/…/] [\…\] lean, [/…\] [\…/] trapezoids.
      const rest = body.slice((m.index ?? 0) + m[0].length)
      const close = rest.match(/([/\\])\]/)?.[1]
      shape = open === '[/' ? (close === '\\' ? 'trap-b' : 'lean-r') : close === '/' ? 'trap-t' : 'lean-l'
    } else shape = ({ '(((': 'double', '([': 'stadium', '[(': 'cylinder', '[[': 'subroutine', '((': 'circle', '{{': 'hexagon', '>': 'flag', '(': 'rounded', '[': 'rect', '{': 'diamond' } as Record<string, NodeShape>)[open]
    if (shape) shapes.set(id, shape)
  }
  return shapes
}

/** The outline of a node of `shape` in the box (x, y, w, h), and the strokes inside it (a cylinder's rim, a subroutine's
 * bars). Arcs are a few points; the round shapes (ROUND) are drawn as a smooth curve through them, the rest as straight
 * sides. */
export const ROUND: ReadonlySet<NodeShape> = new Set(['stadium', 'rounded', 'cylinder'])
export function shapePoints(shape: NodeShape, x: number, y: number, w: number, h: number): { outline: XY[]; inner: XY[][] } {
  const [x1, y1, cy] = [x + w, y + h, y + h / 2]
  const arc = (cx: number, cyy: number, rx: number, ry: number, from: number, to: number, n = 7): XY[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((from + ((to - from) * i) / n) * Math.PI) / 180
      return [round(cx + rx * Math.cos(a)), round(cyy + ry * Math.sin(a))] as XY
    })
  const box: XY[] = [[x, y], [x1, y], [x1, y1], [x, y1]]
  const d = Math.min(h * 0.35, w * 0.2)
  switch (shape) {
    case 'stadium': {
      const r = h / 2
      return { outline: [...arc(x + r, cy, r, r, 90, 270), ...arc(x1 - r, cy, r, r, -90, 90)], inner: [] }
    }
    case 'rounded': {
      const r = Math.min(h, w) * 0.22
      return { outline: [...arc(x + r, y + r, r, r, 180, 270, 3), ...arc(x1 - r, y + r, r, r, 270, 360, 3), ...arc(x1 - r, y1 - r, r, r, 0, 90, 3), ...arc(x + r, y1 - r, r, r, 90, 180, 3)], inner: [] }
    }
    case 'cylinder': {
      const ry = Math.min(h * 0.14, 12)
      return {
        // down the left side, under the bottom, up the right side, over the top; the rim is the top's near half
        outline: [...arc(x + w / 2, y1 - ry, w / 2, ry, 180, 0, 9), ...arc(x + w / 2, y + ry, w / 2, ry, 0, -180, 9)],
        inner: [arc(x + w / 2, y + ry, w / 2, ry, 180, 0, 9)],
      }
    }
    case 'hexagon':
      return { outline: [[x + d, y], [x1 - d, y], [x1, cy], [x1 - d, y1], [x + d, y1], [x, cy]], inner: [] }
    case 'lean-r':
      return { outline: [[x + d, y], [x1, y], [x1 - d, y1], [x, y1]], inner: [] }
    case 'lean-l':
      return { outline: [[x, y], [x1 - d, y], [x1, y1], [x + d, y1]], inner: [] }
    case 'trap-b':
      return { outline: [[x + d, y], [x1 - d, y], [x1, y1], [x, y1]], inner: [] }
    case 'trap-t':
      return { outline: [[x, y], [x1, y], [x1 - d, y1], [x + d, y1]], inner: [] }
    case 'flag':
      return { outline: [[x, y], [x1, y], [x1, y1], [x, y1], [x + h / 3, cy]], inner: [] }
    case 'subroutine': {
      const bar = Math.min(10, w * 0.08)
      return { outline: box, inner: [[[x + bar, y], [x + bar, y1]], [[x1 - bar, y], [x1 - bar, y1]]] }
    }
    case 'diamond':
      return { outline: [[x + w / 2, y], [x1, cy], [x + w / 2, y1], [x, cy]], inner: [] }
    default:
      return { outline: box, inner: [] }
  }
}

// The ends of an ER relation, as mermaid-to-excalidraw names them.
const CARDINALITY: Record<string, string> = {
  cardinality_exactly_one: '1', cardinality_one_or_many: '1..n', cardinality_zero_or_many: '0..n', cardinality_zero_or_one: '0..1',
  cardinality_many: 'n', cardinality_one: '1',
}

const labelOf = (e: Element) => (typeof e.label === 'string' ? e.label : e.label?.text) ?? ''
const safeId = (id: string) => (/^[A-Za-z_][\w-]*$/.test(id) ? id : `n_${id.replace(/[^\w-]/g, '_')}`)
const round = (v: number) => Math.round(v * 10) / 10

/** Every Mermaid keyword chalk-talk draws. */
export const MERMAID_DRAWN = [...Object.keys(MERMAID_KINDS), ...Object.keys(CHART_KINDS)]

/** The recipe of a Mermaid diagram; `parse` is mermaid-to-excalidraw's parseMermaidToExcalidraw (flowchart, sequence,
 * class, state, ER) and `opts.diagram` Mermaid's own getDiagramFromText (pie, timeline, journey, gantt, xychart,
 * quadrant, mindmap, kanban, gitGraph — mermaidCharts.ts). Any other kind throws, saying which ones it draws. */
export async function mermaidToScene(
  source: string,
  parse: (s: string) => Promise<{ elements: readonly unknown[] }>,
  opts: { locale?: string; diagram?: (s: string) => Promise<MermaidDiagram> } = {},
): Promise<Obj> {
  const keyword = mermaidKeyword(source)
  if (CHART_KINDS[keyword]) {
    if (!opts.diagram) throw new Error(`Drawing a Mermaid «${keyword}» needs Mermaid's parser (opts.diagram).`)
    return chartToScene(source, keyword, opts.diagram, opts)
  }
  const diagram = MERMAID_KINDS[keyword]
  const unsupported = () => new Error(`chalk-talk does not draw Mermaid «${keyword}» yet; it draws ${MERMAID_DRAWN.filter((k) => !/-beta$|^graph$|-v2$/.test(k)).join(', ')}.`)
  if (!diagram) throw unsupported()
  const elements = (await parse(source)).elements as Element[]
  if (elements.some((e) => e.type === 'image')) throw unsupported()
  const { notes, title } = mermaidNotes(source)
  const shapes = diagram === 'flowchart' ? mermaidShapes(source) : new Map<string, NodeShape>()
  const arrows = elements.filter((e) => e.type === 'arrow')
  const titles = new Map(elements.filter((e) => e.id?.endsWith('__title')).map((e) => [e.id!.slice(0, -7), labelOf(e)]))
  const rest = elements.filter((e) => e.type !== 'arrow' && !e.id?.endsWith('__title'))
  const boxes = rest.filter((e) => e.type === 'rectangle' || e.type === 'ellipse' || e.type === 'diamond')
  if (!boxes.length) throw new Error('This Mermaid diagram has no shapes chalk-talk can draw.')

  // Fit everything into a paper 900 wide (wider when it must), with room for the title on top.
  const ends = (e: Element) => (e.points?.length ? e.points.map((p) => [e.x + p[0], e.y + p[1]]) : [[e.x, e.y], [e.x + (e.width ?? 0), e.y + (e.height ?? 0)]])
  const corners = [...rest, ...arrows].flatMap(ends)
  const xs = corners.map((c) => c[0])
  const ys = corners.map((c) => c[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const top = title ? 100 : 50
  // The scale that fits the paper; never below MIN_K, where the text (at least 18) would no longer fit Mermaid's boxes:
  // a wide diagram (a sequence with many participants) gets a wider, taller paper instead, and the player scales it down.
  const [dx, dy] = [Math.max(1, maxX - minX), Math.max(1, maxY - minY)]
  const fit = Math.min((PAPER_W - 120) / dx, (720 - top - 50) / dy, 2.4)
  const k = Math.min(Math.max(fit, MIN_K), (MAX_PAPER - 120) / dx, (MAX_PAPER - top - 50) / dy)
  const width = Math.round(Math.max(PAPER_W, dx * k + 120))
  const height = Math.round(Math.max(300, dy * k + top + 50))
  const ox = (width - dx * k) / 2 - minX * k
  const at = (x: number, y: number): XY => [round(ox + x * k), round(top + (y - minY) * k)]
  const font = Math.round(Math.max(18, Math.min(30, 15 * k)))
  const dashed = (e: Element) => (e.strokeStyle === 'dashed' || e.strokeStyle === 'dotted' ? { style: { dashed: true } } : {})

  const steps: Obj[] = []
  if (title) steps.push({ type: 'text', at: [40, 60], text: title, size: 36 })
  const done = new Set<Element>()
  const containers = boxes.filter((b) => b.id && titles.has(b.id))

  const shapeOf = (b: Element): Obj[] => {
    const [x0, y0] = at(b.x, b.y)
    const [w, h] = [round((b.width ?? 0) * k), round((b.height ?? 0) * k)]
    const id = b.id ? { id: safeId(b.id) } : {}
    const label = labelOf(b)
    const kind = (b.id && shapes.get(b.id)) || (b.type === 'ellipse' ? 'circle' : b.type === 'diamond' ? 'diamond' : 'rect')
    const ellipse = (inset: number, extra: Obj = {}): Obj => ({ type: 'ellipse', center: [round(x0 + w / 2), round(y0 + h / 2)], rx: round(w / 2 - inset), ry: round(h / 2 - inset), ...extra })
    let parts: Obj[]
    if (w < 2 || h < 2) parts = [] // only a label (a sequence's «loop»)
    else if (kind === 'circle') parts = [ellipse(0, { ...id, ...dashed(b) })]
    else if (kind === 'double') parts = [ellipse(0, id), ellipse(Math.min(5, w / 8))]
    else {
      const { outline, inner } = shapePoints(kind, x0, y0, w, h)
      const pts = outline.map(([px, py]) => [round(px), round(py)])
      const lines = (line: XY[]) => line.map(([px, py]) => [round(px), round(py)])
      parts = [
        ROUND.has(kind) ? { type: 'curve', points: [...pts, pts[0]], ...id } : { type: 'polygon', points: pts, ...id, ...dashed(b) },
        ...inner.map((line) => (ROUND.has(kind) ? { type: 'curve', points: lines(line) } : { type: 'polyline', points: lines(line) })),
      ]
    }
    if (!label) return parts
    // A cylinder's name sits below its rim; a class's name at the top of its box; a label with no box (a loop) is small.
    const dy = kind === 'cylinder' ? Math.min(h * 0.14, 12) / 2 : 0
    // A label with no box of its own (a sequence's «loop», «alt») names the frame it starts: inside its corner.
    if (!parts.length) return [{ type: 'text', at: [round(x0 + 6), round(y0 + font * 0.9)], text: label, size: Math.round(font * 0.75), anchor: 'start' }]
    const size = font
    const y = typeof b.label === 'object' && b.label.verticalAlign === 'top' ? y0 + 6 * k + size * 0.9 : y0 + h / 2 + dy + size * 0.35
    return [...parts, { type: 'text', at: [round(x0 + w / 2), round(y)], text: label, size, anchor: 'middle' }]
  }

  const arrowOf = (a: Element): Obj[] => {
    let pts = (a.points ?? []).map((p) => at(a.x + p[0], a.y + p[1]))
    if (pts.length < 2) return []
    // An ER relation is a line with its cardinality written at each end (1, 0..1, 0..n, 1..n).
    const many = (head?: string | null) => head?.startsWith('cardinality_') ? CARDINALITY[head] ?? '' : undefined
    if (many(a.startArrowhead) !== undefined || many(a.endArrowhead) !== undefined) {
      const size = Math.round(font * 0.75)
      const near = (p: XY, q: XY, text: string): Obj[] => {
        if (!text) return []
        const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
        const len = Math.hypot(dx, dy) || 1
        const [ux, uy] = [dx / len, dy / len]
        // a little along the line from its end, and beside it — the text grows away from the line
        const [nx, ny] = [uy, -ux]
        const anchor = Math.abs(nx) < 0.3 ? 'middle' : nx > 0 ? 'start' : 'end'
        return [{ type: 'text', at: [round(p[0] + ux * size * 1.3 + nx * size * 0.5), round(p[1] + uy * size * 1.3 + ny * size * 0.9 + size * 0.35)], text, size, anchor }]
      }
      return [
        { type: 'polyline', points: pts, ...dashed(a) },
        ...near(pts[0], pts[1], many(a.startArrowhead) ?? ''),
        ...near(pts[pts.length - 1], pts[pts.length - 2], many(a.endArrowhead) ?? ''),
        ...labelled(pts, labelOf(a)),
      ]
    }
    // No head given is Excalidraw's default, a head at the end; a head only at the start is the arrow the other way.
    const end = a.endArrowhead === undefined ? 'arrow' : a.endArrowhead
    if (!end && a.startArrowhead) pts = [...pts].reverse()
    const part: Obj[] = []
    const headed = !!(end || a.startArrowhead)
    if (!headed) part.push({ type: 'polyline', points: pts, ...dashed(a) })
    else {
      if (pts.length > 2) part.push({ type: 'polyline', points: pts.slice(0, -1), ...dashed(a) })
      part.push({ type: 'arrow', from: pts[pts.length - 2], to: pts[pts.length - 1], ...dashed(a) })
    }
    return [...part, ...labelled(pts, labelOf(a))]
  }

  /** An arrow's label, off the line: above a stretch that lies down, beside one that stands up. */
  const labelled = (pts: XY[], label: string): Obj[] => {
    const part: Obj[] = []
    if (label) {
      const size = Math.round(font * 0.8)
      // A straight stretch (lying or standing) first, then the longest: a label beside a slanted line touches it.
      const score = (j: number) => {
        const [dx, dy] = [Math.abs(pts[j + 1][0] - pts[j][0]), Math.abs(pts[j + 1][1] - pts[j][1])]
        return Math.hypot(dx, dy) * (Math.min(dx, dy) < 2 ? 2 : 1)
      }
      let m = 0
      for (let j = 1; j < pts.length - 1; j++) if (score(j) > score(m)) m = j
      const [p, q] = [pts[m], pts[m + 1]]
      const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      const lying = Math.abs(q[0] - p[0]) >= Math.abs(q[1] - p[1])
      part.push(lying
        ? { type: 'text', at: [round(mx), round(my - size * 0.55)], text: label, size, anchor: 'middle' }
        : { type: 'text', at: [round(mx + size * 0.5), round(my + size * 0.35)], text: label, size, anchor: 'start' })
    }
    return part
  }

  /** One element as steps: a box (and the lines and texts inside it, a class's members), a line, a text, an arrow. */
  const draw = (e: Element | undefined): Obj[] => {
    if (!e || done.has(e)) return []
    done.add(e)
    if (e.type === 'arrow') return arrowOf(e)
    if (e.type === 'line') {
      const pts = (e.points ?? []).map((p) => at(e.x + p[0], e.y + p[1]))
      return pts.length >= 2 ? [{ type: 'polyline', points: pts, ...dashed(e) }] : []
    }
    if (e.type === 'text') {
      const text = e.text ?? labelOf(e)
      if (!text.trim()) return []
      const size = Math.round(Math.max(14, Math.min(font, (e.fontSize ?? 16) * k * 0.95)))
      const [x0, y0] = at(e.x, e.y)
      const w = (e.width ?? 0) * k
      const [x, anchor] = e.textAlign === 'left' ? [x0, 'start'] : e.textAlign === 'right' ? [x0 + w, 'end'] : [x0 + w / 2, 'middle']
      return [{ type: 'text', at: [round(x), round(y0 + ((e.height ?? 0) * k) / 2 + size * 0.35)], text, size, anchor }]
    }
    const parts = shapeOf(e)
    // What lies inside a box that is not a box itself (a class's divider lines and members) comes with it.
    const [x1, y1] = [e.x + (e.width ?? 0), e.y + (e.height ?? 0)]
    for (const inner of rest) {
      if (done.has(inner) || (inner.type !== 'line' && inner.type !== 'text')) continue
      const c = ends(inner)
      if (c.every(([x, y]) => x >= e.x - 1 && x <= x1 + 1 && y >= e.y - 1 && y <= y1 + 1)) parts.push(...draw(inner))
    }
    return parts
  }
  const byId = (id: string | undefined) => (id ? boxes.find((b) => b.id === id) : undefined)

  // Frames (subgraphs) first, dashed, with their title at the top-left corner.
  for (const c of containers) {
    const [x0, y0] = at(c.x, c.y)
    const [w, h] = [round((c.width ?? 0) * k), round((c.height ?? 0) * k)]
    done.add(c)
    steps.push({ type: 'polygon', points: [[x0, y0], [round(x0 + w), y0], [round(x0 + w), round(y0 + h)], [x0, round(y0 + h)]], id: safeId(c.id!), style: { dashed: true, color: '#8C8578' } })
    if (titles.get(c.id!)) steps.push({ type: 'text', at: [round(x0 + 10), round(y0 + font + 6)], text: titles.get(c.id!), size: Math.round(font * 0.85), style: { color: '#5E5A52' } })
  }

  // The title and the frames: what comes before the drawing itself.
  const preamble = steps.length
  const noted = (part: Obj[], i: number) => {
    const note = notes.get(i)
    if (note && part.length) Object.assign(part[0], note.chapter ? { chapter: note.chapter } : {}, note.say ? { say: note.say } : {})
    steps.push(...part)
  }
  if (diagram === 'sequence') {
    // A message's name crossing a lifeline leaves a gap in it (Mermaid paints a white box behind the name).
    // So does the name of a frame (loop, alt): the steps of both are made here only to measure them.
    const frames = boxes.filter((b) => ((b.width ?? 0) * k < 2 || (b.height ?? 0) * k < 2) && labelOf(b)).flatMap(shapeOf)
    const names = [...arrows.flatMap((a) => labelled((a.points ?? []).map((p) => at(a.x + p[0], a.y + p[1])), labelOf(a))), ...frames]
    const gaps = names.map((t) => {
      const [x, y] = t.at as XY
      const [size, chars] = [t.size as number, String(t.text).length]
      const w = chars * size * 0.48
      const x0 = t.anchor === 'middle' ? x - w / 2 : t.anchor === 'end' ? x - w : x
      return { x0: x0 - 4, x1: x0 + w + 4, y0: y - size * 0.9, y1: y + size * 0.3 }
    })
    // Each lifeline grows down with the story: a stretch before each message, drawn just after the message above it.
    const ys = arrows.map((a) => at(a.x, a.y)[1]).sort((a, b) => a - b)
    const stretches: { y: number; steps: Obj[] }[] = []
    for (const line of rest.filter((e) => e.type === 'line' && (e.points?.length ?? 0) === 2 && Math.abs(e.width ?? 0) < 1)) {
      const [[px, py], [, qy]] = (line.points ?? []).map((p) => at(line.x + p[0], line.y + p[1]))
      done.add(line)
      const [from, to] = [Math.min(py, qy), Math.max(py, qy)]
      const cuts = gaps.filter((g) => px > g.x0 && px < g.x1).map((g) => [g.y0, g.y1]).sort((a, b) => a[0] - b[0])
      const marks = [from, ...ys.filter((y) => y > from + 1 && y < to - 1), to]
      for (let m = 0; m < marks.length - 1; m++) {
        const pieces: number[][] = []
        let y = marks[m]
        for (const [c0, c1] of cuts) {
          if (c1 <= y || c0 >= marks[m + 1]) continue
          if (c0 > y) pieces.push([y, c0])
          y = Math.max(y, c1)
        }
        if (y < marks[m + 1]) pieces.push([y, marks[m + 1]])
        stretches.push({ y: marks[m], steps: pieces.map(([a, b]) => ({ type: 'polyline', points: [[round(px), round(a)], [round(px), round(b)]], ...dashed(line) })) })
      }
    }
    // Top to bottom: the people, their lifelines, then each message, note and loop where it happens. A chapter written
    // before a message starts right after the message before it (the first one, at the start: the people are part of
    // it), so the notes and frames between them belong to it.
    const yOf = (e: Element) => at(0, Math.min(e.y, e.y + (e.height ?? 0)))[1]
    type Item = { y: number; x: number; element?: Element; steps?: Obj[] }
    const items: Item[] = [
      ...[...rest, ...arrows].filter((e) => !done.has(e)).map((e) => ({ y: yOf(e), x: e.x, element: e })),
      // a stretch comes right after the message at its top
      ...stretches.map((st) => ({ y: st.y + 0.01, x: 0, steps: st.steps })),
    ].sort((a, b) => a.y - b.y || a.x - b.x)
    let i = 0
    let since = preamble
    for (const item of items) {
      if (item.steps) {
        steps.push(...item.steps)
        continue
      }
      const e = item.element!
      if (done.has(e)) continue
      if (e.type !== 'arrow') {
        steps.push(...draw(e))
        continue
      }
      const part = draw(e)
      const note = notes.get(i++)
      const head = steps.length > since ? steps[since] : part[0]
      if (note && head) Object.assign(head, note.chapter ? { chapter: note.chapter } : {}, note.say ? { say: note.say } : {})
      steps.push(...part)
      since = steps.length
    }
  } else {
    // Each arrow in the order it is written, with the boxes it joins drawn first when they are new.
    arrows.forEach((a, i) => noted([...draw(byId(a.start?.id)), ...draw(a), ...draw(byId(a.end?.id))], i))
    // Boxes no arrow reaches, then whatever is left, from top to bottom.
    for (const b of boxes) steps.push(...draw(b))
    for (const e of [...rest].sort((a, b) => a.y - b.y)) steps.push(...draw(e))
  }
  // The title and the frames open the first chapter instead of making one of their own (a chapter with only a title).
  const first = steps.findIndex((s) => s.chapter)
  if (first > 0 && first === preamble) {
    const { chapter, say } = steps[first]
    Object.assign(steps[0], { chapter }, say ? { say } : {})
    delete steps[first].chapter
    delete steps[first].say
  }

  return {
    id: (title ?? 'mermaid').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'mermaid',
    title: title ?? 'Mermaid',
    width,
    height,
    background: 'plain',
    ...(opts.locale ? { locale: opts.locale } : {}),
    steps,
  }
}
