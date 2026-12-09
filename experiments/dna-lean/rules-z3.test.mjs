import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from './rules-z3.mjs'

const say = (message, when, then) => ({ message, ...(when ? { when } : {}), then })

test('independent rules: no conflict, nothing redundant, all can fire', async () => {
  const r = await analyze([
    say('pity names its species', { field: 'pity.kind', is: 'no-species' }, { field: 'pity.species', present: true }),
    say('a living religion says its sensitivity', { field: 'tradition', is: 'living-religion' }, { field: 'sensitivity', is: 'living-religion' }),
  ])
  assert.equal(r.status, 'OK')
  assert.deepEqual([r.redundant, r.neverFires, r.unsupported], [[], [], []])
})

test('two rules that contradict each other once a third forces the case: CONFLICT, and the core names all three', async () => {
  const r = await analyze([
    say('always the kind is x', null, { field: 'kind', is: 'x' }),
    say('x needs b', { field: 'kind', is: 'x' }, { field: 'b', present: true }),
    say('x forbids b', { field: 'kind', is: 'x' }, { field: 'b', absent: true }),
  ])
  assert.equal(r.status, 'CONFLICT')
  assert.deepEqual(r.conflict, ['always the kind is x', 'x needs b', 'x forbids b'])
})

test('the same pair WITHOUT the forcing rule is fine: a row can simply not be x (no false alarm)', async () => {
  const r = await analyze([
    say('x needs b', { field: 'kind', is: 'x' }, { field: 'b', present: true }),
    say('x forbids b', { field: 'kind', is: 'x' }, { field: 'b', absent: true }),
  ])
  assert.equal(r.status, 'OK')
  assert.deepEqual(r.neverFires, ['x needs b', 'x forbids b']) // each one can only hold if kind is not x: both are dead together
})

test('a rule the others already imply is redundant; one that is not, is kept', async () => {
  const r = await analyze([
    say('a present means b present', { field: 'a', present: true }, { field: 'b', present: true }),
    say('b present means c present', { field: 'b', present: true }, { field: 'c', present: true }),
    say('a present means c present', { field: 'a', present: true }, { field: 'c', present: true }),
  ])
  assert.deepEqual(r.redundant, ['a present means c present'])
})

test('isNot, in and nonEmpty, and atLeastOne, are understood', async () => {
  const r = await analyze([
    say('not the end means next', { field: 'end', isNot: true }, { field: 'next', nonEmpty: true }),
    say('paid is cosmetic or decor', { field: 'paid', is: 'cosmetic' }, { field: 'category', in: ['cosmetic', 'decor'] }),
    say('unlock names one', null, { atLeastOne: ['unlock.level', 'unlock.album'] }),
  ])
  assert.equal(r.status, 'OK')
  const c = await analyze([
    say('end is true', null, { field: 'end', is: true }),
    say('not the end means next', { field: 'end', isNot: true }, { field: 'next', nonEmpty: true }),
  ])
  assert.deepEqual(c.neverFires, ['not the end means next']) // with end forced true, the rule can never apply
})

test('what is not when/then is UNSUPPORTED, never guessed', async () => {
  const r = await analyze([{ ref: 'start', to: 'phases.id' }, say('x', null, { field: 'a', present: true })])
  assert.equal(r.unsupported.length, 1)
  assert.equal(r.checked, 1)
})
