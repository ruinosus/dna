#!/usr/bin/env node
// build.mjs <file.tale.dna.yaml> [--out <dir>] [--check] [--video] [--render] [--install]
// Tale (DNA) -> <dir>/<name>.html (one offline page you flip through). With --video also <dir>/video/ (a hyperframes
// composition) and with --render the video/saida.mp4 (hyperframes and GSAP are installed on demand, see SKILL.md).
// --check only reads and checks the file (exit 1 with every error), writing nothing.
import { resolve } from 'node:path'
import { statSync } from 'node:fs'
import { loadTale } from './dna-tale.mjs'
import { buildPage } from './tale-page.mjs'
import { buildVideo, renderVideo, ensureHyperframes } from './tale-video.mjs'

const args = process.argv.slice(2), oi = args.indexOf('--out')
if (!args[0] || args[0].startsWith('--')) {
  console.error('usage: build.mjs <file.tale.dna.yaml> [--out <dir>] [--check] [--video] [--render] [--install]')
  process.exit(2)
}
const { doc, base } = loadTale(args[0])
if (args.includes('--check')) {
  console.log(`ok: ${doc.metadata.name} (Tale), ${doc.spec.cast.length} in the cast, ${doc.spec.scenes.length} scenes`)
  process.exit(0)
}
const out = resolve(oi < 0 ? '.' : args[oi + 1])
const p = buildPage(doc, base, out, `${doc.metadata.name}.html`)
console.log(`page: ${p.scenes} scenes, ${(p.bytes / 1e6).toFixed(2)} MB -> ${p.file}`)
if (args.includes('--video') || args.includes('--render')) {
  ensureHyperframes(args.includes('--install'))
  const v = buildVideo(doc, base, resolve(out, 'video'))
  console.log(`video project: ${v.seconds}s -> ${v.dir}/index.html`)
  if (args.includes('--render')) {
    const t = Date.now(), f = renderVideo(v.dir, resolve(v.dir, 'saida.mp4'))
    console.log(`mp4: ${f} (${(statSync(f).size / 1e6).toFixed(2)} MB, ${((Date.now() - t) / 1000).toFixed(0)} s)`)
  }
}
