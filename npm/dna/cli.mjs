#!/usr/bin/env node
// dna <skill> <file or folder> [options]: runs that skill's build with the same options, and gives back its exit code.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILLS = {
  'visual-explainer': 'explain an idea by drawing it — an explainer from a .chalk, .json or .mmd recipe',
  'visual-pitch': 'present by drawing — a pitch, an architecture, a decision, data, a timeline or a story (.chalk)',
  'incident-drill': 'play an incident drill made from a runbook (.drill.yaml)',
  'way-of-working': "map a team's way of working — stages, gates, roles, outputs (.way.yaml)",
  'service-blueprint': 'map a customer journey and who makes each moment happen (.blueprint.yaml)',
  'agent-review': 'compare Copilot Studio agents: patterns, who is off them, what is missing (a folder of cloned agents)',
  'process-simulation': 'simulate a process and ask «what if»: queues, people, assistants and costs (.sim)',
  'solution': 'put a process together as a solution: every piece checked, one page with a tab each (.solution.yaml)',
  'dna-notation': 'check a DNA file against its Kind — every error with its line — and draw it (<name>.<kind>.dna.yaml)',
  tale: 'tell a tale in scenes: one page you flip through, and a video on demand (<name>.tale.dna.yaml)',
  'tale-studio': 'make a picture book from a text: scenes, character sheets, generated pictures, two stops for the owner, a plan and a ceiling before any spend (a project folder)',
  codex: 'a project book, generated from what the project has: one page, a seal on every statement, gaps in the open (<name>.codex.dna.yaml)',
}
let [skill, ...args] = process.argv.slice(2)
// until 3.0.0, the games' inventory (moved to npx @ruinosus/keepforge-dna): dna find <what> <folder…>, dna matrix <folder…>
if (skill === 'find' && args.length) [skill, args] = ['dna-notation', [...args.slice(1), '--find', args[0]]]
else if (skill === 'matrix') [skill, args] = ['dna-notation', [...args, '--matrix']]
// any JSON into DNA (the Kind it declares and its data), with the round trip: dna import <data.json…>
else if (skill === 'import') [skill, args] = ['dna-notation', [...args, '--import']]
// DNA's names before 2.13.0 (Portuguese) rewritten in English, in place: dna migrate-names <folder | file…>
else if (skill === 'migrate-names') [skill, args] = ['dna-notation', [...args, '--migrate']]
const build = join(dirname(fileURLToPath(import.meta.url)), 'skills', skill ?? '', 'scripts/build.mjs')
if (!SKILLS[skill] || !existsSync(build)) {
  if (skill) console.error(`dna: no skill named «${skill}».`)
  console.error('usage: npx @ruinosus/dna <skill> <file or folder> [options]   (the options are the skill\'s own)\n')
  for (const [name, what] of Object.entries(SKILLS)) console.error(`  ${name.padEnd(19)} ${what}`)
  console.error(`\n  ${'find'.padEnd(19)} (moved to npx @ruinosus/keepforge-dna, here until 3.0.0) the games' mechanics: dna find <what> <folder…>`)
  console.error(`  ${'matrix'.padEnd(19)} (moved to npx @ruinosus/keepforge-dna, here until 3.0.0) the games' coverage: dna matrix <folder…>`)
  console.error(`  ${'import'.padEnd(19)} any JSON into DNA, then back, compared: dna import <file.json…> [--out <dir>] [--api <owner>]`)
  console.error(`  ${'migrate-names'.padEnd(19)} the names DNA had before 2.13.0 rewritten in English, in place: dna migrate-names <folder>`)
  process.exit(1)
}
const r = spawnSync(process.execPath, [build, ...args], { stdio: 'inherit' })
process.exit(r.status ?? 1)
