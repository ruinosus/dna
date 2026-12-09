// Declared rules: sum, unique (already there) and ref, reachable (new). node --test npm/dna-render/rules.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkPack } from './index.mjs'
import { runRules } from './define.mjs'

const KIND = `apiVersion: github.com/ruinosus/dna/v1
kind: Kind
metadata: {name: journey}
spec:
  title: A journey
  name: Journey
  owner: github.com/example/game/v1
  fields:
    start: id*
    phases:
      type: list
      required: true
      key: id
      of:
        type: object
        fields:
          id: id*
          next: {type: list, of: id}
  rules:
    - {ref: start, to: phases.id}
    - {ref: phases.next, to: phases.id}
    - {reachable: phases.id, from: start, edges: next}
    - {unique: phases.id}
`
const file = (spec) => `apiVersion: github.com/example/game/v1
kind: Journey
metadata: {name: trip}
spec:
  title: Trip
${spec}`
const GOOD = '  start: a\n  phases:\n    - {id: a, next: [b]}\n    - {id: b, next: [c]}\n    - {id: c}\n'
const run = (spec) => checkPack([{ file: 'journey.kind.dna.yaml', text: KIND }, { file: 'trip.journey.dna.yaml', text: file(spec) }]).errors.map((e) => e.msg)

test('a good journey passes every rule', () => assert.deepEqual(run(GOOD), []))
test('ref: a start that names no phase', () => assert.match(run(GOOD.replace('start: a', 'start: z')).join('|'), /start: "z" is not one of phases\.id/))
test('ref: a next that names no phase, at the row', () => assert.match(run(GOOD.replace('next: [b]', 'next: [b, ghost]')).join('|'), /phases\.next: "ghost" is not one of phases\.id/))
test('reachable: an orphan phase', () => assert.match(run(GOOD.replace('next: [b]', 'next: []')).join('|'), /phases\.id: "b" is never reached from start \("a"\)/))
test('reachable: a loop back to the start is fine', () => assert.deepEqual(run(GOOD.replace('{id: c}', '{id: c, next: [a]}')), []))
test('an unknown start is reported once, by ref, with no reachable cascade', () => {
  const m = run(GOOD.replace('start: a', 'start: z'))
  assert.equal(m.filter((x) => /never reached/.test(x)).length, 0)
  assert.equal(m.filter((x) => /start: "z"/.test(x)).length, 1)
})
test('unique still works beside the new rules', () => assert.match(run(GOOD + '    - {id: a}\n').join('|'), /phases\.id: "a" is there twice/))

test('the declaration is checked: ref without to, reachable without edges, two operators in one rule, a list that is not a field', () => {
  const decl = (rule) => checkPack([{ file: 'journey.kind.dna.yaml', text: KIND.replace(/  rules:[\s\S]*$/, `  rules:\n    - ${rule}\n`) }]).errors.map((e) => e.msg).join('|')
  assert.match(decl('{ref: start}'), /ref needs to/)
  assert.match(decl('{reachable: phases.id, from: start}'), /reachable needs from .* and edges/)
  assert.match(decl('{unique: phases.id, ref: start, to: phases.id}'), /a rule is one of/)
  assert.match(decl('{ref: start, to: nothing.id}'), /nothing: no such field in fields/)
})

test('runRules, for a Kind written in JS: PASS is empty, a failure has path and msg', () => {
  const rules = [{ reachable: 'phases.id', from: 'start', edges: 'next' }]
  assert.deepEqual(runRules(rules, { start: 'a', phases: [{ id: 'a', next: ['b'] }, { id: 'b' }] }), [])
  const f = runRules(rules, { start: 'a', phases: [{ id: 'a' }, { id: 'b' }] })
  assert.deepEqual(f[0].path, ['spec', 'phases', 1])
})
