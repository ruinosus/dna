// Spec 2026-10-30 (stage-door): a Way of Working explained by drawing it — a chalk-talk lesson that walks the flow:
// a row per lane (who leads), the stages in order in the columns, each gate a diamond after its stage with who approves
// it, a «no» going back over the top; a chapter per phase, each stage saying its key question. The layout is its own
// (no Mermaid): the recipe the drawing engine draws, checked by its contract.
import { agreementWho, approvalsOf, type WayDef, type WayGate, type WayStage } from '../murals/way'
import { arrow, box, GREY, line, polygon, polyline, RED, text, wrap, type Obj, type XY } from '../drawing/mermaidKit'
import { threadOf } from './thread'

const LANE_INKS = ['#2F5BEA', '#2E8F62', '#C77700', '#7B4FC9', '#5E5A52', '#C8442C']

export function wayLesson(name: string, way: WayDef, lang: 'en' | 'pt' = 'pt'): Obj {
  const words = lang === 'pt' ? { approves: 'aprova', alsoIf: 'também, se', no: 'não', yes: 'sim', delivers: 'Entrega', receives: 'Recebe', outside: 'de fora', rituals: 'Rituais', agreements: 'Acordos', all: 'todos' } : { approves: 'approves', alsoIf: 'too, if', no: 'no', yes: 'yes', delivers: 'Delivers', receives: 'Receives', outside: 'from outside', rituals: 'Rituals', agreements: 'Agreements', all: 'everyone' }
  // Spec 2026-10-30 (stage-door, entradas): each stage also says what it receives and where from
  const thread = threadOf(way)
  const placeName = (id?: string) => way.stages.find((x) => x.id === id)?.name ?? (way.gates ?? []).find((g) => g.id === id)?.name ?? ''
  const gates = way.gates ?? []
  const roles = new Map((way.roles ?? []).map((r) => [r.id, r.acronym]))
  const lanes = way.lanes.filter((l) => way.stages.some((s) => s.lane === l.id))
  // the columns: each stage, and a narrow one for the gate after it
  const cols: { kind: 'stage' | 'gate'; id: string; w: number }[] = []
  for (const s of way.stages) {
    cols.push({ kind: 'stage', id: s.id, w: 150 })
    const g = gates.find((x) => x.after === s.id)
    if (g) cols.push({ kind: 'gate', id: g.id, w: 110 })
  }
  const left = 130
  const width = Math.max(900, left + cols.reduce((n, c) => n + c.w, 0) + 30)
  const top = 150
  const xOf = (i: number) => left + cols.slice(0, i).reduce((n, c) => n + c.w, 0)
  const laneRow = (id: string) => Math.max(0, lanes.findIndex((l) => l.id === id))
  // a stage's name in lines, its box as tall as they are; a gate's name in lines under its diamond
  const stageLines = (s: WayStage) => wrap(s.name, 19, 150 - 34)
  const boxH = (s: WayStage) => Math.max(64, 26 + stageLines(s).length * 22)
  const gateLines = (g: WayGate) => wrap(g.name, 16, 110 - 6)
  // who approves, under the name: the ones who always do («TL aprova»), then each that does only when something holds
  // («+ SEG também, se mudança em pagamento»), in lines
  const whoOf = (g: WayGate) => {
    const all = approvalsOf(g)
    const always = all.filter((a) => !a.when).map((a) => roles.get(a.by) ?? a.by)
    const when = all.filter((a) => a.when).map((a) => `${roles.get(a.by) ?? a.by} ${words.alsoIf} ${a.when}`)
    return { say: [always.length ? `${always.join(', ')} ${words.approves}` : '', ...when].filter(Boolean).join('; '), lines: [...(always.length ? [`${always.join(', ')} ${words.approves}`] : []), ...when.flatMap((x) => wrap(`+ ${x}`, 15, 110 - 6))] }
  }
  // each lane as tall as what it holds: its tallest box, or a gate under one of its stages with its name and who approves
  const rowHs = lanes.map((l) => Math.max(150, ...way.stages.filter((s) => s.lane === l.id).map((s) => {
    const g = gates.find((x) => x.after === s.id)
    const box = 30 + boxH(s) + 30
    return g ? Math.max(box, 30 + boxH(s) / 2 + 30 + 24 + gateLines(g).length * 18 + whoOf(g).lines.length * 18 + 14) : box
  })))
  const rowTop = (i: number) => top + rowHs.slice(0, i).reduce((n, h) => n + h, 0)
  // rituals and agreements: a chapter each under the flow, a line per one (out of the flow: they are not stages)
  const whoText = (ids: string[]) => ids.map((x) => (x === 'all' ? words.all : (roles.get(x) ?? x))).join(', ')
  const ritualLines = (way.rituals ?? []).map((r) => wrap(`• ${r.name}${r.cadence ? ` (${r.cadence})` : ''}${(r.who ?? []).length ? ` — ${whoText(r.who ?? [])}` : ''}${(r.outputs ?? []).length ? `: ${(r.outputs ?? []).join(', ')}` : ''}`, 18, width - 120))
  const agreementLines = (way.agreements ?? []).map((a) => wrap(`• ${a.text}${agreementWho(a).length ? ` (${whoText(agreementWho(a))})` : ''}`, 18, width - 120))
  const block = (ls: string[][]) => (ls.length ? 70 + ls.reduce((n, l) => n + l.length * 26 + 6, 0) : 0)
  const flowEnd = rowTop(lanes.length) + 50
  const extra = block(ritualLines) + block(agreementLines)
  const height = extra ? flowEnd + extra : Math.min(width * 0.8, flowEnd)

  const steps: Obj[] = [text([40, 60], name, 36)]
  // the lanes: a dashed band and the name of who leads
  lanes.forEach((l, i) => {
    const [y, h] = [rowTop(i), rowHs[i]]
    steps.push(line([30, y + h], [width - 20, y + h], { color: GREY, dashed: true }))
    steps.push(text([36, y + h / 2 + 8], l.name, 22, 'start', LANE_INKS[way.lanes.indexOf(l) % LANE_INKS.length]))
  })
  steps.push(line([30, top], [width - 20, top], { color: GREY, dashed: true }))

  // where each stage is (its box), to draw the arrows between them
  const boxOf = new Map<string, { x: number; y: number; w: number; h: number }>()
  let phase: string | undefined
  let prev: { x: number; y: number; w: number; h: number } | undefined
  cols.forEach((c, i) => {
    const x = xOf(i)
    if (c.kind === 'stage') {
      const s = way.stages.find((st) => st.id === c.id)!
      const row = laneRow(s.lane)
      const ink = LANE_INKS[way.lanes.findIndex((l) => l.id === s.lane) % LANE_INKS.length]
      const lines = stageLines(s)
      const b = { x: x + 12, y: rowTop(row) + 30, w: c.w - 24, h: boxH(s) }
      boxOf.set(s.id, b)
      const part: Obj[] = []
      // a new phase: its name over the columns it spans, a chapter
      if (s.phase !== phase) {
        phase = s.phase
        const span = cols.slice(i).findIndex((cc, j) => j > 0 && cc.kind === 'stage' && way.stages.find((st) => st.id === cc.id)!.phase !== phase)
        const end = span < 0 ? cols.length : i + span
        const [x0, x1] = [x + 6, xOf(end) - 6]
        const head = text([(x0 + x1) / 2, top - 50], way.phases.find((p) => p.id === s.phase)?.name ?? s.phase, 26, 'middle', GREY)
        part.push({ ...head, chapter: way.phases.find((p) => p.id === s.phase)?.name ?? s.phase }, polyline([[x0, top - 30], [x0, top - 38], [x1, top - 38], [x1, top - 30]], { color: GREY }))
      }
      if (prev) part.push(...joint(prev, b))
      const receives = (thread.inputs[s.id] ?? []).map((x) => `«${x.name}»${x.kind === 'outside' ? ` (${words.outside})` : x.from ? ` (${placeName(x.from)})` : ''}`)
      const said = s.question ?? (s.outputs?.length ? `${words.delivers}: ${s.outputs.map((o) => o.name).join(', ')}` : '')
      const say = [said, receives.length ? `${words.receives} ${receives.join(', ')}.` : ''].filter(Boolean).join(' ') || undefined
      const shape = { ...box(b.x, b.y, b.w, b.h, { color: ink, fill: '#FFFFFF' }), ...(say ? { say } : {}) }
      part.push(shape, ...lines.map((t, k) => text([b.x + b.w / 2, b.y + b.h / 2 + 7 - ((lines.length - 1) * 22) / 2 + k * 22], t, 19, 'middle')))
      steps.push(...part)
      prev = b
    } else {
      const g = gates.find((x2) => x2.id === c.id)!
      const after = boxOf.get(g.after)!
      const cy = after.y + after.h / 2
      const cx = x + c.w / 2
      const d = { x: cx - 30, y: cy - 30, w: 60, h: 60 }
      const who = whoOf(g)
      const part: Obj[] = [
        arrow([after.x + after.w, cy], [d.x, cy]),
        { ...polygon([[cx, d.y], [d.x + d.w, cy], [cx, d.y + d.h], [d.x, cy]], { color: RED, fill: '#FFF0EC' }), say: `${g.name}${who.say ? ` — ${who.say}` : ''}` },
      ]
      // under the diamond: its name, then who approves (over it, the way back of a «no»)
      const names = gateLines(g)
      names.forEach((t, k) => part.push(text([cx, d.y + d.h + 22 + k * 18], t, 16, 'middle', RED)))
      who.lines.forEach((t, k) => part.push(text([cx, d.y + d.h + 24 + (names.length + k) * 18], t, 15, 'middle', GREY)))
      // a «no» goes back over the top to where it returns, said beside the line going up (inside the lane)
      const back = g.on_fail ? boxOf.get(g.on_fail) : undefined
      if (back) {
        // over every box on the way back, not only where it starts and ends
        const under = [...boxOf.values()].filter((b) => b.x + b.w > back.x && b.x < cx).map((b) => b.y)
        const yTop = Math.min(back.y, d.y, ...under) - 18
        part.push(polyline([[cx, d.y], [cx, yTop], [back.x + back.w / 2, yTop]], { color: RED, dashed: true }), arrow([back.x + back.w / 2, yTop], [back.x + back.w / 2, back.y], { color: RED, dashed: true }), text([cx + 6, (d.y + yTop) / 2 + 5], words.no, 15, 'start', RED))
      }
      steps.push(...part)
      prev = d
    }
  })
  // the rituals and the agreements, each its own chapter under the flow
  let y = flowEnd + 20
  for (const [title, ls] of [[words.rituals, ritualLines], [words.agreements, agreementLines]] as const) {
    if (!ls.length) continue
    steps.push({ ...text([40, y + 30], title, 26, 'start', GREY), chapter: title })
    y += 70
    for (const l of ls) {
      l.forEach((t, k) => steps.push(text([60, y + k * 26], t, 18, 'start')))
      y += l.length * 26 + 6
    }
  }
  // the title and the lanes open the first phase's chapter (not one of their own)
  const first = steps.findIndex((x) => x.chapter)
  if (first > 0) {
    steps[0].chapter = steps[first].chapter
    delete steps[first].chapter
  }
  return { id: name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'way', title: name, width, height: Math.round(height), background: 'plain', locale: lang === 'pt' ? 'pt-BR' : 'en-US', steps }

  /** The arrow from one box to the next: straight in the same lane, an elbow between lanes. */
  function joint(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): Obj[] {
    const [p, q]: XY[] = [[a.x + a.w, a.y + a.h / 2], [b.x, b.y + b.h / 2]]
    if (Math.abs(p[1] - q[1]) < 2) return [arrow(p, q)]
    const mx = (p[0] + q[0]) / 2
    return [polyline([p, [mx, p[1]], [mx, q[1]]]), arrow([mx, q[1]], q)]
  }
}
