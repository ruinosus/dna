// DNA x Z3 on the REAL declared rules («if A then B», DNA 2.29 when/then). Isolated experiment, not part of the DNA core.
// It reads the rules as data (the same objects the core runs) and asks Z3 three questions about a SET of rules:
//   conflict   : can ONE row satisfy all of them at once? (UNSAT = the rules contradict each other; the core says which)
//   redundant  : is a rule already implied by the others? (then it can go)
//   neverFires : can a rule's `when` ever be true while the others hold? (else the rule is dead)
// It sees the rules, not the schema: «conflict» is a hard fact, «ok» only means no contradiction among the rules themselves.
// Rules that are not when/then (ref, reachable, sum, unique) are reported UNSUPPORTED, never guessed.
import { fileURLToPath } from 'node:url'

export class Unsupported extends Error {}

const PRED = ['is', 'isNot', 'in', 'present', 'absent', 'nonEmpty']
const isWhenThen = (r) => r && typeof r === 'object' && r.then !== undefined

let ctx
async function z3() {
  if (!ctx) {
    const { init } = await import('z3-solver')
    ctx = Context(await init())
  }
  return ctx
}
const Context = ({ Context: C }) => C('rules')

// one symbolic row: per field a presence flag, a value (an Int standing for a literal) and a non-empty flag
function fieldsOf(C, rules) {
  const f = new Map(), lits = new Map()
  const lit = (v) => { const k = JSON.stringify(v); if (!lits.has(k)) lits.set(k, lits.size + 1); return lits.get(k) }
  const get = (path) => {
    if (!f.has(path)) f.set(path, { here: C.Bool.const(`${path}.here`), val: C.Int.const(`${path}.val`), full: C.Bool.const(`${path}.full`) })
    return f.get(path)
  }
  return { get, lit }
}

function pred(C, F, p) {
  const bad = Object.keys(p).filter((k) => !PRED.includes(k) && k !== 'field')
  if (bad.length || !p.field) throw new Unsupported(`outside when/then: ${JSON.stringify(p)}`)
  const x = F.get(p.field)
  if (p.is !== undefined) return C.And(x.here, x.val.eq(F.lit(p.is)))
  if (p.isNot !== undefined) return C.Not(C.And(x.here, x.val.eq(F.lit(p.isNot))))
  if (p.in !== undefined) return C.And(x.here, C.Or(...p.in.map((v) => x.val.eq(F.lit(v)))))
  if (p.present !== undefined) return x.here
  if (p.absent !== undefined) return C.Not(x.here)
  return C.And(x.here, x.full) // nonEmpty
}

function encode(C, F, r) {
  if (!isWhenThen(r)) throw new Unsupported(`not a when/then rule: ${Object.keys(r).join(',')}`)
  const then = r.then.atLeastOne ? C.Or(...r.then.atLeastOne.map((field) => F.get(field).here)) : pred(C, F, r.then)
  const when = r.when ? pred(C, F, r.when) : null
  return { when, rule: when ? C.Implies(when, then) : then }
}

const label = (r, i) => r.message ?? `rule ${i}`

// rules: a list of declared rules. Returns {status, conflicts, redundant, neverFires, unsupported}.
export async function analyze(rules) {
  const C = await z3()
  const F = fieldsOf(C, rules)
  const enc = [], unsupported = []
  rules.forEach((r, i) => { try { enc.push({ i, ...encode(C, F, r) }) } catch (e) { if (e instanceof Unsupported) unsupported.push({ rule: label(r, i), reason: e.message }); else throw e } })
  const report = { checked: enc.length, unsupported, conflict: null, redundant: [], neverFires: [], scope: 'the rules among themselves; the schema is not read' }
  const solver = () => { const s = new C.Solver(); enc.forEach((e) => s.add(C.Implies(C.Bool.const(`on${e.i}`), e.rule))); return s }
  const on = (ids) => ids.map((i) => C.Bool.const(`on${i}`))
  const all = enc.map((e) => e.i)

  // conflict: all together, with the smallest core Z3 gives
  const s = solver()
  if (await s.check(...on(all)) === 'unsat') {
    const vec = await s.unsatCore()
    const core = Array.from({ length: vec.length() }, (_, k) => Number(String(vec.get(k)).replace('on', '')))
    report.conflict = core.sort((a, b) => a - b).map((i) => label(rules[i], i))
    report.status = 'CONFLICT'
    return report
  }
  report.status = 'OK'

  for (const e of enc) {
    // redundant: the others hold and this one is broken: impossible = implied
    const s2 = solver()
    s2.add(C.Not(e.rule))
    if (await s2.check(...on(all.filter((i) => i !== e.i))) === 'unsat') report.redundant.push(label(rules[e.i], e.i))
    // never fires: its `when` can never be true while all rules hold
    if (e.when) {
      const s3 = solver()
      s3.add(e.when)
      if (await s3.check(...on(all)) === 'unsat') report.neverFires.push(label(rules[e.i], e.i))
    }
  }
  return report
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { parse } = await import('yaml')
  const { readFileSync } = await import('node:fs')
  const rules = parse(readFileSync(process.argv[2], 'utf8'))
  console.log(JSON.stringify(await analyze(rules), null, 2))
}
