// Spec 2026-10-28 (Ponte), step 4: the visual reviewer. A recipe that passes the contract can still draw badly: a
// text off the paper at a slider's end, two texts on top of each other, a label crossed by a line. Before a written
// recipe is shown, it is drawn hidden at the controls' default and extreme values and measured; what is wrong goes
// back to the model as a list. findProblems is pure (the checks feed it boxes); reviewScene draws in the DOM.
// Spec 2026-10-29 (evoluir o desenho): a prop is measured as one shape (and its label as a text), a counter as a text
// at its final value, a link as strokes; a moved element where it ends; the switches are toggled like the values.
import { Renderer } from './renderer'
import { combinations, type Scene } from './recipe'

export interface Box { x: number; y: number; w: number; h: number }

export interface Item {
  step: number
  // The recipe step's type: a circle or an ellipse around a text is a highlight, not a line across it.
  type?: string
  kind: 'text' | 'stroke' | 'hatch' | 'fill' | 'marker' | 'shape'
  box: Box
  // text: what it says; stroke: points along the line.
  text?: string
  points?: [number, number][]
}

// How far past the edge counts as off the paper, how much of the smaller text two texts may share, and how many points
// of a line may fall inside a text before it reads as crossed.
const EDGE = 2
const SHARED = 0.2
const CROSSING = 3
// Onda B (spec 2026-11-01): how much of the smaller drawing two props may share before one hides the other — high, so
// a person at a desk or a coin in a hand still passes.
const PILED = 0.5

const area = (b: Box) => Math.max(0, b.w) * Math.max(0, b.h)
function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}
const inside = (b: Box, [x, y]: [number, number]) => x > b.x + 2 && x < b.x + b.w - 2 && y > b.y + 2 && y < b.y + b.h - 2
const said = (i: Item) => (i.text ? ` («${i.text.slice(0, 40)}»)` : '')
// A circle or an ellipse goes around a text (a highlight, not a line across it) only when the whole text fits in its
// box: spec 2026-10-30 (chalk-talk, onda 1) — one that cut through a label used to pass because the label's centre was in.
const around = (line: Item, t: Item) => {
  const [b, c] = [line.box, t.box]
  return (line.type === 'circle' || line.type === 'ellipse') &&
    c.x >= b.x - 2 && c.y >= b.y - 2 && c.x + c.w <= b.x + b.w + 2 && c.y + c.h <= b.y + b.h + 2
}

export interface Problem {
  // The same problem at other values (a text whose number changes) has the same key.
  key: string
  text: string
}

/** What is wrong with one drawing, as sentences the model can act on (steps counted from 1). */
export function findProblems(items: Item[], width: number, height: number): Problem[] {
  const out = new Map<string, string>()
  for (const i of items) {
    const b = i.box
    if (b.x < -EDGE || b.y < -EDGE || b.x + b.w > width + EDGE || b.y + b.h > height + EDGE) {
      out.set(`off:${i.step}`, `step ${i.step + 1}${said(i)} goes off the paper (${width}×${height})`)
    }
  }
  const texts = items.filter((i) => i.kind === 'text')
  for (let a = 0; a < texts.length; a++) {
    for (let b = a + 1; b < texts.length; b++) {
      const [p, q] = [texts[a], texts[b]]
      if (p.step === q.step) continue
      if (overlap(p.box, q.box) > SHARED * Math.min(area(p.box), area(q.box))) {
        out.set(`texts:${p.step}:${q.step}`, `the texts of steps ${p.step + 1}${said(p)} and ${q.step + 1}${said(q)} overlap`)
      }
    }
  }
  for (const t of texts) {
    for (const line of items) {
      if (line.kind !== 'stroke' || line.step === t.step || around(line, t)) continue
      if ((line.points ?? []).filter((pt) => inside(t.box, pt)).length > CROSSING) {
        out.set(`cross:${line.step}:${t.step}`, `a line of step ${line.step + 1} crosses the text of step ${t.step + 1}${said(t)}`)
      }
    }
  }
  for (const t of texts) {
    for (const shape of items) {
      if (shape.kind !== 'shape' || shape.step === t.step) continue
      if (overlap(t.box, shape.box) > SHARED * area(t.box)) {
        out.set(`on:${shape.step}:${t.step}`, `the text of step ${t.step + 1}${said(t)} sits on the drawing of step ${shape.step + 1}`)
      }
    }
  }
  // back-of-napkin 0.1.0: a balloon's bubble (the largest fill its step drew) on the drawing of another step.
  const bubbles = new Map<number, Item>()
  for (const i of items) {
    if (i.kind !== 'fill' || i.type !== 'balloon') continue
    const seen = bubbles.get(i.step)
    if (!seen || area(i.box) > area(seen.box)) bubbles.set(i.step, i)
  }
  for (const bubble of bubbles.values()) {
    for (const shape of items) {
      if (shape.kind !== 'shape' || shape.step === bubble.step) continue
      if (overlap(bubble.box, shape.box) > SHARED * Math.min(area(bubble.box), area(shape.box))) {
        out.set(`balloon:${bubble.step}:${shape.step}`, `the balloon of step ${bubble.step + 1} sits on the drawing of step ${shape.step + 1}`)
      }
    }
  }
  // Onda B: a drawing on top of another (the same person drawn twice in one place, a figure over a figure).
  const shapes = items.filter((i) => i.kind === 'shape')
  for (let a = 0; a < shapes.length; a++) {
    for (let b = a + 1; b < shapes.length; b++) {
      const [p, q] = [shapes[a], shapes[b]]
      if (p.step === q.step) continue
      if (overlap(p.box, q.box) > PILED * Math.min(area(p.box), area(q.box))) {
        out.set(`piled:${p.step}:${q.step}`, `the drawings of steps ${p.step + 1} and ${q.step + 1} sit on each other`)
      }
    }
  }
  return [...out].map(([key, text]) => ({ key, text }))
}

// The combinations moved to recipe.ts (bars scale over them); the reviewer's callers still find them here.
export { combinations }

/** What each step drew, measured (a moved element where it ends). */
export function collect(svg: SVGSVGElement, scene: Scene): Item[] {
  const items: Item[] = []
  for (const el of svg.querySelectorAll<SVGGraphicsElement>('[data-step]')) {
    const step = Number(el.dataset.step)
    const type = el.dataset.type ?? scene.steps[step]?.type
    // A moved element is measured where it ends.
    const [dx, dy] = [Number(el.dataset.dx ?? 0), Number(el.dataset.dy ?? 0)]
    const at = (b: DOMRect): Box => ({ x: b.x + dx, y: b.y + dy, w: b.width, h: b.height })
    // Lottie: the square it plays in, as one shape (what it draws is inside an SVG of its own).
    if (el.dataset.lottie !== undefined) {
      const b = (el.querySelector('[data-box]') as SVGGraphicsElement).getBBox()
      items.push({ step, type, kind: 'shape', box: at(b) })
      continue
    }
    const text = el.querySelector('text')
    if (el.dataset.prop) {
      const parts = [...el.querySelectorAll('path')].map((p) => at(p.getBBox()))
      const x = Math.min(...parts.map((b) => b.x)), y = Math.min(...parts.map((b) => b.y))
      items.push({ step, type, kind: 'shape', box: { x, y, w: Math.max(...parts.map((b) => b.x + b.w)) - x, h: Math.max(...parts.map((b) => b.y + b.h)) - y } })
    }
    if (text) {
      items.push({ step, type, kind: 'text', text: text.textContent ?? '', box: at(text.getBBox()) })
      continue
    }
    if (!(el instanceof SVGPathElement)) continue
    const box = at(el.getBBox())
    if (el.dataset.marker) items.push({ step, type, kind: 'marker', box })
    else if (el.dataset.hatch) items.push({ step, type, kind: 'hatch', box })
    else if ((el.getAttribute('fill') ?? 'none') !== 'none') items.push({ step, type, kind: 'fill', box })
    // A stroke of no width (a light cone's edge, width 0) is not a line anyone sees.
    else if (el.getAttribute('stroke') === 'none' || Number(el.getAttribute('stroke-width') ?? 1) === 0) continue
    else {
      const length = el.getTotalLength()
      const n = Math.min(300, Math.max(2, Math.ceil(length / 6)))
      const points: [number, number][] = []
      for (let k = 0; k <= n; k++) {
        const p = el.getPointAtLength((length * k) / n)
        points.push([p.x + dx, p.y + dy])
      }
      items.push({ step, type, kind: 'stroke', box, points })
    }
  }
  return items
}

export interface Review {
  combos: number
  problems: string[]
  // Each problem's key, in the same order (the same problem at other values keeps its key).
  keys: string[]
}

/** Draws the recipe hidden at each combination and lists what is wrong, with the values where it showed. */
export async function reviewScene(scene: Scene): Promise<Review> {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:900px;visibility:hidden;pointer-events:none'
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  host.append(svg)
  document.body.append(host)
  const found = new Map<string, { text: string; at: string[] }>()
  const combos = combinations(scene)
  try {
    const renderer = new Renderer(svg)
    for (const values of combos) {
      await renderer.render(scene, values, { animate: false, motion: 'rest' })
      const at = Object.entries(values).map(([k, v]) => `${k}=${v}`).join(', ')
      for (const p of findProblems(collect(svg, scene), scene.width, scene.height)) {
        const seen = found.get(p.key)
        found.set(p.key, { text: seen?.text ?? p.text, at: [...(seen?.at ?? []), at] })
      }
    }
  } finally {
    host.remove()
  }
  const all = combos.length
  return {
    combos: all,
    keys: [...found.keys()],
    problems: [...found.values()].map(({ text, at }) => (at.length === all || !at[0] ? text : `${text} (at ${at.join('; ')})`)),
  }
}
