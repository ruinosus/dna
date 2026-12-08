// Publishes to npm the packages whose version is not there yet — run by .github/workflows/publish-npm.yml on every
// GitHub release, with npm's Trusted Publishing (OIDC: no token anywhere; each package lists this repository and that
// workflow as its trusted publisher on npmjs.com). A version already on npm is skipped, so a release that changed
// nothing of a package publishes nothing of it.
//
//   node dev/dna/tools/publish.mjs [--dry-run]
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
// visual-explainer is left out of the list (its engine source is in dev/drawing-engine now; adding it is a separate decision)
// keepforge-kinds moved to the keepforge repository (packages/dna-games), which publishes it; the copy here only serves
// DNA 2.x's games alias until 3.0.0
const PACKAGES = ['npm/dna-render', 'npm/dna']
const dry = process.argv.includes('--dry-run')
let failed = 0

for (const dir of PACKAGES) {
  const { name, version } = JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'))
  let there = false
  try { there = execFileSync('npm', ['view', `${name}@${version}`, 'version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === version } catch {}
  if (there) { console.log(`• ${name}@${version} is on npm already`); continue }
  console.log(`→ ${name}@${version}${dry ? ' (dry run)' : ''}`)
  const r = spawnSync('npm', ['publish', '--workspace', dir, '--access', 'public', ...(dry ? ['--dry-run'] : [])], { cwd: repo, stdio: 'inherit' })
  if (r.status !== 0) { console.log(`✗ ${name}@${version} was not published`); failed++ } else console.log(`✓ ${name}@${version}${dry ? ' would be published' : ' published'}`)
}
process.exit(failed ? 1 : 0)
