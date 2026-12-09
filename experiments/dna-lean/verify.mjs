// DNA x Lean pilot: shell purchase. Isolated experiment, not part of the DNA core.
// Validates a tiny typed fragment (dna-expr/0), generates Lean, runs Lean and Z3, writes a report.
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

export class Unsupported extends Error {}

const HEADER = 'github.com/ruinosus/dna/v1'
const SEMANTICS = 'dna-expr/0'
const FORBIDDEN = /\b(?:sorry|admit|axiom|native_decide|unsafe|implemented_by|extern|set_option)\b|\bimport\s+(?!Init\b)\S+/

// ---------- the fragment ----------
function one(e, ops) {
  const keys = e && typeof e === 'object' ? Object.keys(e) : []
  if (keys.length !== 1 || !ops.includes(keys[0])) throw new Unsupported(`outside dna-expr/0: ${JSON.stringify(e)}`)
  return keys[0]
}
function nat(e, vars) {
  if (typeof e === 'number') {
    if (!Number.isSafeInteger(e) || e < 0) throw new Unsupported(`not an exact natural: ${e}`)
    return e
  }
  const op = one(e, ['var', 'add', 'sub'])
  if (op === 'var') {
    if (!vars.includes(e.var)) throw new Unsupported(`unknown variable: ${e.var}`)
    return e
  }
  if (!Array.isArray(e[op]) || e[op].length !== 2) throw new Unsupported(`${op} needs two operands`)
  e[op].forEach((x) => nat(x, vars))
  return e
}
function prop(e, vars) {
  const op = one(e, ['le', 'eq'])
  if (!Array.isArray(e[op]) || e[op].length !== 2) throw new Unsupported(`${op} needs two operands`)
  e[op].forEach((x) => nat(x, vars))
  return e
}

export function loadModel(text) {
  const d = parse(text)
  if (d?.apiVersion !== HEADER || d.kind !== 'PurchaseModel' || !d.metadata?.name) throw new Unsupported('bad DNA header')
  const s = d.spec
  if (s?.semantics !== SEMANTICS) throw new Unsupported(`semantics must be ${SEMANTICS}`)
  const params = Object.keys(s.parameters ?? {})
  if (params.length === 0 || params.some((p) => s.parameters[p] !== 'nat')) throw new Unsupported('parameters must all be nat')
  const outs = Object.keys(s.effect ?? {})
  if (outs.length !== 1) throw new Unsupported('exactly one effect output')
  prop(s.precondition, params)
  nat(s.effect[outs[0]], params)
  prop(s.postcondition?.assert, [...params, outs[0]])
  return { name: d.metadata.name, params, out: outs[0], pre: s.precondition, effect: s.effect[outs[0]], post: s.postcondition.assert, postId: s.postcondition.id, examples: s.examples ?? [] }
}

// ---------- concrete evaluator (the reference semantics: sub truncates at zero) ----------
export function evalNat(e, env) {
  if (typeof e === 'number') return BigInt(e)
  if ('var' in e) return BigInt(env[e.var])
  if ('add' in e) return evalNat(e.add[0], env) + evalNat(e.add[1], env)
  const a = evalNat(e.sub[0], env), b = evalNat(e.sub[1], env)
  return a >= b ? a - b : 0n
}
export function evalProp(e, env) {
  if ('le' in e) return evalNat(e.le[0], env) <= evalNat(e.le[1], env)
  return evalNat(e.eq[0], env) === evalNat(e.eq[1], env)
}
const withOut = (m, env) => ({ ...env, [m.out]: evalNat(m.effect, env) })

// ---------- Lean ----------
const leanNat = (e) => typeof e === 'number' ? String(e) : 'var' in e ? e.var : 'add' in e ? `(${leanNat(e.add[0])} + ${leanNat(e.add[1])})` : `(${leanNat(e.sub[0])} - ${leanNat(e.sub[1])})`
const leanProp = (e) => 'le' in e ? `${leanNat(e.le[0])} ≤ ${leanNat(e.le[1])}` : `${leanNat(e.eq[0])} = ${leanNat(e.eq[1])}`
const sha = (s) => 'sha256:' + createHash('sha256').update(s).digest('hex')

export function leanStatement(m) {
  const args = m.params.join(' ')
  const post = leanProp(m.post).replaceAll(new RegExp(`\\b${m.out}\\b`, 'g'), `${m.out} ${args}`)
  return `theorem ${m.postId.replaceAll('-', '_')} (${args} : Nat) (h : ${leanProp(m.pre)}) :\n    ${post} :=`
}
export function generateLean(m) {
  const stmt = leanStatement(m)
  const thm = m.postId.replaceAll('-', '_')
  const text = `import Init\n\ndef ${m.out} (${m.params.join(' ')} : Nat) : Nat :=\n  ${leanNat(m.effect)}\n\n${stmt} by\n  unfold ${m.out}\n  omega\n\n#print axioms ${thm}\n`
  return { text, statement: stmt, statementHash: sha(stmt), theorem: thm }
}
// Refutation: the negation of the universal claim, proved with a concrete witness.
export function generateRefutation(m, w) {
  const args = m.params.join(' ')
  const thm = m.postId.replaceAll('-', '_') + '_refuted'
  const post = leanProp(m.post).replaceAll(new RegExp(`\\b${m.out}\\b`, 'g'), `${m.out} ${args}`)
  const vals = m.params.map((p) => w[p]).join(' ')
  const text = `import Init\n\ndef ${m.out} (${args} : Nat) : Nat :=\n  ${leanNat(m.effect)}\n\ntheorem ${thm} :\n    ¬ (∀ ${args} : Nat, ${leanProp(m.pre)} → ${post}) := by\n  intro holds\n  have h := holds ${vals} (by decide)\n  revert h\n  decide\n\n#print axioms ${thm}\n`
  return { text, theorem: thm }
}

// The mechanical rules an agent-supplied or generated Lean file must pass before any result counts.
export function checkLeanPolicy(text, expectedStatement) {
  const problems = []
  const noComments = text.replace(/--.*$/gm, '')
  if (FORBIDDEN.test(noComments)) problems.push('forbidden construct: ' + noComments.match(FORBIDDEN)[0].trim())
  if (expectedStatement && !text.includes(expectedStatement)) problems.push('statement changed: the theorem is not the approved one')
  if (!/#print axioms/.test(text)) problems.push('missing #print axioms')
  return problems
}

export function leanBinary() {
  if (process.env.DNA_LEAN_BIN) return process.env.DNA_LEAN_BIN
  for (const d of (process.env.PATH ?? '').split(':')) if (d && existsSync(join(d, 'lean'))) return join(d, 'lean')
  return null
}
const ALLOWED_AXIOMS = ['propext', 'Classical.choice', 'Quot.sound']

// Runs `lean file.lean`; the kernel's word is the exit code, the axiom list is read from #print axioms.
export function runLean(text, theorem, bin = leanBinary()) {
  if (!bin) return { executed: false, status: 'ERROR', reason: 'lean-not-installed' }
  const dir = mkdtempSync(join(tmpdir(), 'dna-lean-'))
  const file = join(dir, 'Check.lean')
  writeFileSync(file, text)
  let out = '', code = 0
  try { out = execFileSync(bin, [file], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { code = e.status ?? 1; out = String(e.stdout ?? '') + String(e.stderr ?? '') }
  if (code !== 0) return { executed: true, status: 'ERROR', reason: 'lean rejected the file', output: out.slice(0, 600) }
  if (new RegExp(`'${theorem}' does not depend on any axioms`).test(out)) return { executed: true, status: 'OK', axioms: [], output: out.trim() }
  const m = out.match(/depends on axioms: \[(.*?)\]/)
  const axioms = m ? m[1].split(',').map((x) => x.trim()) : ['?']
  // Lean's own foundation (omega and Nat.sub_add_cancel already use propext). Anything else (sorryAx, *_native, a custom axiom) is refused.
  if (axioms.every((x) => ALLOWED_AXIOMS.includes(x))) return { executed: true, status: 'OK', axioms, output: out.trim() }
  return { executed: true, status: 'AXIOMS', axioms, output: out.trim() }
}

// ---------- Z3 ----------
let z3Ctx
async function z3() {
  if (!z3Ctx) {
    const { init } = await import('z3-solver')
    const { Context } = await init()
    z3Ctx = Context('main')
  }
  return z3Ctx
}
function z3Nat(C, e, vars) {
  if (typeof e === 'number') return C.Int.val(e)
  if ('var' in e) return vars[e.var]
  if ('add' in e) return z3Nat(C, e.add[0], vars).add(z3Nat(C, e.add[1], vars))
  const a = z3Nat(C, e.sub[0], vars), b = z3Nat(C, e.sub[1], vars)
  return C.If(a.ge(b), a.sub(b), C.Int.val(0))
}
function z3Prop(C, e, vars) {
  return 'le' in e ? z3Nat(C, e.le[0], vars).le(z3Nat(C, e.le[1], vars)) : z3Nat(C, e.eq[0], vars).eq(z3Nat(C, e.eq[1], vars))
}
async function z3Check(m, extra) {
  const C = await z3()
  const vars = Object.fromEntries(m.params.map((p) => [p, C.Int.const(p)]))
  const s = new C.Solver()
  m.params.forEach((p) => s.add(vars[p].ge(0)))
  s.add(z3Prop(C, m.pre, vars))
  vars[m.out] = z3Nat(C, m.effect, vars)
  extra(C, s, vars)
  const r = await s.check()
  const model = r === 'sat' ? Object.fromEntries(m.params.map((p) => [p, Number(s.model().eval(vars[p]).toString())])) : null
  return { r, model }
}

// ---------- the whole check of one model ----------
export async function verifyModel(text, opts = {}) {
  const report = { model: null, scope: 'every natural balance and price that satisfies the precondition', semantics: SEMANTICS, assumptions: [], implementationVerified: false, notClaimed: ['the running game', 'the Luau implementation', 'that this property is the owner\'s intention'], results: [] }
  let m
  try { m = loadModel(text) } catch (e) {
    if (e instanceof Unsupported) return { ...report, results: [{ backend: 'dna', status: 'UNSUPPORTED', reason: e.message }] }
    return { ...report, results: [{ backend: 'dna', status: 'ERROR', reason: String(e.message) }] }
  }
  report.model = m.name
  report.assumptions = [`precondition: ${leanProp(m.pre)}`]
  const examples = m.examples.map((x) => ({ name: x.name, passes: evalProp(m.pre, x) ? evalProp(m.post, withOut(m, x)) : 'precondition-false' }))
  report.examples = examples
  const gen = generateLean(m)
  report.statementHash = gen.statementHash

  // Z3 first: vacuity, then proof or counterexample (always replayed by the concrete evaluator).
  const sat = await z3Check(m, () => {})
  const z3row = { backend: 'z3', trust: 'z3' }
  if (sat.r !== 'sat') z3row.status = 'UNKNOWN', z3row.reason = 'vacuous: the precondition cannot be satisfied (or z3 gave up)'
  else {
    report.witness = sat.model
    const neg = await z3Check(m, (C, s, v) => s.add(C.Not(z3Prop(C, m.post, v))))
    if (neg.r === 'unsat') z3row.status = 'PROVEN'
    else if (neg.r === 'sat') {
      const replay = !evalProp(m.post, withOut(m, neg.model))
      if (replay) z3row.status = 'DISPROVEN', z3row.counterexample = neg.model, z3row.replayedConcrete = 'FAIL'
      else z3row.status = 'ERROR', z3row.reason = 'z3 counterexample did not replay: solver and evaluator disagree'
    } else z3row.status = 'UNKNOWN', z3row.reason = 'z3 gave no answer'
  }
  report.results.push(z3row)

  // Lean: PROVEN only when the kernel accepted the file and the axiom list is empty.
  const leanRow = { backend: 'lean', trust: 'lean-kernel', toolchain: readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'lean-toolchain'), 'utf8').trim() }
  const isDisproved = z3row.status === 'DISPROVEN'
  const file = isDisproved ? generateRefutation(m, z3row.counterexample) : gen
  const problems = checkLeanPolicy(file.text, isDisproved ? null : gen.statement)
  if (problems.length) Object.assign(leanRow, { status: 'ERROR', reason: problems.join('; ') })
  else {
    const run = runLean(file.text, file.theorem, opts.leanBin)
    if (!run.executed) Object.assign(leanRow, { status: 'ERROR', reason: run.reason, executed: false })
    else if (run.status === 'OK') Object.assign(leanRow, { status: isDisproved ? 'DISPROVEN' : 'PROVEN', executed: true, axioms: run.axioms, ...(isDisproved ? { counterexample: z3row.counterexample, replayedConcrete: 'FAIL' } : {}) })
    else if (run.status === 'AXIOMS') Object.assign(leanRow, { status: 'ERROR', executed: true, reason: 'axioms not allowed', axioms: run.axioms })
    else Object.assign(leanRow, { status: 'ERROR', executed: true, reason: run.reason, output: run.output })
  }
  report.results.push(leanRow)
  report.generatedLean = file.text
  return report
}

// ---------- CLI ----------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2)
  const here = dirname(fileURLToPath(import.meta.url))
  const list = files.length ? files : [join(here, 'purchase.dna.yaml'), join(here, 'purchase-wrong.dna.yaml')]
  const out = []
  for (const f of list) out.push({ file: f, ...(await verifyModel(readFileSync(f, 'utf8'))) })
  console.log(JSON.stringify(out, null, 2))
  process.exit(0)
}
