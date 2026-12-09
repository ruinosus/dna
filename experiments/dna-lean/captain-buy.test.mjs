import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { check } from './economy-z3.mjs'

test('the captain buy: never negative, pays exactly the price; both mutants REJECTED (one drops a precondition)', async () => {
  const r = await check(readFileSync(fileURLToPath(new URL('./captain-buy.economy.dna.yaml', import.meta.url)), 'utf8'))
  assert.equal(r.ok, true)
  assert.deepEqual(r.claims.map((c) => c.status), ['PROVEN', 'PROVEN'])
  assert.deepEqual(r.mutants.map((m) => m.status), ['REJECTED', 'REJECTED'])
})
