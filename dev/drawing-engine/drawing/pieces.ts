// Spec 2026-10-29 (evoluir o desenho), front 2: the arithmetic of the new pieces, apart from the DOM so the checks run
// it in Node — unfolding repeat and when into the steps actually drawn, where a move starts and goes, where a link
// touches its two elements, and what a counter shows along the way. Pure.
import { interpolate, num, type Scope } from './expr'
import type { Align, Side, Step } from './recipe'

export type XY = [number, number]

export interface Box { x: number; y: number; w: number; h: number }

/** A step to draw, with its scope (`i` inside a repeat), its place inside the recipe step and its id (`id-i` in a repeat). */
export interface Leaf {
  step: Step
  scope: Scope
  path: number[]
  id?: string
  /** The nudge already added to the step (its own and those of the steps around it): a `place` adds it again. */
  nudge?: XY
  /** Onda 1: put by its row, column or grid — not placed nor settled again. */
  arranged?: boolean
}

export const MAX_REPEAT = 50

/** How many times a repeat draws: its `times` rounded and held to 0–50. */
export const repeatTimes = (times: number | string, scope: Scope) =>
  Math.max(0, Math.min(MAX_REPEAT, Math.round(num(times, scope))))

/** A place moved by dx, dy: a number is added to, an expression gets the offset after it. */
const plus = (v: number | string, d: number): number | string =>
  d === 0 ? v : typeof v === 'number' ? Math.round((v + d) * 100) / 100 : `(${v})${d < 0 ? '-' : '+'}${Math.abs(d)}`
const shiftPoint = (p: [number | string, number | string], dx: number, dy: number): [number | string, number | string] => [plus(p[0], dx), plus(p[1], dy)]

/** Spec 2026-10-29 (editar no papel): the step drawn dx, dy further — every place it has, inside a repeat or a when too. */
export function shiftStep(step: Step, dx: number, dy: number): Step {
  switch (step.type) {
    case 'prop': case 'text': case 'card': case 'counter': case 'lottie': return { ...step, at: shiftPoint(step.at, dx, dy) }
    case 'circle': case 'ellipse': return { ...step, center: shiftPoint(step.center, dx, dy) }
    case 'line': case 'arrow': case 'highlight': return { ...step, from: shiftPoint(step.from, dx, dy), to: shiftPoint(step.to, dx, dy) }
    case 'polyline': case 'polygon': case 'curve': return { ...step, points: step.points.map((p) => shiftPoint(p, dx, dy)) }
    case 'plot': return { ...step, box: { ...step.box, x: plus(step.box.x, dx), y: plus(step.box.y, dy) } }
    case 'repeat': return { ...step, step: shiftStep(step.step, dx, dy) }
    case 'row': case 'column': case 'grid': case 'chain': return { ...step, at: shiftPoint(step.at, dx, dy) }
    case 'axis': case 'timeline': case 'brace': return { ...step, from: shiftPoint(step.from, dx, dy), to: shiftPoint(step.to, dx, dy) }
    case 'note': return { ...step, at: shiftPoint(step.at, dx, dy), ...(step.point ? { point: shiftPoint(step.point, dx, dy) } : {}) }
    case 'table': return { ...step, at: shiftPoint(step.at, dx, dy) }
    case 'bars': return { ...step, box: { ...step.box, x: plus(step.box.x, dx), y: plus(step.box.y, dy) } }
    case 'when': return { ...step, steps: step.steps.map((s) => shiftStep(s, dx, dy)) }
    default: return step
  }
}

/** The steps a recipe step draws: a repeat once per `i`, a `when` only when its condition is non-zero. */
export function unfold(step: Step, scope: Scope, path: number[] = []): Leaf[] {
  if (step.nudge) {
    const { nudge, ...rest } = step
    return unfold(shiftStep(rest as Step, nudge[0], nudge[1]), scope, path).map((leaf) => ({
      ...leaf,
      nudge: [(leaf.nudge?.[0] ?? 0) + nudge[0], (leaf.nudge?.[1] ?? 0) + nudge[1]] as XY,
    }))
  }
  if (step.type === 'repeat') {
    return Array.from({ length: repeatTimes(step.times, scope) }, (_, i) =>
      unfold(step.step, { ...scope, i }, [...path, i]).map((leaf) => ({ ...leaf, id: leaf.id && `${leaf.id}-${i}` })),
    ).flat()
  }
  if (step.type === 'when') {
    return num(step.if, scope) !== 0 ? step.steps.flatMap((inner, k) => unfold(inner, scope, [...path, k])) : []
  }
  return [{ step, scope, path, id: step.id }]
}

/** An id as written, with `{i}` (or any `{expr}`) filled in — "coin-{i}" inside a repeat. */
export const ref = (id: string, scope: Scope) => (id.includes('{') ? interpolate(id, scope) : id)

/** The point a move carries to `to`: `at`, `center`, `from` or the first point; null when the step has none. */
export function anchorOf(step: Step, scope: Scope): XY | null {
  const p = (q: [number | string, number | string]): XY => [num(q[0], scope), num(q[1], scope)]
  switch (step.type) {
    case 'prop': case 'text': case 'card': case 'counter': case 'lottie': return p(step.at)
    case 'circle': case 'ellipse': return p(step.center)
    case 'line': case 'arrow': case 'highlight': return p(step.from)
    case 'polyline': case 'polygon': case 'curve': return p(step.points[0])
    case 'plot': return [num(step.box.x, scope), num(step.box.y, scope)]
    case 'row': case 'column': case 'grid': case 'chain': return p(step.at)
    case 'axis': case 'timeline': case 'brace': return p(step.from)
    case 'note': case 'table': return p(step.at)
    case 'bars': return [num(step.box.x, scope), num(step.box.y, scope)]
    default: return null
  }
}

/** Where the line from the box's centre towards `toward` leaves the box, `gap` pixels further out. */
export function edgePoint(box: Box, toward: XY, gap = 0): XY {
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]
  const [dx, dy] = [toward[0] - cx, toward[1] - cy]
  const len = Math.hypot(dx, dy)
  if (len === 0) return [cx, cy]
  const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx)
  const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy)
  const t = Math.min(tx, ty)
  return [cx + dx * t + (dx / len) * gap, cy + dy * t + (dy / len) * gap]
}

/** The ends of a link's arrow: from the edge of `a` to the edge of `b`, along the line between their centres. */
export function linkEnds(a: Box, b: Box, gap = 8): [XY, XY] {
  const ca: XY = [a.x + a.w / 2, a.y + a.h / 2]
  const cb: XY = [b.x + b.w / 2, b.y + b.h / 2]
  return [edgePoint(a, cb, gap), edgePoint(b, ca, gap)]
}

/** Where a link's label sits: beside the middle of the arrow, above it (or to its side when the arrow is upright). */
export function linkLabel(from: XY, to: XY, offset = 16): { at: XY; anchor: 'start' | 'middle' | 'end' } {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const len = Math.hypot(dx, dy) || 1
  let [nx, ny] = [-dy / len, dx / len]
  if (ny > 0 || (ny === 0 && nx < 0)) [nx, ny] = [-nx, -ny]
  const mid: XY = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
  return { at: [mid[0] + nx * offset, mid[1] + ny * offset], anchor: nx > 0.5 ? 'start' : nx < -0.5 ? 'end' : 'middle' }
}

/** A point of a move at `t` (0 to 1): straight, or along a gentle arc that bends upwards. */
export function pointAlong(from: XY, to: XY, t: number, along: 'line' | 'curve' = 'line'): XY {
  if (along === 'line') return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const len = Math.hypot(dx, dy)
  let [nx, ny] = len ? [-dy / len, dx / len] : [0, 0]
  if (ny > 0) [nx, ny] = [-nx, -ny]
  const c: XY = [(from[0] + to[0]) / 2 + nx * len * 0.3, (from[1] + to[1]) / 2 + ny * len * 0.3]
  const u = 1 - t
  return [u * u * from[0] + 2 * u * t * c[0] + t * t * to[0], u * u * from[1] + 2 * u * t * c[1] + t * t * to[1]]
}

/** A counter's value at `p` (0 to 1): whole numbers count in whole steps. */
export const countAt = (value: number, p: number) => (Number.isInteger(value) ? Math.round(value * p) : value * p)

/** What a counter shows for the value `v`: its format with `{v}` (in the recipe's locale), "{v}" by default. */
export const counterText = (format: string | undefined, v: number, scope: Scope, locale?: string) =>
  interpolate(format ?? '{v}', { ...scope, v }, locale)

/** The longest move (its `ms`) among steps, inside repeat and when too: a beat with a slow move lasts as long as it. */
export function longestMove(steps: Step[]): number {
  let ms = 0
  for (const s of steps) {
    if (s.type === 'move' && s.ms) ms = Math.max(ms, s.ms)
    else if (s.type === 'repeat') ms = Math.max(ms, longestMove([s.step]))
    else if (s.type === 'when') ms = Math.max(ms, longestMove(s.steps))
  }
  return ms
}

// ---------- Onda 1 (spec 2026-10-30, chalk-talk): positions said in relation to what is drawn ----------

const round = (v: number) => Math.round(v * 100) / 100
const area = (b: Box) => Math.max(0, b.w) * Math.max(0, b.h)
function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** How far a box must go to sit on `side` of `target`, `gap` apart, lined up along that side by `align`. */
export function placeDelta(self: Box, target: Box, side: Side, gap = 24, align: Align = 'center'): XY {
  const line = (start: number, size: number, own: number) =>
    align === 'start' ? start : align === 'end' ? start + size - own : start + (size - own) / 2
  const [x, y] =
    side === 'below' ? [line(target.x, target.w, self.w), target.y + target.h + gap]
      : side === 'above' ? [line(target.x, target.w, self.w), target.y - gap - self.h]
        : side === 'right' ? [target.x + target.w + gap, line(target.y, target.h, self.h)]
          : [target.x - gap - self.w, line(target.y, target.h, self.h)]
  return [round(x - self.x), round(y - self.y)]
}

/** Where each box of a row, column or grid goes (as offsets), from the top-left corner `at`. A grid centres each box in
 * a cell as large as the largest box; a row or column lines them up across by `align`. */
export function arrangeDeltas(kind: 'row' | 'column' | 'grid', boxes: Box[], at: XY, gap = 24, align: Align = 'center', columns = 1): XY[] {
  if (!boxes.length) return []
  if (kind === 'grid') {
    const cols = Math.max(1, columns)
    const cw = Math.max(...boxes.map((b) => b.w)), ch = Math.max(...boxes.map((b) => b.h))
    return boxes.map((b, i) => {
      const [c, r] = [i % cols, Math.floor(i / cols)]
      return [round(at[0] + c * (cw + gap) + (cw - b.w) / 2 - b.x), round(at[1] + r * (ch + gap) + (ch - b.h) / 2 - b.y)]
    })
  }
  const row = kind === 'row'
  const cross = Math.max(...boxes.map((b) => (row ? b.h : b.w)))
  let next = row ? at[0] : at[1]
  return boxes.map((b) => {
    const [size, other] = row ? [b.w, b.h] : [b.h, b.w]
    const off = align === 'start' ? 0 : align === 'end' ? cross - other : (cross - other) / 2
    const [x, y] = row ? [next, at[1] + off] : [at[0] + off, next]
    next += size + gap
    return [round(x - b.x), round(y - b.y)]
  })
}

export interface ChainOptions { gap?: number | 'auto'; direction?: 'right' | 'down'; wrap?: boolean }

/** Onda B (spec 2026-11-01): where each piece of a chain goes (as offsets) and how its pieces fall into lines, from the
 * top-left corner `at`. With `gap: 'auto'` the pieces spread over what is left of the paper (`margin` from its edge),
 * at least `MIN_CHAIN_GAP` apart and at most `MAX_CHAIN_GAP`; when they do not fit and `wrap` is on, they go on as many
 * lines as needed, each spread the same way. Pieces stand on a common line (their bottoms aligned): a row; or, going
 * `down`, they are centred on a common axis: a column. */
export const MIN_CHAIN_GAP = 16
export const MAX_CHAIN_GAP = 240
export const CHAIN_LINE_GAP = 90
export function chainLayout(boxes: Box[], at: XY, paper: { w: number; h: number }, opts: ChainOptions = {}, margin = 30): { deltas: XY[]; lines: number[][] } {
  if (!boxes.length) return { deltas: [], lines: [] }
  const down = opts.direction === 'down'
  const along = (b: Box) => (down ? b.h : b.w)
  const room = (down ? paper.h - at[1] : paper.w - at[0]) - margin
  const spread = (sizes: number[]) => {
    if (opts.gap !== undefined && opts.gap !== 'auto') return opts.gap
    if (sizes.length < 2) return MIN_CHAIN_GAP
    return Math.min(MAX_CHAIN_GAP, Math.max(MIN_CHAIN_GAP, (room - sizes.reduce((a, b) => a + b, 0)) / (sizes.length - 1)))
  }
  // The lines: one, unless the pieces do not fit at the smallest gap and wrapping is asked for.
  const lines: number[][] = [[]]
  let used = 0
  boxes.forEach((b, i) => {
    const line = lines[lines.length - 1]
    const need = (line.length ? MIN_CHAIN_GAP : 0) + along(b)
    if (opts.wrap && line.length && used + need > room) {
      lines.push([i])
      used = along(b)
    } else {
      line.push(i)
      used += need
    }
  })
  const deltas: XY[] = new Array(boxes.length)
  let cross = down ? at[0] : at[1]
  for (const line of lines) {
    const gap = spread(line.map((i) => along(boxes[i])))
    const thick = Math.max(...line.map((i) => (down ? boxes[i].w : boxes[i].h)))
    let next = down ? at[1] : at[0]
    for (const i of line) {
      const b = boxes[i]
      const [x, y] = down ? [cross + (thick - b.w) / 2, next] : [next, cross + thick - b.h]
      deltas[i] = [round(x - b.x), round(y - b.y)]
      next += along(b) + gap
    }
    cross += thick + CHAIN_LINE_GAP
  }
  return { deltas, lines }
}

/** The arrow from one line of a chain to the next, through the gap between the lines: in a row, out of the last
 * piece's right side, down to the middle of the gap, back left and down into the first piece of the next line; going
 * `down`, out of the last piece's bottom, right to the middle of the gap, up and down into the next column's first
 * piece. The arrowhead goes at the last point. */
export function chainTurn(last: Box, first: Box, down = false, gap = 8): XY[] {
  if (down) {
    const [lx, fx] = [last.x + last.w / 2, first.x + first.w / 2]
    const [below, above] = [last.y + last.h + 24, first.y - 24]
    const midX = (last.x + last.w + first.x) / 2
    return [[lx, last.y + last.h + gap], [lx, below], [midX, below], [midX, above], [fx, above], [fx, first.y - gap]]
  }
  const right = last.x + last.w + 24
  const midY = (last.y + last.h + first.y) / 2
  const fx = first.x + first.w / 2
  return [[last.x + last.w + gap, last.y + last.h / 2], [right, last.y + last.h / 2], [right, midY], [fx, midY], [fx, first.y - gap]]
}

/** How far a box that leaves the paper must go to come back, `margin` from the edge it crossed (centred when it is
 * larger than the paper). A box inside the paper does not move. */
export function fitDelta(box: Box, width: number, height: number, margin = 30): XY {
  const axis = (start: number, size: number, room: number) =>
    size > room - 2 * margin ? (start < 0 || start + size > room ? (room - size) / 2 - start : 0)
      : start < 0 ? margin - start
        : start + size > room ? room - margin - (start + size)
          : 0
  return [round(axis(box.x, box.w, width)), round(axis(box.y, box.h, height))]
}

/** How far down (else up) a text must go so it covers no other text by more than 20% of the smaller, within `max`
 * and the paper; 0 when no such place is near. */
export function clearDelta(box: Box, others: Box[], height: number, max = 60, step = 4): number {
  const covers = (b: Box) => others.some((o) => overlap(b, o) > 0.2 * Math.min(area(b), area(o)))
  if (!covers(box)) return 0
  for (let d = step; d <= max; d += step) {
    for (const dy of [d, -d]) {
      const moved = { ...box, y: box.y + dy }
      if (moved.y >= 0 && moved.y + moved.h <= height && !covers(moved)) return dy
    }
  }
  return 0
}

/** The values an axis marks: those given, or `ticks` equal parts of the domain (5 by default). */
export function axisValues(domain: [number, number], ticks?: number | number[]): number[] {
  if (Array.isArray(ticks)) return ticks
  const n = ticks ?? 5
  return n === 0 ? [] : Array.from({ length: n + 1 }, (_, k) => round(domain[0] + ((domain[1] - domain[0]) * k) / n))
}

/** Where `v` falls on the line from `from` to `to` over `domain`; null outside it. */
export function onLine(from: XY, to: XY, domain: [number, number], v: number): XY | null {
  const t = (v - domain[0]) / (domain[1] - domain[0])
  if (!Number.isFinite(t) || t < -1e-9 || t > 1 + 1e-9) return null
  return [round(from[0] + (to[0] - from[0]) * t), round(from[1] + (to[1] - from[1]) * t)]
}

/** The side numbers and texts go on: under a line that runs across, left of a line that runs up or down (unit vector). */
export function outside(from: XY, to: XY): XY {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const l = Math.hypot(dx, dy) || 1
  let n: XY = [-dy / l, dx / l]
  if (Math.abs(dx) >= Math.abs(dy) ? n[1] < 0 : n[0] > 0) n = [-n[0], -n[1]]
  return [n[0] || 0, n[1] || 0]
}
