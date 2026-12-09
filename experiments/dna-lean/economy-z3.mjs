// EconomyRule (dna-economy/0): a function with preconditions, an effect and claims, proved by Z3 for every integer.
// Isolated experiment, not part of the DNA core. Proves the MODEL (exact integers), not the Luau (doubles).
import { init } from 'z3-solver'
import { parse } from 'yaml'

export class Unsupported extends Error {}

function one(e, ops) {
  const k = e && typeof e === 'object' ? Object.keys(e) : []
  if (!ops.includes(k[0]) && !(k[0] === 'with' && ops.includes('apply'))) throw new Unsupported(`outside dna-economy/0: ${JSON.stringify(e)}`)
  return k[0]
}

// term -> Z3 Int; env maps variable names to Z3 Ints; fn is {params, pre, effect} of the declared function
function term(e, env, ctx) {
  if (typeof e === 'number') {
    if (!Number.isSafeInteger(e) || e < 0) throw new Unsupported(`not an exact natural: ${e}`)
    return ctx.C.Int.val(e)
  }
  if (e && e.var !== undefined) {
    if (!(e.var in env)) throw new Unsupported(`unknown variable: ${e.var}`)
    return env[e.var]
  }
  if (e && e.apply !== undefined) {
    if (e.apply !== ctx.fn.name) throw new Unsupported(`unknown function: ${e.apply}`)
    const inner = {}
    for (const p of ctx.fn.params) {
      if (!(p in (e.with ?? {}))) throw new Unsupported(`apply misses ${p}`)
      inner[p] = term(e.with[p], env, ctx)
    }
    for (const p of ctx.fn.pre) ctx.facts.push(cmp(p, inner, ctx)) // the precondition holds where it is applied
    return term(ctx.effect, inner, ctx)
  }
  const op = one(e, ['mul', 'add', 'sub', 'div'])
  const a = e[op]
  if (!Array.isArray(a) || a.length < 2 || (op === 'div' && a.length !== 2)) throw new Unsupported(`${op} needs operands`)
  const xs = a.map((x) => term(x, env, ctx))
  if (op === 'div') {
    if (typeof a[1] !== 'number' || a[1] <= 0) throw new Unsupported('div needs a positive literal divisor')
    return xs[0].div(xs[1]) // Z3 Int div on non-negative operands is floor
  }
  return xs.reduce((s, x) => (op === 'mul' ? s.mul(x) : op === 'sub' ? s.sub(x) : s.add(x))) // sub is exact (no truncation): a negative result is visible
}
function cmp(e, env, ctx) {
  const op = one(e, ['ge', 'le', 'eq'])
  if (!Array.isArray(e[op]) || e[op].length !== 2) throw new Unsupported(`${op} needs two operands`)
  const [x, y] = e[op].map((t) => term(t, env, ctx))
  return op === 'ge' ? x.ge(y) : op === 'le' ? x.le(y) : x.eq(y)
}

export function loadRule(text) {
  const d = parse(text)
  if (d?.apiVersion !== 'github.com/ruinosus/dna/v1' || d.kind !== 'EconomyRule' || !d.metadata?.name) throw new Unsupported('bad DNA header')
  const s = d.spec
  if (s?.semantics !== 'dna-economy/0') throw new Unsupported('semantics must be dna-economy/0')
  const params = Object.keys(s.parameters ?? {})
  if (!params.length || params.some((p) => s.parameters[p] !== 'natural')) throw new Unsupported('parameters must all be natural')
  if (!s.function || !s.effect || !(s.claims ?? []).length) throw new Unsupported('function, effect and claims are required')
  return { name: d.metadata.name, fn: { name: s.function, params, pre: s.preconditions ?? [] }, effect: s.effect, claims: s.claims, mutants: s.mutants ?? [] }
}

async function prove(z3, rule0, effect, claim, pre) {
  const rule = pre ? { ...rule0, fn: { ...rule0.fn, pre } } : rule0
  const { Context } = z3
  const C = Context('e')
  const env = {}
  for (const v of claim.vars) env[v] = C.Int.const(v)
  const ctx = { C, fn: rule.fn, effect, facts: [] }
  const assertion = cmp(claim.assert, env, ctx)
  const s = new C.Solver()
  for (const v of claim.vars) s.add(env[v].ge(0))
  for (const a of claim.assume ?? []) s.add(cmp(a, env, ctx))
  for (const f of ctx.facts) s.add(f)
  s.add(C.Not(assertion))
  const r = await s.check()
  if (r === 'unsat') return { status: 'PROVEN' }
  if (r === 'sat') return { status: 'DISPROVEN', counterexample: Object.fromEntries(claim.vars.map((v) => [v, Number(s.model().eval(env[v]).toString())])) }
  return { status: 'UNKNOWN' }
}

// ok only when every claim is PROVEN and every mutant is DISPROVEN on the claim it names
export async function check(text) {
  const rule = loadRule(text)
  const z3 = await init()
  const claims = []
  for (const c of rule.claims) claims.push({ id: c.id, ...(await prove(z3, rule, rule.effect, c)) })
  const mutants = []
  for (const m of rule.mutants) {
    const c = rule.claims.find((x) => x.id === m.breaks)
    if (!c) throw new Unsupported(`mutant ${m.id} names an unknown claim`)
    const r = await prove(z3, rule, m.effect ?? rule.effect, c, m.preconditions)
    mutants.push({ id: m.id, breaks: m.breaks, status: r.status === 'DISPROVEN' ? 'REJECTED' : 'SURVIVED', counterexample: r.counterexample })
  }
  const ok = claims.every((c) => c.status === 'PROVEN') && mutants.every((m) => m.status === 'REJECTED') && mutants.length > 0
  return { rule: rule.name, ok, claims, mutants }
}
