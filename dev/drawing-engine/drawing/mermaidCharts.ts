// Spec 2026-10-30 (chalk-talk, o Mermaid inteiro): the Mermaid kinds mermaid-to-excalidraw gives only as a picture —
// pie, timeline, journey, gantt, xychart, quadrant, mindmap, kanban, gitGraph — read through Mermaid's own parser (its
// diagram's `db`) and drawn with chalk-talk's pieces, in a layout of our own, step by step. The parser comes from the
// caller (Mermaid's getDiagramFromText): the lib keeps only the translation.
// Chapters: `%% # …` / `%% > …` before a line that declares something (a section, a period, a task, a slice, a series,
// a point, a branch of the mind map, a column, a git command) open a chapter there; with no `%% #`, each section,
// column, branch or git branch is a chapter with its own name.

import {
  arrow, assemble, BLUE, box, circle, clean, curve, FILLS, GREEN, GREY, INK, isSection, line, notesOf, polygon, polyline, pt, RED, STROKES, text, W,
  widthOf, wrap, type Group, type MermaidDiagram, type Obj, type XY,
} from './mermaidKit'

import { CHART_KINDS_B, TRANSLATORS_B } from './mermaidChartsB'
import { CHART_KINDS_C, READ_HERE, TRANSLATORS_C } from './mermaidChartsC'

export type { MermaidDiagram } from './mermaidKit'

/** The kinds this module draws, by their keyword. */
export const CHART_KINDS: Record<string, string> = {
  pie: 'pie', timeline: 'timeline', journey: 'journey', gantt: 'gantt', 'xychart-beta': 'xychart', xychart: 'xychart',
  quadrantChart: 'quadrant', mindmap: 'mindmap', kanban: 'kanban', gitGraph: 'git',
  ...CHART_KINDS_B,
  ...CHART_KINDS_C,
}

// ---------- pie ----------
function pie(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const notes = notesOf(source, (l) => /^"[^"]*"\s*:/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const slices = [...(db.getSections() as Map<string, number>).entries()]
  const total = slices.reduce((s, [, v]) => s + v, 0) || 1
  const top = title ? 110 : 60
  const r = 170
  const [cx, cy] = [W / 2 - 60, top + r + 20]
  const groups: Group[] = []
  let a0 = -90
  slices.forEach(([name, value], i) => {
    const a1 = a0 + (value / total) * 360
    const n = Math.max(2, Math.ceil((a1 - a0) / 8))
    const arc: XY[] = Array.from({ length: n + 1 }, (_, k) => {
      const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
    })
    const mid = (((a0 + a1) / 2) * Math.PI) / 180
    const [lx, ly] = [cx + (r + 28) * Math.cos(mid), cy + (r + 28) * Math.sin(mid) + 8]
    const pct = Math.round((value / total) * 100)
    const label = `${name} · ${pct}%${db.getShowData?.() ? ` (${value.toLocaleString(locale)})` : ''}`
    groups.push({ steps: [polygon([[cx, cy], ...arc], { fill: FILLS[i % FILLS.length] }), text([lx, ly], label, 22, Math.cos(mid) >= 0 ? 'start' : 'end')] })
    a0 = a1
  })
  return assemble('pie', title, cy + r + 50, [circle([cx, cy], r)], groups, notes, locale)
}

// ---------- timeline ----------
function timeline(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const notes = notesOf(source, (l) => isSection(l) || (!l.startsWith(':') && l.includes(':') && !/^title\b/.test(l)))
  const title = notes.title ?? (clean(db.getCommonDb?.().getDiagramTitle?.()) || undefined)
  const tasks = db.getTasks() as { section: string; task: string; events: string[] }[]
  const sections = (db.getSections() as string[]).filter(Boolean)
  const n = Math.max(1, tasks.length)
  const gap = Math.min(220, 760 / n)
  const x0 = (W - gap * (n - 1)) / 2
  const y = title ? 260 : 210
  const groups: Group[] = []
  let section: string | undefined
  let color = INK
  tasks.forEach((t, i) => {
    const x = x0 + i * gap
    if (t.section && t.section !== section && sections.length) {
      section = t.section
      color = STROKES[sections.indexOf(section) % STROKES.length]
      // the section's name over its periods
      const count = tasks.filter((u) => u.section === section).length
      const mid = x + (gap * (count - 1)) / 2
      groups.push({ name: section, steps: [text([mid, y - 76], section, 26, 'middle', color)] })
    }
    const size = Math.min(22, Math.max(15, gap / 7))
    const events = t.events.flatMap((e) => wrap(clean(e), size, gap - 12))
    groups.push({
      steps: [
        line([x, y - 12], [x, y + 12], { color }),
        text([x, y - 26], clean(t.task), 26, 'middle'),
        ...events.map((e, k) => text([x, y + 40 + k * size * 1.25], e, size, 'middle', k === 0 ? color : undefined)),
      ],
    })
  })
  const longest = Math.max(1, ...tasks.map((t) => t.events.length))
  return assemble('timeline', title, y + 70 + longest * 30, [arrow([x0 - gap / 2, y], [x0 + gap * (n - 1) + gap / 2, y])], groups, notes, locale)
}

// ---------- journey ----------
function journey(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const notes = notesOf(source, (l) => isSection(l) || /:\s*\d/.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const tasks = db.getTasks() as { section: string; task: string; score: number; people: string[] }[]
  const people = new Set(tasks.flatMap((t) => t.people))
  const n = Math.max(1, tasks.length)
  const top = title ? 120 : 70
  const [left, right, base] = [90, 860, top + 400]
  const gap = Math.min(170, (right - left - 40) / n)
  const x0 = left + 60
  // the faces say how it felt: no words on the axis
  const yOf = (score: number) => top + 110 + (5 - Math.max(1, Math.min(5, score))) * 58
  const mood = (score: number) => (score >= 4 ? 'happy' : score === 3 ? 'worried' : 'sad')
  const before: Obj[] = [arrow([left, base], [right, base]), line([left, base], [left, top + 30])]
  const groups: Group[] = []
  let section: string | undefined
  let prev: XY | undefined
  tasks.forEach((t, i) => {
    const [x, y] = [x0 + i * gap, yOf(t.score)]
    if (t.section && t.section !== section) {
      section = t.section
      groups.push({ name: section, steps: [text([x, top], section, 26, 'middle', BLUE)] })
    }
    const steps: Obj[] = []
    if (prev) steps.push(polyline([prev, [x, y]], { color: BLUE, dashed: true }))
    steps.push({ type: 'prop', name: 'person', at: pt([x, y - 8]), size: 64, mood: mood(t.score) })
    // the task's name under the axis, like an hour of the day: the line between the faces never crosses it
    steps.push(line([x, base - 6], [x, base + 6]))
    wrap(clean(t.task), 20, gap - 10).forEach((l, k) => steps.push(text([x, base + 30 + k * 24], l, 20, 'middle')))
    if (people.size > 1) steps.push(text([x, base + 30 + wrap(clean(t.task), 20, gap - 10).length * 24], t.people.join(', '), 16, 'middle', GREY))
    groups.push({ steps })
    prev = [x, y]
  })
  return assemble('journey', title, base + 90, before, groups, notes, locale)
}

// ---------- gantt ----------
function gantt(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const KEY = /^(title|dateFormat|axisFormat|tickInterval|excludes|includes|todayMarker|weekday|inclusiveEndDates|topAxis|displayMode|accTitle|accDescr)\b/
  const notes = notesOf(source, (l) => isSection(l) || (l.includes(':') && !KEY.test(l)))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const tasks = (db.getTasks() as { section: string; task: string; startTime: Date; endTime: Date; milestone?: boolean; crit?: boolean; done?: boolean; active?: boolean }[])
  const t0 = Math.min(...tasks.map((t) => +t.startTime))
  const t1 = Math.max(...tasks.map((t) => +t.endTime), t0 + 1)
  const top = title ? 120 : 70
  const [left, right] = [230, 860]
  const xOf = (t: number) => left + ((t - t0) / (t1 - t0)) * (right - left)
  const sections = new Set(tasks.map((t) => t.section).filter(Boolean))
  const rows = tasks.length + sections.size
  const rowH = Math.max(34, Math.min(62, (680 - top - 40) / Math.max(1, rows)))
  const fmt = new Intl.DateTimeFormat(locale ?? 'en-US', { day: 'numeric', month: 'numeric' })
  const before: Obj[] = [line([left, top], [right, top])]
  for (let k = 0; k <= 4; k++) {
    const t = t0 + ((t1 - t0) * k) / 4
    before.push(line([xOf(t), top - 6], [xOf(t), top + 6]), text([xOf(t), top - 14], fmt.format(new Date(t)), 17, 'middle', GREY))
  }
  const groups: Group[] = []
  let y = top + 24
  let section: string | undefined
  for (const t of tasks) {
    if (t.section && t.section !== section) {
      section = t.section
      groups.push({ name: section, steps: [text([40, y + rowH * 0.6], section, 22, 'start', BLUE)] })
      y += rowH
    }
    const h = rowH * 0.62
    const [a, b] = [xOf(+t.startTime), xOf(+t.endTime)]
    const fill = t.crit ? '#FFB4A2' : t.done ? '#CFC9BC' : t.active ? '#93E2AE' : FILLS[0]
    const bar = t.milestone || b - a < 2
      ? polygon([[a, y], [a + h / 2, y + h / 2], [a, y + h], [a - h / 2, y + h / 2]], { fill: '#FFE45C' })
      : box(a, y, b - a, h, { fill })
    groups.push({ steps: [text([40, y + h * 0.75], clean(t.task), 20), bar] })
    y += rowH
  }
  return assemble('gantt', title, y + 30, before, groups, notes, locale)
}

// ---------- xychart ----------
function xychart(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const notes = notesOf(source, (l) => /^(bar|line)\b/.test(l))
  const data = db.getXYChartData() as {
    title?: string
    xAxis: { type: string; title?: string; categories?: string[]; min?: number; max?: number }
    yAxis: { title?: string; min: number; max: number }
    plots: { type: 'bar' | 'line'; data: [string | number, number][] }[]
  }
  const title = notes.title ?? (clean(data.title) || clean(db.getDiagramTitle?.()) || undefined)
  const top = title ? 120 : 70
  const [left, right, base] = [130, 840, top + 340]
  const cats = data.xAxis.categories?.length ? data.xAxis.categories : (data.plots[0]?.data ?? []).map((d) => String(d[0]))
  const n = Math.max(1, cats.length)
  const band = (right - left) / n
  const { min, max } = data.yAxis
  const yOf = (v: number) => base - ((v - min) / Math.max(1e-9, max - min)) * (base - top)
  const before: Obj[] = [{ type: 'axis', from: [left, base], to: [left, top], domain: [min, max], ticks: 5, ...(clean(data.yAxis.title) ? { label: clean(data.yAxis.title) } : {}) }, line([left, base], [right, base])]
  cats.forEach((c, i) => before.push(text([left + band * (i + 0.5), base + 28], c, 19, 'middle')))
  if (clean(data.xAxis.title)) before.push(text([(left + right) / 2, base + 58], clean(data.xAxis.title), 19, 'middle', GREY))
  const bars = data.plots.filter((p) => p.type === 'bar').length
  let b = 0
  const groups: Group[] = data.plots.map((p, k) => {
    if (p.type === 'bar') {
      const w = (band * 0.7) / Math.max(1, bars)
      const off = band * 0.15 + b * w
      const fill = FILLS[b++ % FILLS.length]
      return { steps: p.data.flatMap(([, v], i) => [box(left + band * i + off, yOf(v), w, base - yOf(v), { fill }), text([left + band * i + off + w / 2, yOf(v) - 8], v.toLocaleString(locale), 17, 'middle')]) }
    }
    const pts = p.data.map(([, v], i) => [left + band * (i + 0.5), yOf(v)] as XY)
    const color = STROKES[(k + 1) % STROKES.length]
    return { steps: [polyline(pts, { color }), ...pts.map((q) => circle(q, 4, { color, fill: color }))] }
  })
  return assemble('xychart', title, base + 80, before, groups, notes, locale)
}

// ---------- quadrant ----------
/** Read from the text: Mermaid's own data is already laid out in pixels. */
function quadrant(source: string, _db: MermaidDiagram['db'], locale?: string): Obj {
  const notes = notesOf(source, (l) => /^[^:]+:\s*\[/.test(l))
  const lines = source.split(/\r?\n/).map((l) => l.trim())
  const get = (re: RegExp) => lines.map((l) => l.match(re)).find(Boolean)
  const title = notes.title ?? get(/^title\s+(.+)$/)?.[1]?.trim()
  const axis = (k: 'x' | 'y') => {
    const m = get(new RegExp(`^${k}-axis\\s+(.+)$`))?.[1] ?? ''
    const [lo, hi] = m.split('-->').map((s) => s.trim().replace(/^"|"$/g, ''))
    return { lo: lo ?? '', hi: hi ?? '' }
  }
  const q = [1, 2, 3, 4].map((k) => get(new RegExp(`^quadrant-${k}\\s+(.+)$`))?.[1]?.trim().replace(/^"|"$/g, '') ?? '')
  const points = lines.map((l) => l.match(/^(.+?)\s*:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]/)).filter((m): m is RegExpMatchArray => !!m)
  const top = title ? 110 : 60
  const s = 400
  const [x0, y0] = [(W - s) / 2 + 30, top]
  const [x, y] = [axis('x'), axis('y')]
  const before: Obj[] = [box(x0, y0, s, s), line([x0 + s / 2, y0], [x0 + s / 2, y0 + s]), line([x0, y0 + s / 2], [x0 + s, y0 + s / 2])]
  // quadrant-1 top right, 2 top left, 3 bottom left, 4 bottom right (as in Mermaid)
  const spots: [XY, string][] = [[[x0 + (3 * s) / 4, y0 + 36], BLUE], [[x0 + s / 4, y0 + 36], GREEN], [[x0 + s / 4, y0 + s / 2 + 36], GREY], [[x0 + (3 * s) / 4, y0 + s / 2 + 36], RED]]
  q.forEach((t, k) => t && before.push(text(spots[k][0], t, 23, 'middle', spots[k][1])))
  if (x.lo) before.push(text([x0, y0 + s + 30], x.lo, 19, 'start', GREY))
  if (x.hi) before.push(text([x0 + s, y0 + s + 30], `${x.hi} →`, 19, 'end', GREY))
  if (y.lo) before.push(text([x0 - 12, y0 + s], y.lo, 19, 'end', GREY))
  if (y.hi) before.push(text([x0 - 12, y0 + 18], `${y.hi} ↑`, 19, 'end', GREY))
  const groups: Group[] = points.map(([, name, px, py]) => {
    const [cx, cy] = [x0 + Number(px) * s, y0 + (1 - Number(py)) * s]
    const right = Number(px) < 0.7
    return { steps: [circle([cx, cy], 7, { fill: INK }), text([cx + (right ? 14 : -14), cy + 7], name.trim().replace(/^"|"$/g, ''), 19, right ? 'start' : 'end')] }
  })
  return assemble('quadrant', title, y0 + s + 60, before, groups, notes, locale)
}

// ---------- mindmap ----------
interface MindNode { descr: string; type: number; children: MindNode[] }
function mindmap(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const root = db.getMindmap() as MindNode
  // the branches are the lines indented as the root's first child
  const rest = source.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('%%')).slice(2)
  const indent = rest.length ? rest[0].match(/^\s*/)![0].length : 0
  const notes = notesOf(source, (_l, raw) => raw.match(/^\s*/)![0].length === indent)
  const title = notes.title
  const leaves = (n: MindNode): number => (n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1)
  const sides: MindNode[][] = [[], []]
  root.children.forEach((c, i) => sides[i % 2].push(c))
  const rowH = 46
  const tallest = Math.max(...sides.map((s) => s.reduce((sum, c) => sum + leaves(c), 0)), 1)
  const top = title ? 110 : 60
  const height = Math.max(tallest * rowH, 200)
  const [cx, cy] = [W / 2, top + height / 2]
  const label = (n: MindNode, at: XY, size: number, color?: string): Obj[] => {
    const t = clean(n.descr)
    const w = widthOf(t, size) + 24
    const shape = n.type === 3 ? [circle(at, Math.max(w / 2, size * 1.2))] : n.type === 1 || n.type === 2 || n.type === 6 ? [box(at[0] - w / 2, at[1] - size * 0.9, w, size * 1.8)] : []
    return [...shape, text([at[0], at[1] + size * 0.35], t, size, 'middle', color)]
  }
  const groups: Group[] = []
  const place = (n: MindNode, side: number, depth: number, y0: number, from: XY, steps: Obj[]) => {
    const span = leaves(n) * rowH
    const at: XY = [cx + side * (190 + (depth - 1) * 170), y0 + span / 2]
    const size = depth === 1 ? 25 : 21
    const half = widthOf(clean(n.descr), size) / 2 + 8
    steps.push(curve([from, [(from[0] + at[0] - side * half) / 2, at[1]], [at[0] - side * half, at[1]]], depth === 1 ? { color: BLUE } : undefined))
    steps.push(...label(n, at, size, depth === 1 ? BLUE : undefined))
    let y = y0
    for (const c of n.children) {
      place(c, side, depth + 1, y, [at[0] + side * half, at[1]], steps)
      y += leaves(c) * rowH
    }
  }
  const rootSize = 30
  const rootHalf = widthOf(clean(root.descr), rootSize) / 2 + 14
  const order = root.children.map((c, i) => ({ c, side: i % 2 === 0 ? 1 : -1 }))
  const ys = [0, 0].map((_, s) => cy - (sides[s].reduce((sum, c) => sum + leaves(c), 0) * rowH) / 2)
  for (const { c, side } of order) {
    const s = side === 1 ? 0 : 1
    const steps: Obj[] = []
    place(c, side, 1, ys[s], [cx + side * rootHalf, cy], steps)
    ys[s] += leaves(c) * rowH
    groups.push({ name: clean(c.descr), steps })
  }
  const rootSteps = label({ ...root, type: root.type === 0 ? 3 : root.type }, [cx, cy], rootSize)
  return assemble('mindmap', title, top + height + 40, rootSteps, groups, notes, locale)
}

// ---------- kanban ----------
function kanban(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const body = source.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('%%'))
  const indents = body.slice(1).map((l) => l.match(/^\s*/)![0].length)
  const colIndent = Math.min(...indents)
  const notes = notesOf(source, (_l, raw) => raw.match(/^\s*/)![0].length === colIndent)
  const title = notes.title
  const nodes = (db.getData() as { nodes: { id: string; label: string; parentId?: string; isGroup: boolean }[] }).nodes
  const columns = nodes.filter((n) => n.isGroup)
  const n = Math.max(1, columns.length)
  const gap = 16
  const cw = Math.min(280, (W - 80 - gap * (n - 1)) / n)
  const x0 = (W - (cw * n + gap * (n - 1))) / 2
  const top = title ? 110 : 60
  const size = 20
  const cards = columns.map((c) => nodes.filter((k) => k.parentId === c.id).map((k) => wrap(clean(k.label), size, cw - 44)))
  const heights = cards.map((cs) => cs.reduce((s, l) => s + 30 + l.length * size * 1.3 + 14, 0))
  const colH = Math.max(...heights, 120) + 70
  const groups: Group[] = columns.map((c, i) => {
    const x = x0 + i * (cw + gap)
    const steps: Obj[] = [box(x, top, cw, colH, { color: GREY, dashed: true }), text([x + cw / 2, top + 36], clean(c.label), 26, 'middle', BLUE)]
    let y = top + 60
    for (const lines of cards[i]) {
      const h = 20 + lines.length * size * 1.3
      steps.push(box(x + 14, y, cw - 28, h, { fill: '#FFF6C8' }))
      lines.forEach((t, k) => steps.push(text([x + cw / 2, y + 10 + size + k * size * 1.3], t, size, 'middle')))
      y += h + 14
    }
    return { name: clean(c.label), steps }
  })
  return assemble('kanban', title, top + colH + 30, [], groups, notes, locale)
}

// ---------- gitGraph ----------
function git(source: string, db: MermaidDiagram['db'], locale?: string): Obj {
  const COMMAND = /^(commit|branch|checkout|switch|merge|cherry-pick)\b/
  const notes = notesOf(source, (l) => COMMAND.test(l))
  const title = notes.title ?? (clean(db.getDiagramTitle?.()) || undefined)
  const commits = db.getCommitsArray() as { id: string; seq: number; branch: string; parents: string[]; type: number; tags: string[] }[]
  const branches = (db.getBranchesAsObjArray() as { name: string }[]).map((b) => b.name)
  const top = title ? 160 : 110
  const laneH = Math.min(120, 420 / Math.max(1, branches.length))
  const laneY = (b: string) => top + branches.indexOf(b) * laneH
  const gap = Math.min(120, 700 / Math.max(1, commits.length))
  const xOf = (seq: number) => 150 + seq * gap
  const color = (b: string) => STROKES[branches.indexOf(b) % STROKES.length]
  const byId = new Map(commits.map((c) => [c.id, c]))
  const auto = /^\d+-[0-9a-f]{7}$/
  const drawCommit = (c: (typeof commits)[number]): Obj[] => {
    const [x, y] = [xOf(c.seq), laneY(c.branch)]
    const steps: Obj[] = []
    for (const p of c.parents) {
      const q = byId.get(p)
      if (!q) continue
      const [px, py] = [xOf(q.seq), laneY(q.branch)]
      const dir = Math.sign(y - py)
      // the same lane: straight; into a merge: out of the right of the merged commit, into the merge from below or above;
      // a branch's first commit: down (or up) from its parent, then along its lane
      if (py === y) steps.push(line([px + 14, py], [x - 14, y], { color: color(c.branch) }))
      else if (c.type === 3 && q.branch !== c.branch) steps.push(curve([[px + 14, py], [x - gap * 0.35, py], [x, y - dir * 14]], { color: color(q.branch) }))
      else steps.push(curve([[px, py + dir * 14], [px + gap * 0.25, y], [x - 14, y]], { color: color(c.branch) }))
    }
    // a merge has a ring, a cherry-pick a dashed one
    steps.push(circle([x, y], 14, { color: color(c.branch), fill: color(c.branch), ...(c.type === 4 ? { dashed: true } : {}) }))
    if (c.type === 3) steps.push(circle([x, y], 20, { color: color(c.branch) }))
    // the id over the commit, its tags over the id (below, a merge's curve comes in)
    const named = !auto.test(c.id)
    if (named) steps.push(text([x, y - 24], c.id, 16, 'middle', GREY))
    c.tags.forEach((t, k) => steps.push(text([x, y - (named ? 46 : 26) - k * 20], t, 18, 'middle', RED)))
    return steps
  }
  // One group per command, in the order written: a commit (or merge, cherry-pick) draws the next commit of the list.
  const groups: Group[] = []
  const lanes = new Set<string>()
  const lane = (b: string): Obj[] => {
    if (lanes.has(b)) return []
    lanes.add(b)
    return [text([40, laneY(b) + 7], b, 21, 'start', color(b))]
  }
  let next = 0
  for (const raw of source.split(/\r?\n/).map((l) => l.trim()).filter((l) => COMMAND.test(l))) {
    const cmd = raw.split(/\s+/)[0]
    if (cmd === 'branch') {
      const name = raw.split(/\s+/)[1]
      groups.push({ name, steps: lane(name) })
    } else if (cmd === 'commit' || cmd === 'merge' || cmd === 'cherry-pick') {
      const c = commits[next++]
      groups.push({ steps: c ? [...lane(c.branch), ...drawCommit(c)] : [] })
    } else groups.push({ steps: [] })
  }
  // the first commit on main opens the story under its own name
  if (groups[0] && !groups[0].name) groups[0].name = branches[0]
  return assemble('git', title, top + laneH * branches.length + 40, [], groups, notes, locale)
}

const TRANSLATORS: Record<string, (source: string, db: MermaidDiagram['db'], locale?: string) => Obj> = { pie, timeline, journey, gantt, xychart, quadrant, mindmap, kanban, git, ...TRANSLATORS_B, ...TRANSLATORS_C }

/** The recipe of a Mermaid diagram of one of CHART_KINDS; `diagram` is Mermaid's getDiagramFromText. */
export async function chartToScene(source: string, keyword: string, diagram: (source: string) => Promise<MermaidDiagram>, opts: { locale?: string } = {}): Promise<Obj> {
  const kind = CHART_KINDS[keyword]
  // sankey and wardley are read here (Mermaid's lexers refuse accents), eventmodeling too (Mermaid lays it out as it
  // reads, which needs a real browser); the others through Mermaid, without our %% notes
  const { db } = READ_HERE.has(kind) ? { db: undefined } : await diagram(source.split(/\r?\n/).filter((l) => !/^\s*%%(?!\{)/.test(l)).join('\n'))
  return TRANSLATORS[kind](source, db, opts.locale)
}
