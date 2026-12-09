// Declared rules «if A then B»: {when, then, each, message}. node --test npm/dna-render/when.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkPack } from './index.mjs'
import { runRules } from './define.mjs'

const KIND = `apiVersion: github.com/ruinosus/dna/v1
kind: Kind
metadata: {name: thing}
spec:
  title: A thing
  name: Thing
  owner: github.com/example/game/v1
  fields:
    pity: {type: object, fields: {kind: text, species: {type: list, of: text}}}
    helpers:
      type: list
      of: {type: object, fields: {id: id*, trigger: {type: object, fields: {by: text, cooldownSecs: number}}}}
    phases:
      type: list
      of: {type: object, fields: {id: id*, end: boolean, next: {type: list, of: id}}}
    shape: {type: object, fields: {kind: text, radius: number, points: {type: list, of: number}}}
    unlock: {type: object, fields: {albumComplete: boolean, level: integer}}
    paid: text
    category: text
  rules:
    - {when: {field: pity.kind, is: no-species}, then: {field: pity.species, present: true}}
    - {each: helpers, when: {field: trigger.by, is: schedule}, then: {field: trigger.cooldownSecs, present: true}, message: "by schedule: say how often (cooldownSecs)"}
    - {each: phases, when: {field: end, isNot: true}, then: {field: next, nonEmpty: true}}
    - {when: {field: shape.kind, isNot: polygon}, then: {field: shape.points, absent: true}}
    - {when: {field: paid, is: cosmetic}, then: {field: category, in: [cosmetic, decor]}}
    - {when: {field: unlock, present: true}, then: {atLeastOne: [unlock.albumComplete, unlock.level]}}
`
const file = (spec) => `apiVersion: github.com/example/game/v1
kind: Thing
metadata: {name: t}
spec:
  title: T
${spec}`
const check = (spec, kind = KIND) => checkPack([{ file: 'thing.kind.dna.yaml', text: kind }, { file: 't.thing.dna.yaml', text: file(spec) }]).errors
const run = (spec) => check(spec).map((e) => e.msg)

test('a file with none of the conditions true passes', () => assert.deepEqual(run(''), []))

test('if A then B: the condition off passes, on and met passes, on and missing fails with the field\'s path', () => {
  assert.deepEqual(run('  pity: {kind: other}\n'), [])
  assert.deepEqual(run('  pity: {kind: no-species, species: [tuna]}\n'), [])
  assert.deepEqual(run('  pity: {kind: no-species}\n'), ['pity.kind is "no-species": pity.species must be there'])
})

test('a missing discriminator does not trigger an is', () => assert.deepEqual(run('  pity: {species: [tuna]}\n'), []))

test('each: the rule runs on every row and the message and line are the row\'s', () => {
  const spec = '  helpers:\n    - {id: a, trigger: {by: schedule, cooldownSecs: 30}}\n    - {id: b, trigger: {by: schedule}}\n    - {id: c, trigger: {by: event}}\n'
  const errs = check(spec)
  assert.deepEqual(errs.map((e) => e.msg), ['by schedule: say how often (cooldownSecs)'])
  assert.equal(errs[0].line, 8) // the trigger of the second helper: its field is missing, so its nearest parent
})

test('present means there and not null: 0 and "" are there, null is not', () => {
  const trig = (v) => `  helpers:\n    - {id: a, trigger: {by: schedule, cooldownSecs: ${v}}}\n`
  assert.deepEqual(run(trig('0')), [])
  // the schema refuses a null number on its own; the rule says it is not there
  assert.ok(run(trig('null')).includes('by schedule: say how often (cooldownSecs)'))
})

test('isNot with nonEmpty: Flow\'s «next or end»', () => {
  const ph = (rows) => `  phases:\n${rows.map((r) => `    - ${r}`).join('\n')}\n`
  assert.deepEqual(run(ph(['{id: a, next: [b]}', '{id: b, end: true}'])), [])
  assert.deepEqual(run(ph(['{id: a, end: true}'])), [])
  assert.equal(run(ph(['{id: a, end: false, next: []}'])).length, 1)
  assert.equal(run(ph(['{id: a}'])).length, 1) // end missing counts as not true
  assert.equal(run(ph(['{id: a, next: []}'])).length, 1)
})

test('absent: a field that belongs to another shape is refused', () => {
  assert.deepEqual(run('  shape: {kind: polygon, points: [1, 2]}\n'), [])
  assert.deepEqual(run('  shape: {kind: circle, radius: 3}\n'), [])
  assert.deepEqual(run('  shape: {kind: circle, points: [1]}\n'), ['shape.kind is not "polygon": shape.points must be absent'])
})

test('in: a value of a list', () => {
  assert.deepEqual(run('  paid: cosmetic\n  category: decor\n'), [])
  assert.deepEqual(run('  paid: sold\n  category: weapon\n'), [])
  assert.deepEqual(run('  paid: cosmetic\n  category: weapon\n'), ['paid is "cosmetic": category must be one of "cosmetic", "decor"'])
})

test('atLeastOne: the row says one of the fields, reported on the row', () => {
  assert.deepEqual(run('  unlock: {level: 2}\n'), [])
  assert.deepEqual(run('  unlock: {albumComplete: true}\n'), [])
  assert.deepEqual(run('  unlock: {}\n'), ['unlock is there: say at least one of unlock.albumComplete, unlock.level'])
})

test('runRules: a Kind written in JS hands it over too (ruleSet)', () => {
  const rules = [{ when: { field: 'a', is: 1 }, then: { field: 'b', present: true } }]
  assert.deepEqual(runRules(rules, { a: 1, b: 0 }), [])
  assert.deepEqual(runRules(rules, { a: 1 }), [{ path: ['spec', 'b'], msg: 'a is 1: b must be there' }])
  assert.deepEqual(runRules(rules, { a: 2 }), [])
})

test('the declaration is checked', () => {
  const bad = (rule) => check('', KIND.replace(/  rules:[\s\S]*/, `  rules:\n    - ${rule}\n`)).map((e) => e.msg)
  assert.match(bad('{then: {field: pity.species, present: true}, when: {field: pity.kind}}')[0], /when says one of/)
  assert.match(bad('{when: {field: paid, is: x}, then: {field: category, present: false}}')[0], /present is true/)
  assert.match(bad('{when: {field: paid, is: x}, then: {atLeastOne: [category]}}')[0], /two fields or more/)
  assert.match(bad('{each: nothing, then: {field: a, present: true}}')[0], /nothing: no such field/)
  assert.match(bad('{when: {field: nowhere.x, is: 1}, then: {field: paid, present: true}}')[0], /nowhere: no such field/)
  assert.match(bad('{when: {field: paid, is: x, isNot: y}, then: {field: category, present: true}}')[0], /when says one of/)
  assert.match(bad('{when: {field: paid, is: x, bogus: 1}, then: {field: category, present: true}}')[0], /unknown bogus/)
})
