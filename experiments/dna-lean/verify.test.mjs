import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, chmodSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyModel, loadModel, generateLean, checkLeanPolicy, evalNat, Unsupported } from './verify.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const good = readFileSync(join(here, 'purchase.dna.yaml'), 'utf8')
const wrong = readFileSync(join(here, 'purchase-wrong.dna.yaml'), 'utf8')
const row = (r, backend) => r.results.find((x) => x.backend === backend)

// A stand-in for the Lean binary: prints what the real one prints for a clean proof or one that uses sorry.
function fakeLean(body, code = 0) {
  const f = join(mkdtempSync(join(tmpdir(), 'fake-lean-')), 'lean')
  writeFileSync(f, `#!/bin/sh\n${body}\nexit ${code}\n`)
  chmodSync(f, 0o755)
  return f
}

test('subtraction truncates at zero (the reference semantics)', () => {
  assert.equal(evalNat({ sub: [1, 2] }, {}), 0n)
  assert.equal(evalNat({ sub: [5, 2] }, {}), 3n)
})

test('correct model: z3 proves it, boundary and free purchase pass', async () => {
  const r = await verifyModel(good, { leanBin: null })
  assert.equal(row(r, 'z3').status, 'PROVEN')
  assert.deepEqual(r.examples.map((e) => e.passes), [true, true, true])
  assert.equal(r.implementationVerified, false)
})

test('wrong model is rejected with a counterexample replayed concretely', async () => {
  const r = await verifyModel(wrong, { leanBin: null })
  const z = row(r, 'z3')
  assert.equal(z.status, 'DISPROVEN')
  assert.equal(z.replayedConcrete, 'FAIL')
  assert.ok(z.counterexample.price >= 1 && z.counterexample.price <= z.counterexample.balance)
})

test('without lean the lean row is ERROR, never PROVEN', async () => {
  const saved = process.env.PATH
  process.env.PATH = '/nonexistent'
  delete process.env.DNA_LEAN_BIN
  const r = await verifyModel(good)
  process.env.PATH = saved
  assert.equal(row(r, 'lean').status, 'ERROR')
  assert.equal(row(r, 'lean').executed, false)
})

test('kernel accepted + empty axiom list => lean PROVEN', async () => {
  const bin = fakeLean("echo \"'balance_conserved' does not depend on any axioms\"")
  const r = await verifyModel(good, { leanBin: bin })
  assert.equal(row(r, 'lean').status, 'PROVEN')
  assert.deepEqual(row(r, 'lean').axioms, [])
})

test('a proof that depends on sorryAx or any axiom is rejected', async () => {
  const bin = fakeLean("echo \"'balance_conserved' depends on axioms: [sorryAx]\"")
  const r = await verifyModel(good, { leanBin: bin })
  assert.equal(row(r, 'lean').status, 'ERROR')
  assert.match(row(r, 'lean').reason, /axioms not allowed/)
})

test('kernel rejection is ERROR, not a verdict', async () => {
  const bin = fakeLean('echo "error: type mismatch"', 1)
  const r = await verifyModel(good, { leanBin: bin })
  assert.equal(row(r, 'lean').status, 'ERROR')
})

test('policy: sorry, admit, axiom, native_decide, unsafe and foreign imports are refused', () => {
  const stmt = generateLean(loadModel(good)).statement
  for (const bad of ['sorry', 'admit', 'axiom cheat : False', 'native_decide', 'unsafe def x := 1', 'import Mathlib']) {
    const text = `import Init\n${stmt} by\n  ${bad}\n#print axioms balance_conserved\n`
    assert.ok(checkLeanPolicy(text, stmt).length > 0, bad)
  }
  assert.equal(checkLeanPolicy(generateLean(loadModel(good)).text, stmt).length, 0)
})

test('policy: an edited statement (weaker claim or extra premise) is refused by hash', () => {
  const g = generateLean(loadModel(good))
  const weaker = g.text.replace('(h : price ≤ balance)', '(h : price ≤ balance) (extra : balance = 0)')
  assert.ok(checkLeanPolicy(weaker, g.statement).some((p) => /statement changed/.test(p)))
  const swapped = g.text.replace('= balance :=', '= balance + 0 :=')
  assert.ok(checkLeanPolicy(swapped, g.statement).some((p) => /statement changed/.test(p)))
})

test('vacuous precondition is not accepted as a proof', async () => {
  const vac = good.replace('{le: [{var: price}, {var: balance}]}', '{eq: [1, 2]}')
  const r = await verifyModel(vac, { leanBin: null })
  assert.equal(row(r, 'z3').status, 'UNKNOWN')
  assert.match(row(r, 'z3').reason, /vacuous/)
})

test('outside the fragment is UNSUPPORTED', async () => {
  const mul = good.replace('{sub: [{var: balance}, {var: price}]}', '{mul: [{var: balance}, 2]}')
  const r = await verifyModel(mul, { leanBin: null })
  assert.equal(r.results[0].status, 'UNSUPPORTED')
  assert.throws(() => loadModel(good.replace('github.com/ruinosus/dna/v1', 'dna/v1')), Unsupported)
})
