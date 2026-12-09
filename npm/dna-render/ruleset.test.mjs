// ruleSet: a Kind written in JS hands its rules over as data. node --test npm/dna-render/ruleset.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { use, check } from './index.mjs'

const ID = { type: 'string' }
use({
  apiVersion: 'github.com/example/jsgame/v1',
  kinds: {
    Trail: {
      schema: { type: 'object', required: ['title', 'start', 'stops'], properties: { title: ID, start: ID, stops: { type: 'array', items: { type: 'object', properties: { id: ID, next: { type: 'array', items: ID } } } } } },
      ruleSet: [{ ref: 'start', to: 'stops.id' }, { ref: 'stops.next', to: 'stops.id' }, { reachable: 'stops.id', from: 'start', edges: 'next' }, { unique: 'stops.id' }],
      rules: (s) => (s.stops.length < 2 ? [{ path: ['spec', 'stops'], msg: 'a trail has two stops at least' }] : []),
    },
  },
})
const doc = (spec) => check(`apiVersion: github.com/example/jsgame/v1\nkind: Trail\nmetadata: {name: t}\nspec:\n  title: T\n${spec}`, { file: 't.trail.dna.yaml' }).errors.map((e) => e.msg).join('|')

test('a good trail passes', () => assert.equal(doc('  start: a\n  stops:\n    - {id: a, next: [b]}\n    - {id: b}\n'), ''))
test('ruleSet ref', () => assert.match(doc('  start: a\n  stops:\n    - {id: a, next: [b, ghost]}\n    - {id: b}\n'), /stops\.next: "ghost" is not one of stops\.id/))
test('ruleSet reachable', () => assert.match(doc('  start: a\n  stops:\n    - {id: a}\n    - {id: b}\n'), /"b" is never reached from start/))
test('its own rules() still run beside the ruleSet', () => assert.match(doc('  start: a\n  stops:\n    - {id: a}\n'), /a trail has two stops at least/))
