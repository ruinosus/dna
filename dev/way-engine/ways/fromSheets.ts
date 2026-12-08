// Spec 2026-10-30 (stage-door): the workbook back (workbook.ts) — a person changed the sheets in Excel and the Way takes
// it: each row by its id (a row with no id is new, a row gone is removed), names read back to ids (a phase, a lane, a
// role's acronym, a stage), the column titles in either language. What comes out is a whole Way; what changed is
// wayDiff(before, it), proposed one row at a time (applyRows takes the ones the person keeps).
import { approvalsOf, type WayActivity, type WayDef, type WayGate, type WayKpi, type WayOutput, type WayRole, type WayStage } from '../murals/way'
import { slugId } from './edit'
import { checkWay, problemText } from './wayChanges'
import { SHEET_WORDS, type Sheet } from './workbook'

export interface SheetRows {
  name: string
  rows: string[][]
}

/** Which sheet of the workbook it is, by its name in either language. */
export function sheetKeyOf(name: string): Sheet['key'] | undefined {
  const n = name.trim().toLowerCase()
  for (const w of Object.values(SHEET_WORDS))
    for (const k of ['summary', 'stages', 'gates', 'roles', 'outputs', 'kpis', 'checklist', 'thread', 'rituals', 'agreements'] as const) if (String(w[k]).toLowerCase().slice(0, 31) === n) return k
  return undefined
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
const split = (s: string | undefined, by: RegExp) => (s ?? '').split(by).map((x) => x.trim()).filter(Boolean)

export function fromSheets(before: WayDef, sheets: SheetRows[]): { way: WayDef; problems: string[] } {
  const way: WayDef = structuredClone(before)
  const problems: string[] = []
  const byKey = new Map(sheets.map((s) => [sheetKeyOf(s.name), s]))
  // a row's cells by the column's title, in either language
  const reader = (s: SheetRows | undefined, field: string) => {
    if (!s?.rows.length) return undefined
    const titles = Object.values(SHEET_WORDS).map((w) => norm(String((w as Record<string, unknown>)[field])))
    const col = s.rows[0].findIndex((t) => titles.includes(norm(t)))
    return col < 0 ? undefined : (row: string[]) => (row[col] ?? '').trim()
  }
  const rowsOf = (s: SheetRows | undefined) => (s?.rows.slice(1) ?? []).filter((r) => r.some((c) => String(c ?? '').trim()))
  const used = () => [...way.lanes, ...way.phases, ...way.stages, ...(way.gates ?? []), ...(way.roles ?? []), ...(way.kpis ?? [])].map((x) => x.id)
  const named = <T extends { id: string; name?: string }>(xs: T[], text: string) => xs.find((x) => x.id === text || norm(x.name ?? '') === norm(text))

  // ---- roles first: the stages and gates name them ----
  const roleSheet = byKey.get('roles')
  if (roleSheet) {
    const [acr, nm, ln] = [reader(roleSheet, 'role'), reader(roleSheet, 'name'), reader(roleSheet, 'lane')]
    if (acr) {
      const roles: WayRole[] = []
      for (const r of rowsOf(roleSheet)) {
        const a = acr(r)
        // the RACI's own note under the table is not a role
        if (!a || a.length > 12 || /\s/.test(a)) continue
        const was = (way.roles ?? []).find((x) => norm(x.acronym) === norm(a))
        const laneText = ln?.(r) ?? ''
        const lane = laneText ? (named(way.lanes, laneText)?.id ?? newLane(laneText)) : (was?.lane ?? way.lanes[0]?.id ?? '')
        roles.push({ ...(was ?? { id: slugId(a, used()), acronym: a }), acronym: a, name: nm?.(r) || was?.name, lane })
      }
      way.roles = roles
    }
  }
  const roleId = (text: string) => {
    const r = (way.roles ?? []).find((x) => norm(x.acronym) === norm(text) || x.id === text)
    if (!r) problems.push(`«${text}» is not one of the roles`)
    return r?.id
  }
  function newLane(name: string) {
    const id = slugId(name, used())
    way.lanes.push({ id, name })
    return id
  }
  function newPhase(name: string) {
    const id = slugId(name, used())
    way.phases.push({ id, name })
    return id
  }

  // ---- stages, in the sheet's order ----
  const stageSheet = byKey.get('stages')
  if (stageSheet) {
    const f = Object.fromEntries((['id', 'phase', 'stage', 'lane', 'roles2', 'question', 'inputs', 'delivers', 'metrics', 'activities', 'where', 'wip', 'description'] as const).map((k) => [k, reader(stageSheet, k)]))
    if (f.stage) {
      // «Entra» says where each input comes from after it, «(Ideia)» or «(de fora)»: the place is left out; «de fora» is kept
      const outsideWords = new Set(Object.values(SHEET_WORDS).map((w) => norm(w.outsideWord)))
      const places = new Set([...before.stages.map((x) => x.name), ...(before.gates ?? []).map((g) => g.name), ...rowsOf(stageSheet).map((r) => f.stage!(r))].map(norm))
      const origin = (t: string) => {
        const m = t.match(/^(.*\S)\s*\(([^()]+)\)$/)
        if (!m) return { name: t, outside: false }
        if (outsideWords.has(norm(m[2]))) return { name: m[1], outside: true }
        return places.has(norm(m[2])) ? { name: m[1], outside: false } : { name: t, outside: false }
      }
      const stages: WayStage[] = []
      for (const r of rowsOf(stageSheet)) {
        const name = f.stage(r)
        if (!name) continue
        const id = f.id?.(r) || ''
        const was = before.stages.find((s) => s.id === id)
        const phaseText = f.phase?.(r) ?? ''
        const laneText = f.lane?.(r) ?? ''
        const s: WayStage = {
          ...(was ?? { id: slugId(name, [...used(), ...stages.map((x) => x.id)]) }),
          name,
          phase: phaseText ? (named(way.phases, phaseText)?.id ?? newPhase(phaseText)) : (was?.phase ?? way.phases[0].id),
          lane: laneText ? (named(way.lanes, laneText)?.id ?? newLane(laneText)) : (was?.lane ?? way.lanes[0].id),
        } as WayStage
        if (f.roles2) s.roles = split(f.roles2(r), /[,;]/).map(roleId).filter((x): x is string => !!x)
        if (f.question) s.question = f.question(r) || undefined
        if (f.inputs) {
          const read = split(f.inputs(r), /;|\n/).map(origin)
          s.inputs = read.map((x) => x.name)
          s.outside = read.filter((x) => x.outside).map((x) => x.name)
        }
        if (f.metrics) s.metrics = split(f.metrics(r), /;|\n/)
        if (f.description) s.description = f.description(r) || undefined
        if (f.where) s.where = f.where(r) || undefined
        if (f.wip) {
          const n = Number(f.wip(r))
          s.wip = f.wip(r) && Number.isFinite(n) ? n : undefined
        }
        if (f.delivers) {
          // an output that keeps its name keeps its id (and what else it had)
          const all = before.stages.flatMap((x) => x.outputs ?? [])
          s.outputs = split(f.delivers(r), /;|\n/).map((n): WayOutput => all.find((o) => norm(o.name) === norm(n)) ?? { id: slugId(n, [...used(), ...all.map((o) => o.id)]), name: n })
        }
        if (f.activities) {
          const all = before.stages.flatMap((x) => x.activities ?? [])
          s.activities = split(f.activities(r), /;|\n/).map((n): WayActivity => all.find((a) => norm(a.name) === norm(n)) ?? { id: slugId(n, all.map((a) => a.id)), name: n })
        }
        for (const k of ['question', 'where', 'wip', 'description'] as const) if (s[k] === undefined) delete s[k]
        // an empty list where there was none stays none (the round trip changes nothing)
        for (const k of ['roles', 'inputs', 'outside', 'outputs', 'metrics', 'activities'] as const) if (!s[k]?.length && !was?.[k]) delete s[k]
        stages.push(s)
      }
      way.stages = stages
    }
  }
  // a stage by its name now, or by the name it had (a sheet may still say it where a gate or a KPI follows it)
  const stageId = (text: string) => {
    if (!text) return undefined
    const id = named(way.stages, text)?.id ?? named(before.stages, text)?.id
    const s = way.stages.find((x) => x.id === id)
    if (!s) problems.push(`«${text}» is not one of the stages`)
    return s?.id
  }

  // ---- gates ----
  const gateSheet = byKey.get('gates')
  if (gateSheet) {
    const f = Object.fromEntries((['id', 'gate', 'after', 'approver', 'when', 'onFail', 'gateOut', 'metrics'] as const).map((k) => [k, reader(gateSheet, k)]))
    if (f.gate) {
      const gates: WayGate[] = []
      for (const r of rowsOf(gateSheet)) {
        const name = f.gate(r)
        const id = f.id?.(r) || ''
        // Spec 2026-11-02 (aprovações no gate): a row for a gate already read is one more approval of it, not a gate
        const same = gates.find((x) => (id ? x.id === id : !!name && norm(x.name) === norm(name)))
        if (same) {
          const by = f.approver?.(r) ? roleId(f.approver(r)) : undefined
          if (by) {
            same.approvals = [...approvalsOf(same), { by, ...(f.when?.(r) && { when: f.when(r) }) }]
            delete same.approver
          }
          continue
        }
        if (!name) continue
        const was = (before.gates ?? []).find((g) => g.id === id)
        const after = stageId(f.after?.(r) ?? '') ?? was?.after
        if (!after) continue
        const approver = f.approver?.(r)
        const onFail = f.onFail?.(r)
        const g: WayGate = {
          ...(was ?? { id: slugId(name, [...used(), ...gates.map((x) => x.id)]), results: [{ id: 'ok', label: 'OK', ok: true }, { id: 'no', label: '×' }] }),
          name,
          after,
          approver: approver ? roleId(approver) ?? null : null,
          approvals: undefined,
          on_fail: onFail ? stageId(onFail) ?? null : null,
        }
        // what comes out of the gate: an output that keeps its name keeps its id
        if (f.gateOut) {
          const had = (before.gates ?? []).flatMap((x) => x.outputs ?? [])
          g.outputs = split(f.gateOut(r), /;|\n/).map((n): WayOutput => had.find((o) => norm(o.name) === norm(n)) ?? { id: slugId(n, [...used(), ...had.map((o) => o.id)]), name: n })
        }
        if (f.metrics) g.metrics = split(f.metrics(r), /;|\n/)
        const when = f.when?.(r)
        if (when && g.approver) {
          g.approvals = [{ by: g.approver, when }]
          delete g.approver
        }
        for (const k of ['outputs', 'metrics'] as const) if (!g[k]?.length && !was?.[k]) delete g[k]
        gates.push(g)
      }
      // one approval with no condition is the shorthand it was written as; no list left empty
      for (const g of gates) {
        if (g.approvals?.length === 1 && !g.approvals[0].when) {
          g.approver = g.approvals[0].by
          delete g.approvals
        }
        if (!g.approvals) delete g.approvals
      }
      way.gates = gates
    }
  }

  // ---- what the outputs and KPIs sheets say about them ----
  const outSheet = byKey.get('outputs')
  if (outSheet) {
    const [id, desc, by, kpi] = [reader(outSheet, 'id'), reader(outSheet, 'description'), reader(outSheet, 'by'), reader(outSheet, 'kpi')]
    for (const r of rowsOf(outSheet)) {
      const o = way.stages.flatMap((s) => s.outputs ?? []).find((x) => x.id === id?.(r))
      if (!o) continue
      if (desc) o.description = desc(r) || undefined
      if (by) o.by = by(r) ? (roleId(by(r)) ?? null) : null
      if (kpi) o.kpi = !!kpi(r) || undefined
      for (const k of ['description', 'kpi'] as const) if (o[k] === undefined) delete o[k]
      if (o.by === null) delete o.by
    }
  }
  const kpiSheet = byKey.get('kpis')
  if (kpiSheet && way.kpis) {
    const [id, nm, stage] = [reader(kpiSheet, 'id'), reader(kpiSheet, 'name'), reader(kpiSheet, 'stage')]
    const kpis: WayKpi[] = []
    for (const r of rowsOf(kpiSheet)) {
      const k = way.kpis.find((x) => x.id === id?.(r))
      if (!k) continue
      kpis.push({ ...k, name: nm?.(r) || k.name, stage: stageId(stage?.(r) ?? '') ?? k.stage })
    }
    way.kpis = kpis
  }

  // a gate after a stage that went, and the criteria that name what went, go with it
  const outs = new Set(way.stages.flatMap((s) => (s.outputs ?? []).map((o) => o.id)))
  way.gates = (way.gates ?? []).filter((g) => way.stages.some((s) => s.id === g.after)).map((g) => ({
    ...g,
    criteria: (g.criteria ?? []).map((c) => (c.kind === 'outputs' ? { ...c, outputs: c.outputs.filter((o) => outs.has(o)) } : c)).filter((c) => c.kind !== 'outputs' || c.outputs.length),
  }))
  way.links = (way.links ?? []).filter((l) => [l.source, l.target].every((x) => way.stages.some((s) => s.id === x) || !before.stages.some((s) => s.id === x)))
  return { way, problems: [...new Set([...problems, ...checkWay(way).map(problemText)])] }
}
