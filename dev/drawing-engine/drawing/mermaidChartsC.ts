// Spec 2026-10-30 (chalk-talk, o Mermaid inteiro), group C: cynefin, eventmodeling, railroad, swimlanes and wardley.
// cynefin, railroad and swimlanes come through Mermaid's own parser; eventmodeling (Mermaid lays it out as it reads,
// with a real browser) and wardley (its lexer refuses accented letters) are read here, line by line. One group of steps
// per thing the source declares, so a `%% #` before that line opens a chapter there.

import {
  arrow, assemble, BLUE, box, circle, clean, curve, GREY, INK, line, notesOf, polygon, polyline, RED, STROKES, text, W,
  widthOf, wrap, type Group, type MermaidDiagram, type Obj, type XY,
} from './mermaidKit'

type Db = MermaidDiagram['db']
const body = (source: string) => source.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('%%')).slice(1)

// ---------- cynefin ----------
const DOMAINS = ['complex', 'complicated', 'chaotic', 'clear', 'confusion'] as const
const DOMAIN_NAMES: Record<string, string> = { complex: 'Complex', complicated: 'Complicated', clear: 'Clear', chaotic: 'Chaotic', confusion: 'Confusion' }
function cynefin(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => (DOMAINS as readonly string[]).includes(l) || /-->/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const domains = db.getDomains() as Map<string, { name: string; items: { label: string }[] }>
  const transitions = db.getTransitions() as { from: string; to: string; label?: string }[]
  const top = title ? 130 : 80
  const s = 500
  const [x0, y0] = [(W - s) / 2, top]
  const half = s / 2
  // complex top left, complicated top right, chaotic bottom left, clear bottom right; confusion in the middle
  const spot: Record<string, XY> = { complex: [x0, y0], complicated: [x0 + half, y0], chaotic: [x0, y0 + half], clear: [x0 + half, y0 + half] }
  const centre: XY = [x0 + half, y0 + half]
  const mid = (d: string): XY => (d === 'confusion' ? centre : [spot[d][0] + half / 2, spot[d][1] + half / 2])
  const before: Obj[] = [box(x0, y0, s, s), curve([[x0 + half, y0], [x0 + half - 14, y0 + half / 2], [x0 + half, y0 + half - 50]]), curve([[x0 + half, y0 + half + 50], [x0 + half + 14, y0 + half * 1.5], [x0 + half, y0 + s]]),
    curve([[x0, y0 + half], [x0 + half / 2, y0 + half + 12], [x0 + half - 70, y0 + half]]), curve([[x0 + half + 70, y0 + half], [x0 + half * 1.5, y0 + half - 12], [x0 + s, y0 + half]])]
  const order = body(source).map((l) => l.trim()).filter((l) => (DOMAINS as readonly string[]).includes(l) || /-->/.test(l))
  // A transition goes around the outside of the square between two domains side by side, through the confusion
  // between opposite ones; its name beside the way.
  const col = (d: string) => (d === 'complex' || d === 'chaotic' ? 0 : 1)
  const rowOf = (d: string) => (d === 'complex' || d === 'complicated' ? 0 : 1)
  const around = (from: string, to: string, label: string): Obj[] => {
    if (from === 'confusion' || to === 'confusion' || (col(from) !== col(to) && rowOf(from) !== rowOf(to))) {
      const [a, b] = [mid(from), mid(to)]
      const bend: XY = [centre[0] + (b[1] - a[1]) * 0.18, centre[1] - (b[0] - a[0]) * 0.18]
      return [curve([a, bend, b], { color: RED }), ...(label ? [text([bend[0], bend[1] + 60], label, 17, 'middle', RED)] : [])]
    }
    const [a, b] = [mid(from), mid(to)]
    const out = 30
    let pts: XY[]
    let at: XY
    let anchor: 'start' | 'middle' | 'end' = 'middle'
    if (col(from) === col(to)) {
      const x = col(from) === 0 ? x0 - out : x0 + s + out
      pts = [[col(from) === 0 ? x0 : x0 + s, a[1]], [x, a[1]], [x, b[1]], [col(from) === 0 ? x0 + 4 : x0 + s - 4, b[1]]]
      at = [x + (col(from) === 0 ? -8 : 8), (a[1] + b[1]) / 2]
      anchor = col(from) === 0 ? 'end' : 'start'
    } else {
      const y = rowOf(from) === 0 ? y0 - out : y0 + s + out
      pts = [[a[0], rowOf(from) === 0 ? y0 : y0 + s], [a[0], y], [b[0], y], [b[0], rowOf(from) === 0 ? y0 + 4 : y0 + s - 4]]
      at = [(a[0] + b[0]) / 2, y + (rowOf(from) === 0 ? -10 : 24)]
    }
    return [polyline(pts.slice(0, -1), { color: RED }), arrow(pts[2], pts[3], { color: RED }), ...(label ? [text(at, label, 17, anchor, RED)] : [])]
  }
  const groups: Group[] = []
  let t = 0
  for (const l of order) {
    if (/-->/.test(l)) {
      const tr = transitions[t++]
      if (!tr) continue
      groups.push({ steps: around(tr.from, tr.to, clean(tr.label)) })
      continue
    }
    const d = domains.get(l)
    const items = d?.items ?? []
    if (l === 'confusion') {
      groups.push({ name: DOMAIN_NAMES.confusion, steps: [{ type: 'ellipse', center: centre, rx: 70, ry: 44, style: { fill: '#FFF6C8' } }, text([centre[0], centre[1] - 6], DOMAIN_NAMES.confusion, 20, 'middle', GREY), ...items.slice(0, 2).map((it, k) => text([centre[0], centre[1] + 16 + k * 18], clean(it.label), 15, 'middle'))] })
      continue
    }
    // the name in the outer corner, the items from there towards the middle (which the confusion takes)
    const [x, y] = spot[l]
    const right = x > x0
    const low = y > y0
    const color = STROKES[DOMAINS.indexOf(l as (typeof DOMAINS)[number]) % STROKES.length]
    const tx = right ? x + half - 20 : x + 20
    const anchor = right ? 'end' : 'start'
    const steps: Obj[] = [text([tx, low ? y + half - 22 : y + 34], DOMAIN_NAMES[l], 26, anchor, color)]
    const rows = items.flatMap((it) => wrap(clean(it.label), 18, half - 110).map((w, j) => (j ? '  ' : '· ') + w))
    rows.forEach((w, k) => steps.push(text([tx, low ? y + half - 60 - (rows.length - 1 - k) * 22 : y + 68 + k * 22], w, 18, anchor)))
    groups.push({ name: DOMAIN_NAMES[l], steps })
  }
  return assemble('cynefin', title, y0 + s + 70, before, groups, notes, locale)
}

// ---------- eventmodeling ----------
const EM_TYPES: Record<string, 'ui' | 'processor' | 'command' | 'readmodel' | 'event'> = {
  ui: 'ui', pcr: 'processor', processor: 'processor', cmd: 'command', command: 'command', rmo: 'readmodel', readmodel: 'readmodel', evt: 'event', event: 'event',
}
const EM_LANE: Record<string, number> = { ui: 0, processor: 0, command: 1, readmodel: 1, event: 2 }
// Event modeling's own colours: commands blue, events orange, read models green, screens white, processors violet
const EM_FILL: Record<string, string> = { ui: '#FFFFFF', processor: '#D9B8FF', command: '#A8C1FF', readmodel: '#93E2AE', event: '#FFD08A' }
function eventmodeling(source: string, _db: Db, locale?: string): Obj {
  const FRAME = /^(tf|timeframe|rf|resetframe)\s+(\S+)\s+(\w+)\s+([^\s{`]+)/
  const notes = notesOf(source, (l) => FRAME.test(l))
  const title = notes.title ?? body(source).map((l) => l.trim().match(/^title\s+(.+)$/)?.[1]).find(Boolean)
  const frames = body(source).map((l) => l.trim().match(FRAME)).filter((m): m is RegExpMatchArray => !!m).map((m) => {
    const type = EM_TYPES[m[3]] ?? 'ui'
    const full = m[4]
    const dot = full.lastIndexOf('.')
    return { reset: m[1].startsWith('r'), type, ns: dot > 0 ? full.slice(0, dot) : '', name: dot > 0 ? full.slice(dot + 1) : full }
  })
  // a lane per kind of thing, and per namespace inside it, in the order they appear
  const laneKey = (f: (typeof frames)[number]) => `${EM_LANE[f.type]}|${f.ns}`
  const lanes = [...new Set(frames.map(laneKey))].sort((a, b) => Number(a.split('|')[0]) - Number(b.split('|')[0]))
  const top = title ? 110 : 60
  const laneH = Math.min(120, 440 / Math.max(1, lanes.length))
  const left = 170
  const colW = Math.min(150, (W - left - 30) / Math.max(1, frames.length))
  const laneName = (k: string) => {
    const [kind, ns] = k.split('|')
    const base = ['UI / Automation', 'Command / Read Model', 'Events'][Number(kind)]
    return ns ? `${ns} · ${base.split(' / ')[0]}` : base
  }
  const before: Obj[] = lanes.flatMap((k, i) => [
    line([30, top + i * laneH], [W - 20, top + i * laneH], { color: GREY, dashed: true }),
    ...wrap(laneName(k), 17, left - 50).map((t, j) => text([36, top + i * laneH + 30 + j * 20], t, 17, 'start', GREY)),
  ])
  before.push(line([30, top + lanes.length * laneH], [W - 20, top + lanes.length * laneH], { color: GREY, dashed: true }))
  const boxes: { x: number; y: number; w: number; h: number }[] = []
  const groups: Group[] = frames.map((f, i) => {
    const lane = lanes.indexOf(laneKey(f))
    const b = { x: left + i * colW + 6, y: top + lane * laneH + 12, w: colW - 12, h: laneH - 24 }
    boxes.push(b)
    const steps: Obj[] = [box(b.x, b.y, b.w, b.h, { fill: EM_FILL[f.type] })]
    // a name in CamelCase breaks between its words
    wrap(clean(f.name).replace(/([a-zà-ú])([A-ZÀ-Ú])/g, '$1 $2'), 16, b.w - 10).forEach((t, k) => steps.push(text([b.x + b.w / 2, b.y + 26 + k * 19], t, 16, 'middle')))
    // the flow from the frame before, unless this one resets it
    const prev = boxes[i - 1]
    if (prev && !f.reset) {
      const a: XY = [prev.x + prev.w, prev.y + prev.h / 2]
      const c: XY = [b.x, b.y + b.h / 2]
      steps.unshift(a[1] === c[1] ? arrow(a, c, { color: INK }) : curve([a, [(a[0] + c[0]) / 2, a[1]], [(a[0] + c[0]) / 2, c[1]], c]), ...(a[1] === c[1] ? [] : [arrow([c[0] - 10, c[1]], c)]))
    }
    return { steps }
  })
  return assemble('eventmodeling', title, top + lanes.length * laneH + 40, before, groups, notes, locale)
}

// ---------- swimlanes ----------
function swimlanes(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /^subgraph\b/.test(l) || /--|==|-\.-/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const vertices = db.getVertices() as Map<string, { id: string; text?: string; type?: string }>
  const edges = db.getEdges() as { start: string; end: string; text?: string; stroke?: string; type?: string }[]
  const lanes = (db.getSubGraphs() as { id: string; title: string; nodes: string[] }[]).slice().reverse().reverse()
  const dir = String(db.getDirection?.() ?? 'TB')
  const across = dir === 'LR' || dir === 'RL'
  const ids = [...vertices.keys()]
  const laneOf = new Map<string, number>()
  lanes.forEach((l, i) => l.nodes.forEach((n) => laneOf.set(n, i)))
  // a node's step along the flow: how far it is from where the flow starts (a way back does not push it further)
  const depth = new Map<string, number>()
  const starts = ids.filter((n) => !edges.some((e) => e.end === n && e.start !== n))
  const queue = (starts.length ? starts : ids.slice(0, 1)).map((n) => (depth.set(n, 0), n))
  while (queue.length) {
    const n = queue.shift()!
    for (const e of edges) if (e.start === n && !depth.has(e.end)) {
      depth.set(e.end, depth.get(n)! + 1)
      queue.push(e.end)
    }
  }
  for (const n of ids) if (!depth.has(n)) depth.set(n, 0)
  const steps = Math.max(0, ...depth.values()) + 1
  const top = title ? 110 : 60
  const n = Math.max(1, lanes.length)
  const laneSize = across ? Math.min(150, 460 / n) : Math.min(260, 820 / n)
  const along = across ? (W - 200) / steps : Math.min(110, 460 / steps)
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>()
  const used = new Map<string, number>()
  for (const id of ids) {
    const lane = laneOf.get(id) ?? 0
    const d = depth.get(id)!
    const key = `${lane}|${d}`
    const k = used.get(key) ?? 0
    used.set(key, k + 1)
    const [w, h] = [Math.min(150, (across ? along : laneSize) - 30), 56]
    const [cx, cy] = across ? [170 + d * along + along / 2, top + lane * laneSize + laneSize / 2 + 8 + k * 64] : [40 + lane * laneSize + laneSize / 2 + k * 20, top + 60 + d * along + along / 2]
    pos.set(id, { x: cx - w / 2, y: cy - h / 2, w, h })
  }
  const before: Obj[] = []
  const groups: Group[] = []
  const laneSteps = (i: number): Obj[] => {
    const l = lanes[i]
    if (across) return [box(30, top + i * laneSize, W - 60, laneSize, { color: GREY, dashed: true }), text([42, top + i * laneSize + 30], clean(l.title || l.id), 20, 'start', BLUE)]
    return [box(40 + i * laneSize, top, laneSize, 60 + steps * along, { color: GREY, dashed: true }), text([40 + i * laneSize + laneSize / 2, top + 32], clean(l.title || l.id), 20, 'middle', BLUE)]
  }
  const nodeSteps = (id: string): Obj[] => {
    const p = pos.get(id)!
    const v = vertices.get(id)!
    const label = clean(v.text ?? id)
    const [cx, cy] = [p.x + p.w / 2, p.y + p.h / 2]
    const shape = v.type === 'diamond' ? polygon([[cx, p.y - 6], [p.x + p.w + 6, cy], [cx, p.y + p.h + 6], [p.x - 6, cy]])
      : v.type === 'circle' ? circle([cx, cy], p.h / 2 + 4)
        : v.type === 'stadium' || v.type === 'round' ? curve([[p.x + 20, p.y], [p.x + p.w - 20, p.y], [p.x + p.w, cy], [p.x + p.w - 20, p.y + p.h], [p.x + 20, p.y + p.h], [p.x, cy], [p.x + 20, p.y]])
          : box(p.x, p.y, p.w, p.h)
    return [shape, ...wrap(label, 17, p.w - 8).map((t, k, all) => text([cx, cy + 6 - ((all.length - 1) * 19) / 2 + k * 19], t, 17, 'middle'))]
  }
  const drawn = new Set<string>()
  const node = (id: string) => (drawn.has(id) || !pos.has(id) ? [] : (drawn.add(id), nodeSteps(id)))
  let e = 0
  for (const l of body(source).map((x) => x.trim())) {
    const lane = l.match(/^subgraph\s+([\w-]+)/)?.[1]
    if (lane) {
      const i = lanes.findIndex((x) => x.id === lane)
      if (i >= 0) groups.push({ name: clean(lanes[i].title || lanes[i].id), steps: [...laneSteps(i), ...lanes[i].nodes.slice().reverse().flatMap(node)] })
    } else if (/--|==|-\.-/.test(l)) {
      // a line may hold several edges (A --> B --> C)
      const count = Math.max(1, (l.match(/--|==|-\.-/g) ?? []).length)
      const part: Obj[] = []
      for (let k = 0; k < count && e < edges.length; k++, e++) {
        const ed = edges[e]
        const [a, b] = [pos.get(ed.start), pos.get(ed.end)]
        if (!a || !b) continue
        part.push(...node(ed.start), ...node(ed.end))
        const style = ed.stroke === 'dotted' ? { dashed: true } : ed.stroke === 'thick' ? { width: 4 } : undefined
        const forward = across ? a.x + a.w <= b.x : a.y + a.h <= b.y
        let way: XY[]
        let at: XY
        if (forward) {
          const [p, q]: XY[] = across ? [[a.x + a.w, a.y + a.h / 2], [b.x, b.y + b.h / 2]] : [[a.x + a.w / 2, a.y + a.h], [b.x + b.w / 2, b.y]]
          const straight = across ? Math.abs(p[1] - q[1]) < 2 : Math.abs(p[0] - q[0]) < 2
          way = straight ? [p, q] : across ? [p, [(p[0] + q[0]) / 2, p[1]], [(p[0] + q[0]) / 2, q[1]], q] : [p, [p[0], (p[1] + q[1]) / 2], [q[0], (p[1] + q[1]) / 2], q]
          // beside the bend, a third of the way down: clear of the line between two lanes
          at = straight ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 10] : [way[1][0] + 8, way[1][1] + (way[2][1] - way[1][1]) * 0.3 + 6]
        } else {
          // a way back goes around, over the nodes (left of them, top to bottom)
          if (across) {
            const y = Math.min(a.y, b.y) - 22
            way = [[a.x + a.w / 2, a.y], [a.x + a.w / 2, y], [b.x + b.w / 2, y], [b.x + b.w / 2, b.y]]
            at = [(a.x + b.x + b.w) / 2, y - 8]
          } else {
            const x = Math.min(a.x, b.x) - 22
            way = [[a.x, a.y + a.h / 2], [x, a.y + a.h / 2], [x, b.y + b.h / 2], [b.x, b.y + b.h / 2]]
            at = [x - 6, (a.y + b.y + b.h) / 2]
          }
        }
        if (ed.type === 'arrow_open') part.push(polyline(way, style))
        else {
          if (way.length > 2) part.push(polyline(way.slice(0, -1), style))
          part.push(arrow(way[way.length - 2], way[way.length - 1], style))
        }
        if (clean(ed.text)) part.push(text(at, clean(ed.text), 16, forward && way.length === 2 ? 'middle' : !forward && !across ? 'end' : 'start', GREY))
      }
      groups.push({ steps: part })
    }
  }
  const rest = ids.flatMap(node)
  if (rest.length) groups.push({ steps: rest })
  const height = across ? top + n * laneSize + 30 : top + 60 + steps * along + 30
  return assemble('swimlanes', title, height, before, groups, notes, locale)
}

// ---------- railroad ----------
type Rail =
  | { type: 'terminal'; value: string } | { type: 'nonterminal'; name: string } | { type: 'special'; value?: string; text?: string }
  | { type: 'sequence'; elements: Rail[] } | { type: 'choice'; alternatives: Rail[] } | { type: 'optional'; element: Rail }
  | { type: 'repetition'; element: Rail; min: number; max: number | null } | { type: 'group'; element: Rail } | { type: string; [k: string]: unknown }
interface Laid { w: number; up: number; down: number; draw: (x: number, y: number) => Obj[] }
const GAP = 18
function lay(r: Rail): Laid {
  const leaf = (label: string, round: boolean, color?: string): Laid => {
    const w = widthOf(label, 18) + 26
    return {
      w, up: 18, down: 18,
      draw: (x, y) => [round ? curve([[x + 16, y - 17], [x + w - 16, y - 17], [x + w, y], [x + w - 16, y + 17], [x + 16, y + 17], [x, y], [x + 16, y - 17]]) : box(x, y - 17, w, 34), text([x + w / 2, y + 6], label, 18, 'middle', color)],
    }
  }
  switch (r.type) {
    case 'terminal': return leaf(String((r as { value: string }).value), true, BLUE)
    case 'nonterminal': return leaf(String((r as { name: string }).name), false)
    case 'special': return leaf(`? ${String((r as { value?: string; text?: string }).value ?? (r as { text?: string }).text ?? '')} ?`, false, GREY)
    case 'group': return lay((r as { element: Rail }).element)
    case 'sequence': {
      const parts = (r as { elements: Rail[] }).elements.map(lay)
      return {
        w: parts.reduce((s, p) => s + p.w, 0) + GAP * Math.max(0, parts.length - 1), up: Math.max(18, ...parts.map((p) => p.up)), down: Math.max(18, ...parts.map((p) => p.down)),
        draw: (x, y) => {
          const out: Obj[] = []
          let cx = x
          parts.forEach((p, i) => {
            if (i) out.push(line([cx - GAP, y], [cx, y]))
            out.push(...p.draw(cx, y))
            cx += p.w + GAP
          })
          return out
        },
      }
    }
    case 'choice':
    case 'optional': {
      const alts = r.type === 'choice' ? (r as { alternatives: Rail[] }).alternatives.map(lay) : [undefined, lay((r as { element: Rail }).element)]
      const inner = Math.max(...alts.map((a) => a?.w ?? 0), 20)
      const w = inner + 48
      // rows: the first alternative on the track, the others below
      const rows: number[] = []
      let below = 0
      alts.forEach((a, i) => {
        if (i === 0) {
          rows.push(0)
          below = a ? a.down : 0
        } else {
          below += 14 + (a ? a.up : 0)
          rows.push(below)
          below += a ? a.down : 0
        }
      })
      return {
        w, up: Math.max(18, alts[0]?.up ?? 0), down: Math.max(18, below),
        draw: (x, y) => {
          const out: Obj[] = []
          alts.forEach((a, i) => {
            const ry = y + rows[i]
            const ax = x + 24 + (inner - (a?.w ?? 0)) / 2
            if (i === 0) out.push(line([x, y], [ax, y]), line([ax + (a?.w ?? 0), y], [x + w, y]))
            else {
              out.push(curve([[x, y], [x + 12, y + 6], [x + 12, ry - 8], [x + 24, ry]]), line([x + 24, ry], [ax, ry]), line([ax + (a?.w ?? 0), ry], [x + w - 24, ry]), curve([[x + w - 24, ry], [x + w - 12, ry - 8], [x + w - 12, y + 6], [x + w, y]]))
            }
            if (a) out.push(...a.draw(ax, ry))
          })
          return out
        },
      }
    }
    case 'repetition': {
      const rep = r as { element: Rail; min: number; max: number | null }
      const a = lay(rep.element)
      const w = a.w + 48
      const zero = rep.min === 0
      return {
        w, up: a.up + (zero ? 18 : 0), down: a.down + 22,
        draw: (x, y) => {
          const out: Obj[] = [line([x, y], [x + 24, y]), ...a.draw(x + 24, y), line([x + 24 + a.w, y], [x + w, y])]
          // the way back, under it; with min 0 a way around, over it
          const by = y + a.down + 14
          out.push(curve([[x + w - 24, y], [x + w - 12, y + 8], [x + w - 12, by - 6], [x + w - 24, by]]), line([x + w - 24, by], [x + 24, by]), curve([[x + 24, by], [x + 12, by - 6], [x + 12, y + 8], [x + 24, y]]))
          if (zero) {
            const ty = y - a.up - 12
            out.push(curve([[x, y], [x + 10, y - 6], [x + 10, ty + 6], [x + 22, ty]]), line([x + 22, ty], [x + w - 22, ty]), curve([[x + w - 22, ty], [x + w - 10, ty + 6], [x + w - 10, y - 6], [x + w, y]]))
          }
          if (rep.max !== null && rep.max !== undefined && Number.isFinite(rep.max) && rep.max > 1) out.push(text([x + w / 2, by + 18], `${rep.min}..${rep.max}`, 14, 'middle', GREY))
          return out
        },
      }
    }
    default: return leaf(String((r as { value?: string }).value ?? r.type), false, GREY)
  }
}
function railroad(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /^[\w-]+\s*(=|::=|<-)/.test(l))
  const title = notes.title ?? (clean(db.getTitle?.() ?? db.getDiagramTitle?.()) || undefined)
  const rules = db.getRules() as { name: string; definition: Rail }[]
  const top = title ? 110 : 60
  const groups: Group[] = []
  let y = top
  let widest = 0
  for (const r of rules) {
    const laid = lay(r.definition)
    widest = Math.max(widest, laid.w)
    const ty = y + 26 + laid.up
    const x = 70
    groups.push({
      name: r.name,
      steps: [text([40, y + 18], r.name, 21, 'start', BLUE), circle([x - 10, ty], 5, { fill: INK }), line([x - 5, ty], [x + 10, ty]), ...laid.draw(x + 10, ty), line([x + 10 + laid.w, ty], [x + 30 + laid.w, ty]), line([x + 30 + laid.w, ty - 9], [x + 30 + laid.w, ty + 9]), line([x + 36 + laid.w, ty - 9], [x + 36 + laid.w, ty + 9])],
    })
    y = ty + laid.down + 30
  }
  // a long rule makes the paper wider (it is drawn scaled down), never cut
  return assemble('railroad', title, y + 10, [], groups, notes, locale, Math.max(W, widest + 160))
}

// ---------- wardley ----------
function wardley(source: string, _db: Db, locale?: string): Obj {
  const lines = body(source).map((l) => l.trim())
  const NODE = /^(anchor|component)\s+(.+?)\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\](.*)$/
  const LINK = /^(.+?)\s*(-\.->|-->|->|\+<>|\+<|\+'[^']*'>|\+>)\s*(.+?)(?:\s*;\s*(.+))?$/
  const notes = notesOf(source, (l) => NODE.test(l) || LINK.test(l) || /^(evolve|note)\b/.test(l))
  const title = notes.title ?? lines.map((l) => l.match(/^title\s+(.+)$/)?.[1]).find(Boolean)
  const unq = (s: string) => s.trim().replace(/^"|"$/g, '')
  const stages = lines.map((l) => l.match(/^evolution\s+(.+)$/)?.[1]).find(Boolean)?.split('->').map((s) => unq(s)) ?? ['Genesis', 'Custom', 'Product', 'Commodity']
  const nodes = new Map<string, { vis: number; evo: number; anchor: boolean; deco: string }>()
  for (const l of lines) {
    const m = l.match(NODE)
    if (m) nodes.set(unq(m[2]), { vis: Number(m[3]), evo: Number(m[4]), anchor: m[1] === 'anchor', deco: m[5].match(/\((\w+)\)/)?.[1] ?? '' })
  }
  const top = title ? 110 : 60
  const [left, right, bottom] = [110, 860, top + 440]
  const xOf = (evo: number) => left + evo * (right - left)
  const yOf = (vis: number) => bottom - vis * (bottom - top - 20)
  const pt = (locale ?? '').startsWith('pt')
  const before: Obj[] = [arrow([left, bottom], [right + 10, bottom]), arrow([left, bottom], [left, top]), text([left - 12, top + 14], pt ? 'visível' : 'visible', 17, 'end', GREY), text([left - 12, bottom - 4], pt ? 'invisível' : 'invisible', 17, 'end', GREY)]
  // each name goes on the side (right, or left) that fewer links cross
  const linked = lines.map((l) => l.match(LINK)).filter((m): m is RegExpMatchArray => !!m && !NODE.test(m.input ?? ''))
  const segments: [XY, XY][] = linked.flatMap((m) => {
    const [a, b] = [nodes.get(unq(m[1])), nodes.get(unq(m[3]))]
    return a && b ? [[[xOf(a.evo), yOf(a.vis)], [xOf(b.evo), yOf(b.vis)]] as [XY, XY]] : []
  })
  // the dashed lines between the stages count too
  stages.forEach((_, i) => i && segments.push([[left + (i / stages.length) * (right - left), top + 10], [left + (i / stages.length) * (right - left), bottom]]))
  const crosses = (x0: number, y0: number, x1: number, y1: number) => segments.filter(([p, q]) => {
    // the segment against the box: sampled, enough at this size
    for (let k = 0; k <= 24; k++) {
      const [x, y] = [p[0] + ((q[0] - p[0]) * k) / 24, p[1] + ((q[1] - p[1]) * k) / 24]
      if (x > x0 && x < x1 && y > y0 && y < y1) return true
    }
    return false
  }).length
  /** Where a node's name goes: right, left, under, over or a corner of it, whichever fewer lines cross (in that order on a tie). */
  const placeName = (x: number, y: number, label: string, size: number): { at: XY; anchor: 'start' | 'middle' | 'end' } => {
    const w = widthOf(label, size)
    const spots: { at: XY; anchor: 'start' | 'middle' | 'end'; box: [number, number, number, number] }[] = [
      { at: [x + 14, y + 7], anchor: 'start', box: [x + 12, y - 14, x + 14 + w, y + 8] },
      { at: [x - 14, y + 7], anchor: 'end', box: [x - 14 - w, y - 14, x - 12, y + 8] },
      { at: [x, y + 30], anchor: 'middle', box: [x - w / 2, y + 12, x + w / 2, y + 34] },
      { at: [x, y - 14], anchor: 'middle', box: [x - w / 2, y - 34, x + w / 2, y - 10] },
      { at: [x + 10, y + 30], anchor: 'start', box: [x + 8, y + 12, x + 10 + w, y + 34] },
      { at: [x + 10, y - 14], anchor: 'start', box: [x + 8, y - 34, x + 10 + w, y - 10] },
      { at: [x - 10, y + 30], anchor: 'end', box: [x - 10 - w, y + 12, x - 8, y + 34] },
      { at: [x - 10, y - 14], anchor: 'end', box: [x - 10 - w, y - 34, x - 8, y - 10] },
    ]
    let best = spots[0]
    let fewest = Infinity
    for (const sp of spots) {
      const n = crosses(...sp.box)
      if (n < fewest) [best, fewest] = [sp, n]
    }
    return best
  }
  stages.forEach((s, i) => {
    const x = left + ((i + 0.5) / stages.length) * (right - left)
    before.push(text([x, bottom + 26], s, 17, 'middle', GREY))
    if (i) before.push(line([left + (i / stages.length) * (right - left), top + 10], [left + (i / stages.length) * (right - left), bottom], { color: GREY, dashed: true }))
  })
  const at = (name: string): XY | undefined => {
    const n = nodes.get(unq(name))
    return n ? [xOf(n.evo), yOf(n.vis)] : undefined
  }
  const groups: Group[] = []
  for (const l of lines) {
    const node = l.match(NODE)
    if (node) {
      const name = unq(node[2])
      const n = nodes.get(name)!
      const [x, y] = [xOf(n.evo), yOf(n.vis)]
      // a decorator (build, buy…) goes with the name
      const label = n.deco ? `${name} (${n.deco})` : name
      const spot = placeName(x, y, label, n.anchor ? 22 : 19)
      groups.push({ steps: n.anchor ? [text(spot.at, name, 22, spot.anchor, BLUE)] : [circle([x, y], 8, { fill: '#FFFFFF' }), text(spot.at, label, 19, spot.anchor)] })
      continue
    }
    const ev = l.match(/^evolve\s+(.+?)\s+([\d.]+)$/)
    if (ev) {
      const p = at(ev[1])
      if (p) {
        const q: XY = [xOf(Number(ev[2])), p[1]]
        groups.push({ steps: [arrow([p[0] + 10, p[1]], [q[0] - 10, q[1]], { color: RED, dashed: true }), circle(q, 8, { color: RED }), text([q[0] + 14, q[1] + 7], unq(ev[1]), 19, 'start', RED)] })
      }
      continue
    }
    const note = l.match(/^note\s+"([^"]*)"\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]/)
    if (note) {
      groups.push({ steps: [text([xOf(Number(note[3])), yOf(Number(note[2]))], note[1], 17, 'start', GREY)] })
      continue
    }
    const link = l.match(LINK)
    if (link && !/^(title|size|evolution|annotations?|pipeline)\b/.test(l)) {
      const [a, b] = [at(link[1]), at(link[3])]
      if (!a || !b) continue
      const dashed = link[2] === '-.->'
      const flow = link[2].startsWith('+')
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const len = Math.hypot(dx, dy) || 1
      const [p, q]: XY[] = [[a[0] + (dx / len) * 9, a[1] + (dy / len) * 9], [b[0] - (dx / len) * 9, b[1] - (dy / len) * 9]]
      const style = { ...(dashed ? { dashed: true } : {}), ...(flow ? { color: BLUE } : { color: INK }) }
      const steps: Obj[] = [flow ? arrow(link[2] === '+<' ? q : p, link[2] === '+<' ? p : q, style) : line(p, q, style)]
      if (link[4]) steps.push(text([(p[0] + q[0]) / 2 + 8, (p[1] + q[1]) / 2 - 6], clean(link[4]), 15, 'start', GREY))
      groups.push({ steps })
    }
  }
  return assemble('wardley', title, bottom + 50, before, groups, notes, locale)
}

/** The translators of group C, by kind. */
export const TRANSLATORS_C: Record<string, (source: string, db: Db, locale?: string) => Obj> = { cynefin, eventmodeling, swimlanes, railroad, wardley }
/** Group C's keywords, by kind; eventmodeling and wardley are read here, without Mermaid's parser. */
export const CHART_KINDS_C: Record<string, string> = {
  'cynefin-beta': 'cynefin', cynefin: 'cynefin', eventmodeling: 'eventmodeling', 'swimlane-beta': 'swimlanes', swimlane: 'swimlanes',
  'railroad-beta': 'railroad', 'railroad-ebnf-beta': 'railroad', 'railroad-abnf-beta': 'railroad', 'railroad-peg-beta': 'railroad',
  'wardley-beta': 'wardley', wardley: 'wardley',
}
/** The kinds read here, not by Mermaid's parser. */
export const READ_HERE = new Set(['sankey', 'eventmodeling', 'wardley'])
