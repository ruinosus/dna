// Spec 2026-10-30 (chalk-talk, o Mermaid inteiro), group B: sankey, block, packet, treemap, radar, requirement, C4,
// architecture, ishikawa, venn and treeView — read through Mermaid's own parser and drawn with chalk-talk's pieces, as
// mermaidCharts.ts does for group A. Each translator gives one group of steps per thing the source declares, so a
// `%% #` written before that line opens a chapter there.

import {
  arrow, assemble, BLUE, box, circle, clean, FILLS, GREY, INK, line, notesOf, polygon, polyline, RED, STROKES, text, W,
  wrap, type Group, type MermaidDiagram, type Obj, type XY,
} from './mermaidKit'

type Db = MermaidDiagram['db']
const indentOf = (raw: string) => raw.match(/^\s*/)![0].length
/** The lines of the source that say something (no blank lines, no comments), the keyword's line left out. */
const body = (source: string) => source.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('%%')).slice(1)
const centerOf = (b: { x: number; y: number; w: number; h: number }): XY => [b.x + b.w / 2, b.y + b.h / 2]
/** Where the line from the middle of `a` towards the middle of `b` leaves `a`'s box. */
function edgeOf(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): XY {
  const [ax, ay] = centerOf(a)
  const [bx, by] = centerOf(b)
  const [dx, dy] = [bx - ax, by - ay]
  if (!dx && !dy) return [ax, ay]
  const t = Math.min(dx ? a.w / 2 / Math.abs(dx) : Infinity, dy ? a.h / 2 / Math.abs(dy) : Infinity)
  return [ax + dx * t, ay + dy * t]
}
/** An arrow between two boxes, side to side, with its label beside the middle. */
function link(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, label?: string, style?: Obj): Obj[] {
  const [p, q] = [edgeOf(a, b), edgeOf(b, a)]
  const steps: Obj[] = [arrow(p, q, style)]
  if (label) {
    // a third of the way from where it leaves, beside the line: clear of the box it reaches (and of a frame around it)
    const [mx, my] = [p[0] + (q[0] - p[0]) * 0.35, p[1] + (q[1] - p[1]) * 0.35]
    const lying = Math.abs(q[0] - p[0]) >= Math.abs(q[1] - p[1])
    if (lying) {
      // over the line, in lines that fit between the boxes
      const lines = wrap(label, 17, Math.max(40, Math.abs(q[0] - p[0]) - 10))
      lines.forEach((t, k) => steps.push(text([(p[0] + q[0]) / 2, my - 10 - (lines.length - 1 - k) * 19], t, 17, 'middle', GREY)))
    } else steps.push(text([mx + 10, my + 6], label, 17, 'start', GREY))
  }
  return steps
}
/** A box with lines of text inside, the first bigger. */
function card(x: number, y: number, w: number, lines: { t: string; size?: number; color?: string }[], style?: Obj): { steps: Obj[]; h: number } {
  const rows = lines.flatMap((l) => wrap(l.t, l.size ?? 18, w - 20).map((t) => ({ ...l, t })))
  const h = 16 + rows.reduce((s, r) => s + (r.size ?? 18) * 1.3, 0)
  const steps: Obj[] = [box(x, y, w, h, style)]
  let cy = y + 8
  for (const r of rows) {
    cy += (r.size ?? 18) * 1.3
    steps.push(text([x + w / 2, cy - (r.size ?? 18) * 0.3], r.t, r.size ?? 18, 'middle', r.color))
  }
  return { steps, h }
}

// ---------- sankey ----------
/** One CSV line: fields split by commas, "quoted" ones may hold commas and "" for a quote. */
function csv(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted && c === '"' && line[i + 1] === '"') {
      cur += '"'
      i++
    } else if (c === '"') quoted = !quoted
    else if (c === ',' && !quoted) {
      out.push(cur.trim())
      cur = ''
    } else cur += c
  }
  out.push(cur.trim())
  return out
}
/** Read here, not by Mermaid: its sankey lexer (11.17) refuses any accented letter, even in quotes. */
function sankey(source: string, _db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => csv(l).length >= 3)
  const links = body(source).map((l) => csv(l.trim())).filter((f) => f.length >= 3 && f[2] !== '' && !Number.isNaN(Number(f[2]))).map(([a, b, v]) => ({ s: a, t: b, v: Number(v) }))
  const names = [...new Set(links.flatMap((l) => [l.s, l.t]))]
  // a node's column: the longest way from a source
  const depth = new Map(names.map((n) => [n, 0]))
  for (let pass = 0; pass < names.length; pass++) for (const l of links) depth.set(l.t, Math.max(depth.get(l.t)!, depth.get(l.s)! + 1))
  const cols = Math.max(...depth.values()) + 1
  const flow = (n: string) => Math.max(links.filter((l) => l.t === n).reduce((s, l) => s + l.v, 0), links.filter((l) => l.s === n).reduce((s, l) => s + l.v, 0))
  const title = notes.title
  const top = title ? 110 : 60
  const [left, right, height] = [120, 760, 420]
  const gap = 18
  const byCol = Array.from({ length: cols }, (_, c) => names.filter((n) => depth.get(n) === c))
  const k = Math.min(...byCol.map((ns) => (height - gap * (ns.length - 1)) / Math.max(1, ns.reduce((s, n) => s + flow(n), 0))))
  const pos = new Map<string, { x: number; y: number; h: number; out: number; in: number }>()
  byCol.forEach((ns, c) => {
    const total = ns.reduce((s, n) => s + flow(n) * k, 0) + gap * (ns.length - 1)
    let y = top + (height - total) / 2
    for (const n of ns) {
      const h = flow(n) * k
      pos.set(n, { x: left + (cols > 1 ? (c / (cols - 1)) * (right - left) : 0), y, h, out: 0, in: 0 })
      y += h + gap
    }
  })
  const color = new Map(names.map((n, i) => [n, i]))
  const drawn = new Set<string>()
  const node = (n: string): Obj[] => {
    if (drawn.has(n)) return []
    drawn.add(n)
    const p = pos.get(n)!
    const last = depth.get(n) === cols - 1
    return [box(p.x, p.y, 14, Math.max(2, p.h), { fill: FILLS[color.get(n)! % FILLS.length] }), text([last ? p.x + 22 : p.x - 8, p.y + p.h / 2 + 7], n, 20, last ? 'start' : 'end')]
  }
  const bez = (a: XY, b: XY, n = 12): XY[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const mx = (a[0] + b[0]) / 2
    // a cubic from a to b, both ends lying flat
    const x = (1 - t) ** 3 * a[0] + 3 * (1 - t) ** 2 * t * mx + 3 * (1 - t) * t ** 2 * mx + t ** 3 * b[0]
    const y = (1 - t) ** 3 * a[1] + 3 * (1 - t) ** 2 * t * a[1] + 3 * (1 - t) * t ** 2 * b[1] + t ** 3 * b[1]
    return [x, y]
  })
  const groups: Group[] = links.map((l) => {
    const [a, b] = [pos.get(l.s)!, pos.get(l.t)!]
    const w = l.v * k
    const [y0, y1] = [a.y + a.out, b.y + b.in]
    a.out += w
    b.in += w
    const topEdge = bez([a.x + 14, y0], [b.x, y1])
    const bottom = bez([a.x + 14, y0 + w], [b.x, y1 + w]).reverse()
    const band = polygon([...topEdge, ...bottom], { fill: FILLS[color.get(l.s)! % FILLS.length], color: GREY, opacity: 0.8 })
    const [mx, my] = [(a.x + b.x) / 2 + 7, (y0 + y1) / 2 + w / 2 + 6]
    return { steps: [...node(l.s), band, ...(w > 16 ? [text([mx, my], l.v.toLocaleString(locale), 16, 'middle', INK)] : []), ...node(l.t)] }
  })
  return assemble('sankey', title, top + height + 40, [], groups, notes, locale)
}

// ---------- block ----------
function block(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /--|==|-\.-/.test(l))
  const title = notes.title
  const columns = Math.max(1, Number(db.getColumns?.('root')) || 0) || 3
  const blocks = (db.getBlocks() as { id: string; label?: string; type: string; widthInColumns?: number; children?: unknown[] }[])
  const edges = db.getEdges() as { start: string; end: string; label?: string; pattern?: string; arrowTypeEnd?: string }[]
  const top = title ? 110 : 60
  const cw = Math.min(220, 800 / columns)
  const x0 = (W - cw * columns) / 2
  const rowH = 110
  const at = new Map<string, { x: number; y: number; w: number; h: number }>()
  let col = 0
  let row = 0
  for (const b of blocks) {
    const span = Math.min(columns, b.widthInColumns ?? 1)
    if (col + span > columns) {
      col = 0
      row++
    }
    if (b.type !== 'space') at.set(b.id, { x: x0 + col * cw + 10, y: top + row * rowH, w: span * cw - 20, h: 70 })
    col += span
    if (col >= columns) {
      col = 0
      row++
    }
  }
  const shapes: Obj[] = []
  for (const b of blocks) {
    const p = at.get(b.id)
    if (!p) continue
    const label = clean(b.label ?? b.id)
    if (b.type === 'circle') shapes.push(circle(centerOf(p), Math.min(p.w, p.h) / 2))
    else if (b.type === 'diamond') shapes.push(polygon([[p.x + p.w / 2, p.y], [p.x + p.w, p.y + p.h / 2], [p.x + p.w / 2, p.y + p.h], [p.x, p.y + p.h / 2]]))
    else shapes.push(box(p.x, p.y, p.w, p.h))
    shapes.push(text([p.x + p.w / 2, p.y + p.h / 2 + 7], label, 21, 'middle'))
  }
  const groups: Group[] = edges.map((e) => {
    const [a, b] = [at.get(e.start), at.get(e.end)]
    return { steps: a && b ? link(a, b, clean(e.label) || undefined, e.pattern === 'dotted' ? { dashed: true } : undefined) : [] }
  })
  return assemble('block', title, top + (row + 1) * rowH + 30, shapes, groups, notes, locale)
}

// ---------- packet ----------
function packet(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /^(\d+(-\d+)?|\+\d+)\s*:/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const rows = db.getPacket() as { start: number; end: number; bits: number; label: string }[][]
  const top = title ? 120 : 70
  const [x0, bw, rowH] = [66, 24, 74]
  const groups: Group[] = []
  rows.forEach((fields, r) => {
    const y = top + r * (rowH + 30)
    for (const f of fields) {
      const [s, e] = [f.start % 32, f.end % 32]
      const x = x0 + s * bw
      const w = (e - s + 1) * bw
      const lines = wrap(clean(f.label), 18, w - 8)
      groups.push({ steps: [
        box(x, y, w, rowH, { fill: FILLS[groups.length % FILLS.length] }),
        text([x + 3, y - 4], String(f.start), 14, 'start', GREY),
        ...(e > s ? [text([x + w - 3, y - 4], String(f.end), 14, 'end', GREY)] : []),
        ...lines.map((t, k) => text([x + w / 2, y + rowH / 2 + 6 - ((lines.length - 1) * 20) / 2 + k * 20], t, 18, 'middle')),
      ] })
    }
  })
  return assemble('packet', title, top + rows.length * (rowH + 30) + 20, [], groups, notes, locale)
}

// ---------- treemap ----------
interface TreeNode { name: string; value?: number; children?: TreeNode[] }
const sumOf = (n: TreeNode): number => n.value ?? (n.children ?? []).reduce((s, c) => s + sumOf(c), 0)
/** Rectangles for `items` in the box, each with an area as its value (squarified, row by row along the shorter side). */
function squarify<T>(items: { v: number; item: T }[], x: number, y: number, w: number, h: number): { item: T; x: number; y: number; w: number; h: number }[] {
  const out: { item: T; x: number; y: number; w: number; h: number }[] = []
  let rest = [...items].filter((i) => i.v > 0).sort((a, b) => b.v - a.v)
  const total = rest.reduce((s, i) => s + i.v, 0) || 1
  let scale = (w * h) / total
  while (rest.length) {
    const side = Math.min(w, h)
    const worst = (row: typeof rest) => {
      const s = row.reduce((a, i) => a + i.v * scale, 0)
      return Math.max(...row.map((i) => Math.max((side * side * i.v * scale) / (s * s), (s * s) / (side * side * i.v * scale))))
    }
    let row = [rest[0]]
    while (row.length < rest.length && worst([...row, rest[row.length]]) <= worst(row)) row = [...row, rest[row.length]]
    const s = row.reduce((a, i) => a + i.v * scale, 0)
    const thick = s / side
    let off = 0
    for (const i of row) {
      const len = (i.v * scale) / thick
      if (w >= h) out.push({ item: i.item, x, y: y + off, w: thick, h: len })
      else out.push({ item: i.item, x: x + off, y, w: len, h: thick })
      off += len
    }
    if (w >= h) {
      x += thick
      w -= thick
    } else {
      y += thick
      h -= thick
    }
    rest = rest.slice(row.length)
    scale = rest.length ? (w * h) / rest.reduce((a, i) => a + i.v, 0) : scale
  }
  return out
}
function treemap(source: string, db: Db, locale?: string): Obj {
  const lines = body(source)
  const first = lines.length ? indentOf(lines[0]) : 0
  const notes = notesOf(source, (_l, raw) => indentOf(raw) === first)
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const root = db.getRoot() as TreeNode
  const top = title ? 110 : 60
  const [x0, w, h] = [60, 780, 440]
  const groups: Group[] = []
  const draw = (n: TreeNode, r: { x: number; y: number; w: number; h: number }, depth: number, color: number, steps: Obj[]) => {
    const kids = n.children ?? []
    if (!kids.length) {
      steps.push(box(r.x + 3, r.y + 3, r.w - 6, r.h - 6, { fill: FILLS[color % FILLS.length] }))
      const size = Math.max(13, Math.min(22, r.w / 7, r.h / 3))
      if (r.w > 40 && r.h > 30) {
        steps.push(text([r.x + r.w / 2, r.y + r.h / 2], clean(n.name), size, 'middle'))
        if (n.value !== undefined) steps.push(text([r.x + r.w / 2, r.y + r.h / 2 + size * 1.1], n.value.toLocaleString(locale), size * 0.8, 'middle', GREY))
      }
      return
    }
    steps.push(box(r.x + 2, r.y + 2, r.w - 4, r.h - 4, { color: STROKES[color % STROKES.length], dashed: depth > 0 }))
    steps.push(text([r.x + 10, r.y + 24], clean(n.name), 19, 'start', STROKES[color % STROKES.length]))
    for (const c of squarify(kids.map((k) => ({ v: sumOf(k), item: k })), r.x + 6, r.y + 32, r.w - 12, r.h - 38)) draw(c.item, c, depth + 1, color, steps)
  }
  const tops = root.name ? [root] : root.children ?? []
  squarify(tops.map((t, i) => ({ v: sumOf(t), item: { t, i } })), x0, top, w, h).sort((a, b) => a.item.i - b.item.i).forEach((r) => {
    const steps: Obj[] = []
    draw(r.item.t, r, 0, r.item.i, steps)
    groups.push({ name: clean(r.item.t.name), steps })
  })
  return assemble('treemap', title, top + h + 40, [], groups, notes, locale)
}

// ---------- radar ----------
function radar(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /^curve\b/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const axes = db.getAxes() as { name: string; label: string }[]
  const curves = db.getCurves() as { label: string; entries: number[] }[]
  const opt = db.getOptions() as { ticks?: number; max?: number | null; min?: number; graticule?: string }
  const max = opt.max ?? Math.max(...curves.flatMap((c) => c.entries), 1)
  const min = opt.min ?? 0
  const top = title ? 110 : 60
  const R = 180
  const [cx, cy] = [W / 2 - 80, top + R + 30]
  const at = (i: number, v: number): XY => {
    const a = -Math.PI / 2 + (i / axes.length) * 2 * Math.PI
    const r = ((v - min) / Math.max(1e-9, max - min)) * R
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  }
  const before: Obj[] = []
  const ticks = opt.ticks ?? 5
  for (let t = 1; t <= ticks; t++) {
    const v = min + ((max - min) * t) / ticks
    before.push(opt.graticule === 'polygon' ? polygon(axes.map((_, i) => at(i, v)), { color: GREY }) : circle([cx, cy], (R * t) / ticks, { color: GREY }))
  }
  axes.forEach((a, i) => {
    const p = at(i, max)
    before.push(line([cx, cy], p, { color: GREY }))
    const out = at(i, max + (max - min) * 0.14)
    before.push(text([out[0], out[1] + 7], clean(a.label || a.name), 21, Math.abs(out[0] - cx) < 10 ? 'middle' : out[0] > cx ? 'start' : 'end'))
  })
  const groups: Group[] = curves.map((c, k) => ({
    name: undefined,
    steps: [
      polygon(c.entries.map((v, i) => at(i, v)), { color: STROKES[k % STROKES.length], fill: FILLS[k % FILLS.length], opacity: 0.7 }),
      box(W - 190, top + 30 + k * 36, 22, 22, { fill: FILLS[k % FILLS.length], color: STROKES[k % STROKES.length] }),
      text([W - 158, top + 48 + k * 36], clean(c.label), 20),
    ],
  }))
  return assemble('radar', title, cy + R + 60, before, groups, notes, locale)
}

// ---------- requirement ----------
function requirement(source: string, db: Db, locale?: string): Obj {
  const DECL = /^(requirement|functionalRequirement|interfaceRequirement|performanceRequirement|physicalRequirement|designConstraint|element)\s/
  const notes = notesOf(source, (l) => DECL.test(l) || /\s-\s*\w+\s*->|<-\s*\w+\s*-/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  // Mermaid keeps them in Maps
  const values = <T>(m: Map<string, T> | Record<string, T>): T[] => (m instanceof Map ? [...m.values()] : Object.values(m))
  const reqs = values(db.getRequirements() as Map<string, { name: string; type: string; requirementId?: string; text?: string; risk?: string; verifyMethod?: string }>)
  const els = values(db.getElements() as Map<string, { name: string; type?: string; docRef?: string }>)
  const rels = db.getRelationships() as { type: string; src: string; dst: string }[]
  const top = title ? 110 : 60
  const cw = Math.min(240, 820 / Math.max(reqs.length, els.length, 1) - 20)
  const row = (n: number) => (W - n * (cw + 20) + 20) / 2
  const boxes = new Map<string, { x: number; y: number; w: number; h: number }>()
  const order = body(source).map((l) => l.trim()).filter((l) => DECL.test(l)).map((l) => l.split(/\s+/)[1])
  const groups: Group[] = []
  let maxH = 0
  const made = new Map<string, Obj[]>()
  reqs.forEach((r, i) => {
    const x = row(reqs.length) + i * (cw + 20)
    const c = card(x, top, cw, [
      { t: `«${r.type}»`, size: 15, color: GREY }, { t: r.name, size: 21, color: BLUE },
      ...(r.requirementId ? [{ t: `id: ${r.requirementId}`, size: 16 }] : []), ...(r.text ? [{ t: r.text, size: 17 }] : []),
      ...(r.risk ? [{ t: `risco: ${r.risk}`, size: 15, color: r.risk.toLowerCase() === 'high' ? RED : GREY }] : []),
      ...(r.verifyMethod ? [{ t: `verifica: ${r.verifyMethod}`, size: 15, color: GREY }] : []),
    ])
    boxes.set(r.name, { x, y: top, w: cw, h: c.h })
    maxH = Math.max(maxH, c.h)
    made.set(r.name, c.steps)
  })
  const elY = top + maxH + 110
  let elH = 0
  els.forEach((e, i) => {
    const x = row(els.length) + i * (cw + 20)
    const c = card(x, elY, cw, [{ t: '«element»', size: 15, color: GREY }, { t: e.name, size: 21, color: BLUE }, ...(e.type ? [{ t: `tipo: ${e.type}`, size: 16 }] : []), ...(e.docRef ? [{ t: e.docRef, size: 15, color: GREY }] : [])])
    boxes.set(e.name, { x, y: elY, w: cw, h: c.h })
    elH = Math.max(elH, c.h)
    made.set(e.name, c.steps)
  })
  for (const name of order) groups.push({ steps: made.get(name) ?? [] })
  for (const r of rels) {
    const [a, b] = [boxes.get(r.src), boxes.get(r.dst)]
    groups.push({ steps: a && b ? link(a, b, `«${r.type}»`, { dashed: true }) : [] })
  }
  return assemble('requirement', title, elY + elH + 40, [], groups, notes, locale)
}

// ---------- C4 ----------
function c4(source: string, db: Db, locale?: string): Obj {
  const SHAPE = /^(Person|System|Container|Component|Node|Deployment_Node|SystemDb|SystemQueue|ContainerDb|ContainerQueue|ComponentDb|ComponentQueue)(_Ext)?\s*\(/
  const BOUNDARY = /^(Boundary|Enterprise_Boundary|System_Boundary|Container_Boundary|Node|Deployment_Node)\s*\(.*\{\s*$/
  const REL = /^(Rel|BiRel|Rel_[A-Za-z]+)\s*\(/
  const notes = notesOf(source, (l) => SHAPE.test(l) || BOUNDARY.test(l) || REL.test(l))
  const title = notes.title ?? (clean(db.getTitle?.()) || undefined)
  const shapes = (db.getC4ShapeArray() as { alias: string; label: { text: string }; typeC4Shape: { text: string }; descr?: { text: string }; parentBoundary: string }[])
  const boundaries = (db.getBoundaries('global') as { alias: string; label: { text: string }; parentBoundary: string }[]).filter((b) => b.alias !== 'global')
  const rels = db.getRels() as { from: string; to: string; label: { text: string } }[]
  const top = title ? 110 : 60
  const cw = 190
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>()
  // the people on top, then each boundary as a frame with its shapes, then the shapes outside any boundary
  const people = shapes.filter((s) => s.typeC4Shape.text.startsWith('person') && s.parentBoundary === 'global')
  const free = shapes.filter((s) => !s.typeC4Shape.text.startsWith('person') && s.parentBoundary === 'global')
  let y = top
  // wide gaps between boxes: a relation's name fits between them
  const gapX = 80
  const rowOf = (list: typeof shapes, yy: number, h: number) => {
    const x0 = (W - list.length * (cw + gapX) + gapX) / 2
    list.forEach((s, i) => pos.set(s.alias, { x: x0 + i * (cw + gapX), y: yy, w: cw, h }))
  }
  if (people.length) {
    rowOf(people, y, 120)
    y += 170
  }
  const frames = new Map<string, { x: number; y: number; w: number; h: number }>()
  for (const b of boundaries) {
    const inside = shapes.filter((s) => s.parentBoundary === b.alias)
    const w = Math.max(240, inside.length * (cw + gapX) - gapX + 48)
    frames.set(b.alias, { x: (W - w) / 2, y, w, h: 150 })
    rowOf(inside, y + 44, 90)
    y += 180
  }
  if (free.length) {
    rowOf(free, y, 90)
    y += 130
  }
  const shapeSteps = (s: (typeof shapes)[number]): Obj[] => {
    const p = pos.get(s.alias)!
    const kind = s.typeC4Shape.text
    const ext = kind.endsWith('_ext')
    if (kind.startsWith('person')) {
      return [{ type: 'prop', name: 'person', at: [p.x + p.w / 2, p.y + 40], size: 70 }, text([p.x + p.w / 2, p.y + 98], clean(s.label.text), 21, 'middle', ext ? GREY : BLUE), ...(clean(s.descr?.text) ? [text([p.x + p.w / 2, p.y + 120], clean(s.descr!.text), 15, 'middle', GREY)] : [])]
    }
    const c = card(p.x, p.y, p.w, [{ t: clean(s.label.text), size: 20, color: ext ? GREY : BLUE }, { t: `[${kind.replace(/_ext$/, '')}]`, size: 14, color: GREY }, ...(clean(s.descr?.text) ? [{ t: clean(s.descr!.text), size: 15 }] : [])], ext ? { dashed: true } : undefined)
    p.h = c.h
    return c.steps
  }
  const groups: Group[] = []
  let r = 0
  for (const l of body(source).map((x) => x.trim())) {
    const alias = l.match(/\(\s*([^,\s)]+)/)?.[1]
    if (BOUNDARY.test(l) && alias && frames.has(alias)) {
      const f = frames.get(alias)!
      const b = boundaries.find((x) => x.alias === alias)!
      groups.push({ name: clean(b.label.text), steps: [box(f.x, f.y, f.w, f.h, { color: GREY, dashed: true }), text([f.x + 12, f.y + 26], clean(b.label.text), 19, 'start', GREY)] })
    } else if (SHAPE.test(l) && alias && pos.has(alias)) {
      groups.push({ steps: shapeSteps(shapes.find((s) => s.alias === alias)!) })
    } else if (REL.test(l)) {
      const rel = rels[r++]
      const [a, b] = rel ? [pos.get(rel.from), pos.get(rel.to)] : []
      groups.push({ steps: a && b ? link(a, b, clean(rel!.label.text) || undefined) : [] })
    }
  }
  return assemble('c4', title, y + 20, [], groups, notes, locale)
}

// ---------- architecture ----------
const ICONS: Record<string, string> = { database: 'database', db: 'database', server: 'server', cloud: 'cloud', internet: 'cloud', disk: 'database', storage: 'database', queue: 'queue', phone: 'phone', computer: 'computer' }
function architecture(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /^(group|service|junction)\s/.test(l) || /:[LRTB]\s*(--|<|>)/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const services = db.getServices() as { id: string; icon?: string; title?: string; in?: string }[]
  const junctions = (db.getJunctions?.() ?? []) as { id: string; in?: string }[]
  const groupsOf = db.getGroups() as { id: string; icon?: string; title?: string; in?: string }[]
  const edges = db.getEdges() as { lhsId: string; lhsDir: string; rhsId: string; rhsDir: string; title?: string; lhsInto?: boolean; rhsInto?: boolean }[]
  // a grid from the sides the edges leave: `a:L -- R:b` puts b to the left of a
  const cell = new Map<string, [number, number]>()
  const ids = [...services.map((s) => s.id), ...junctions.map((j) => j.id)]
  const step: Record<string, [number, number]> = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] }
  const taken = (c: [number, number]) => [...cell.values()].some((d) => d[0] === c[0] && d[1] === c[1])
  for (const start of ids) {
    if (cell.has(start)) continue
    let c: [number, number] = [0, cell.size ? Math.max(...[...cell.values()].map((v) => v[1])) + 1 : 0]
    while (taken(c)) c = [c[0] + 1, c[1]]
    cell.set(start, c)
    for (let changed = true; changed;) {
      changed = false
      for (const e of edges) {
        for (const [from, dir, to] of [[e.lhsId, e.lhsDir, e.rhsId], [e.rhsId, e.rhsDir, e.lhsId]] as const) {
          if (!cell.has(from) || cell.has(to)) continue
          const [fx, fy] = cell.get(from)!
          let next: [number, number] = [fx + step[dir][0], fy + step[dir][1]]
          while (taken(next)) next = [next[0] + step[dir][0] || next[0] + 1, next[1] + step[dir][1]]
          cell.set(to, next)
          changed = true
        }
      }
    }
  }
  const xs = [...cell.values()].map((c) => c[0])
  const ys = [...cell.values()].map((c) => c[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const top = title ? 120 : 70
  const cw = Math.min(200, 760 / (maxX - minX + 1))
  const ch = 150
  const x0 = (W - cw * (maxX - minX + 1)) / 2
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>()
  for (const [id, [cx, cy]] of cell) pos.set(id, { x: x0 + (cx - minX) * cw + 24, y: top + 20 + (cy - minY) * ch + 20, w: cw - 48, h: 92 })
  const sideOf = (id: string, d: string): XY => {
    const p = pos.get(id)!
    return d === 'L' ? [p.x, p.y + p.h / 2] : d === 'R' ? [p.x + p.w, p.y + p.h / 2] : d === 'T' ? [p.x + p.w / 2, p.y] : [p.x + p.w / 2, p.y + p.h]
  }
  const frameOf = (g: string) => {
    const members = [...services, ...junctions].filter((s) => s.in === g).map((s) => pos.get(s.id)!).filter(Boolean)
    if (!members.length) return undefined
    const [x, y] = [Math.min(...members.map((m) => m.x)) - 16, Math.min(...members.map((m) => m.y)) - 40]
    return { x, y, w: Math.max(...members.map((m) => m.x + m.w)) - x + 16, h: Math.max(...members.map((m) => m.y + m.h)) - y + 16 }
  }
  const groups: Group[] = []
  let e = 0
  for (const l of body(source).map((x) => x.trim())) {
    const id = l.match(/^(?:group|service|junction)\s+([\w-]+)/)?.[1]
    if (l.startsWith('group') && id) {
      const g = groupsOf.find((x) => x.id === id)
      const f = frameOf(id)
      groups.push({ name: clean(g?.title ?? id), steps: f ? [box(f.x, f.y, f.w, f.h, { color: GREY, dashed: true }), text([f.x + 12, f.y + 24], clean(g?.title ?? id), 19, 'start', GREY)] : [] })
    } else if (l.startsWith('service') && id) {
      const s = services.find((x) => x.id === id)!
      const p = pos.get(id)!
      const icon = ICONS[(s.icon ?? '').toLowerCase()]
      groups.push({ steps: [box(p.x, p.y, p.w, p.h), ...(icon ? [{ type: 'prop', name: icon, at: [p.x + p.w / 2, p.y + 42], size: 34 }] : []), text([p.x + p.w / 2, p.y + (icon ? 82 : p.h / 2 + 7)], clean(s.title ?? id), 19, 'middle')] })
    } else if (l.startsWith('junction') && id) {
      groups.push({ steps: [circle(centerOf(pos.get(id)!), 5, { fill: INK })] })
    } else if (/:[LRTB]\s*(--|<|>)/.test(l)) {
      const edge = edges[e++]
      if (!edge) continue
      const [a, b] = [sideOf(edge.lhsId, edge.lhsDir), sideOf(edge.rhsId, edge.rhsDir)]
      const into = edge.rhsInto ? arrow(a, b) : edge.lhsInto ? arrow(b, a) : line(a, b)
      groups.push({ steps: [into, ...(clean(edge.title) ? [text([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 10], clean(edge.title), 16, 'middle', GREY)] : [])] })
    }
  }
  return assemble('architecture', title, top + (maxY - minY + 1) * ch + 60, [], groups, notes, locale)
}

// ---------- ishikawa ----------
interface FishNode { text: string; children: FishNode[] }
function ishikawa(source: string, db: Db, locale?: string): Obj {
  const lines = body(source)
  const causeIndent = lines.length > 1 ? indentOf(lines[1]) : 0
  const notes = notesOf(source, (_l, raw) => indentOf(raw) === causeIndent && raw !== lines[0])
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const root = db.getRoot() as FishNode
  const top = title ? 110 : 60
  const spineY = top + 220
  const [left, headX] = [60, 680]
  const head = card(headX + 10, spineY - 40, 190, [{ t: clean(root.text), size: 22, color: RED }])
  const before: Obj[] = [arrow([left, spineY], [headX + 10, spineY])]
  const cats = root.children
  const per = Math.ceil(cats.length / 2)
  const span = (headX - left - 60) / Math.max(1, per)
  const groups: Group[] = cats.map((c, i) => {
    const up = i % 2 === 0
    const k = Math.floor(i / 2)
    const base: XY = [left + 60 + span * (k + 0.8), spineY]
    const tip: XY = [base[0] - 110, spineY + (up ? -170 : 170)]
    const steps: Obj[] = [line(tip, base), text([tip[0], tip[1] + (up ? -12 : 26)], clean(c.text), 22, 'middle', BLUE)]
    c.children.forEach((cause, j) => {
      const t = (j + 1) / (c.children.length + 1)
      const p: XY = [tip[0] + (base[0] - tip[0]) * t, tip[1] + (base[1] - tip[1]) * t]
      steps.push(line([p[0] - 90, p[1]], p), text([p[0] - 94, p[1] + 6], clean(cause.text), 17, 'end'))
    })
    return { name: clean(c.text), steps }
  })
  return assemble('ishikawa', title, spineY + 230, [...before, ...head.steps], groups, notes, locale)
}

// ---------- venn ----------
function venn(source: string, db: Db, locale?: string): Obj {
  const notes = notesOf(source, (l) => /^(set|union)\b/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const subsets = db.getSubsetData() as { sets: string[]; size: number; label?: string }[]
  const sets = subsets.filter((s) => s.sets.length === 1)
  const top = title ? 110 : 60
  const n = sets.length
  const [cx, cy] = [W / 2, top + 240]
  const r = n <= 1 ? 160 : n === 2 ? 150 : 130
  const d = n <= 1 ? 0 : n === 2 ? r * 0.65 : r * 0.62
  const centers = new Map(sets.map((s, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, n)) * 2 * Math.PI + (n === 2 ? Math.PI / 2 : 0)
    return [s.sets[0], [cx + d * Math.cos(a), cy + d * Math.sin(a)] as XY]
  }))
  const groups: Group[] = subsets.map((s, i) => {
    if (s.sets.length === 1) {
      const c = centers.get(s.sets[0])!
      // the set's name over its circle (under it, for a circle in the lower half)
      const below = c[1] > cy + 1
      return { steps: [circle(c, r, { color: STROKES[i % STROKES.length], fill: FILLS[i % FILLS.length], opacity: 0.55 }), text([c[0], below ? c[1] + r + 34 : c[1] - r - 16], clean(s.label ?? s.sets[0]), 24, 'middle', STROKES[i % STROKES.length])] }
    }
    // an overlap's name in the middle of its sets
    const cs = s.sets.map((k) => centers.get(k)).filter((c): c is XY => !!c)
    const m: XY = [cs.reduce((a, c) => a + c[0], 0) / cs.length, cs.reduce((a, c) => a + c[1], 0) / cs.length]
    return { steps: s.label ? [text([m[0], m[1] + 8], clean(s.label), 21, 'middle')] : [] }
  })
  return assemble('venn', title, cy + r + d + 70, [], groups, notes, locale)
}

// ---------- treeView ----------
interface FileNode { name: string; nodeType?: string; children: FileNode[] }
function treeView(source: string, db: Db, locale?: string): Obj {
  const lines = body(source)
  const first = lines.length ? indentOf(lines[0]) : 0
  const second = lines.find((l) => indentOf(l) > first)
  const notes = notesOf(source, (_l, raw) => indentOf(raw) === (second ? indentOf(second) : first))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const root = db.getRoot() as FileNode
  const tops = root.name === '/' ? root.children : [root]
  const top = title ? 110 : 60
  const rowH = 34
  let row = 0
  const groups: Group[] = []
  const place = (n: FileNode, depth: number, parent: XY | undefined, steps: Obj[]) => {
    const y = top + row * rowH
    const x = 70 + depth * 40
    row++
    const folder = n.children.length > 0 || n.name.endsWith('/')
    if (parent) steps.push(polyline([[parent[0], parent[1] + 8], [parent[0], y - 6], [x - 8, y - 6]], { color: GREY }))
    steps.push(text([x, y], folder && !n.name.endsWith('/') ? `${clean(n.name)}/` : clean(n.name), 21, 'start', folder ? BLUE : INK))
    for (const c of n.children) place(c, depth + 1, [x + 10, y], steps)
  }
  // One folder at the top: it comes first, and each thing in it is a group; otherwise each top entry is one.
  const [only] = tops
  let before: Obj[] = []
  if (tops.length === 1 && only.children.length) {
    before = [text([70, top], `${clean(only.name)}/`, 23, 'start', BLUE)]
    row = 1
    for (const c of only.children) {
      const steps: Obj[] = []
      place(c, 1, [80, top], steps)
      groups.push({ name: clean(c.name), steps })
    }
  } else {
    for (const t of tops) {
      const steps: Obj[] = []
      place(t, 0, undefined, steps)
      groups.push({ name: clean(t.name), steps })
    }
  }
  return assemble('treeView', title, top + row * rowH + 30, before, groups, notes, locale)
}

/** The translators of group B, by kind. */
export const TRANSLATORS_B: Record<string, (source: string, db: Db, locale?: string) => Obj> = {
  sankey, block, packet, treemap, radar, requirement, c4, architecture, ishikawa, venn, treeView,
}
/** Group B's keywords, by kind. */
export const CHART_KINDS_B: Record<string, string> = {
  'sankey-beta': 'sankey', sankey: 'sankey', 'block-beta': 'block', block: 'block', 'packet-beta': 'packet', packet: 'packet',
  'treemap-beta': 'treemap', treemap: 'treemap', 'radar-beta': 'radar', radar: 'radar', requirementDiagram: 'requirement',
  C4Context: 'c4', C4Container: 'c4', C4Component: 'c4', C4Dynamic: 'c4', C4Deployment: 'c4',
  'architecture-beta': 'architecture', architecture: 'architecture', 'ishikawa-beta': 'ishikawa', ishikawa: 'ishikawa',
  'venn-beta': 'venn', venn: 'venn', 'treeView-beta': 'treeView', treeView: 'treeView',
}
