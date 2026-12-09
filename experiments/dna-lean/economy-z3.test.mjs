import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { check, loadRule, Unsupported } from './economy-z3.mjs'

const file = readFileSync(fileURLToPath(new URL('./pier-sell-total.economy.dna.yaml', import.meta.url)), 'utf8')

test('the pier rule: both claims PROVEN, both mutants REJECTED', async () => {
  const r = await check(file)
  assert.equal(r.ok, true)
  assert.deepEqual(r.claims.map((c) => c.status), ['PROVEN', 'PROVEN'])
  assert.deepEqual(r.mutants.map((m) => m.status), ['REJECTED', 'REJECTED'])
  const { base, n1, n2 } = r.mutants[0].counterexample // any witness must really break it under round-up
  const up = (n) => Math.floor((base * n * 115 + 99) / 100)
  assert.ok(up(n1) + up(n2) > up(n1 + n2))
})

test('a real effect that rounds up is DISPROVEN on the split claim', async () => {
  const bad = file.replace(/effect:\s+# Mar[^\n]*\n\s+div: \[\{mul: \[\{var: base\}, \{var: n\}, 115\]\}, 100\]/, 'effect:\n    div: [{add: [{mul: [{var: base}, {var: n}, 115]}, 99]}, 100]')
  const r = await check(bad)
  assert.equal(r.ok, false)
  assert.equal(r.claims.find((c) => c.id === 'split-never-pays-more').status, 'DISPROVEN')
})

test('a mutant that survives makes the proof vacuous (not ok)', async () => {
  const same = file.replace('effect: {div: [{mul: [{var: base}, {var: n}, 85]}, 100]}', 'effect: {div: [{mul: [{var: base}, {var: n}, 115]}, 100]}')
  const r = await check(same)
  assert.equal(r.ok, false)
  assert.equal(r.mutants.find((m) => m.id === 'penalty-85').status, 'SURVIVED')
})

test('outside the fragment is refused, not approximated', () => {
  assert.throws(() => loadRule(file.replace('natural}', 'float}')), Unsupported)
  assert.throws(() => loadRule(file.replace('dna-economy/0', 'x/9')), Unsupported)
})

test('division by a non-literal is UNSUPPORTED', async () => {
  const bad = file.replace('115]}, 100]\n  claims', '115]}, {var: n}]\n  claims')
  await assert.rejects(() => check(bad), Unsupported)
})
