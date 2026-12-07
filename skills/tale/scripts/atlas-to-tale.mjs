#!/usr/bin/env node
// atlas-to-tale.mjs <file.atlas.dna.yaml> --out <dir> [--art <dir with the Atlas images>] [--bg 960] [--piece 360]
// Atlas (DNA) -> Tale (DNA) with ALL chapters as scenes + reduced copies of the images (macOS sips).
//   chapter -> scene | plate image -> background | fold -> layers | story/lesson/solved -> lines | cast -> characters
// Writes <dir>/<name>.tale.dna.yaml and <dir>/images/. Then run build.mjs on that file.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve, basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { parseYaml } from './dna-tale.mjs'

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
if (!args[0] || !args.includes('--out')) { console.error('usage: atlas-to-tale.mjs <file.atlas.dna.yaml> --out <dir> [--art <dir>] [--bg 960] [--piece 360]'); process.exit(2) }
const atlasFile = resolve(args[0]), out = resolve(opt('--out')), art = resolve(opt('--art', resolve(dirname(atlasFile), 'pagina/art')))
const BG = opt('--bg', '960'), PIECE = opt('--piece', '360')
const doc = parseYaml(readFileSync(atlasFile, 'utf8'))
if (doc.kind !== 'Atlas') { console.error('kind must be Atlas'); process.exit(1) }
const s = doc.spec
mkdirSync(resolve(out, 'images'), { recursive: true })

const resized = new Set()
function shrink(name, kind) { // name = file stem in art/; returns the relative path in the Tale
  const src = resolve(art, name + '.png')
  if (!existsSync(src)) { console.error('ERROR missing image ' + src); process.exit(1) }
  const rel = kind === 'bg' ? `images/${name}.jpg` : `images/${name}.png`
  if (!resized.has(rel)) {
    resized.add(rel)
    const a = kind === 'bg' ? ['-s', 'format', 'jpeg', '-s', 'formatOptions', '62', '--resampleWidth', BG] : ['--resampleWidth', PIECE]
    execFileSync('sips', [...a, src, '--out', resolve(out, rel)], { stdio: 'ignore' })
  }
  return rel
}
const q = JSON.stringify, f = (n) => +n.toFixed(2)
const castById = Object.fromEntries(s.cast.map((c) => [c.id, c]))
const reading = (t) => Math.max(3.5, f(t.length * 0.065))

let y = `apiVersion: github.com/ruinosus/dna/v1
kind: Tale
metadata:
  name: ${doc.metadata.name}
spec:
  title: ${q(s.title)}
  pitch: ${q(s.pitch)}
  style:
    look: ${q(s.style.look)}
    palette: [${s.style.palette.map(q).join(', ')}]
  cast:
`
for (const c of s.cast) y += `    - {id: ${c.id}, name: ${q(c.name)}, image: ${shrink('cast-' + c.id, 'piece')}, look: ${q(c.look)}}\n`
y += '  scenes:\n'
s.chapters.forEach((ch, i) => {
  const first = ch.cast[0], last = ch.cast[ch.cast.length - 1]
  const d1 = reading(ch.story), d2 = reading(ch.lesson), d3 = reading(ch.solved)
  const at2 = f(0.5 + d1), at3 = f(at2 + d2), duration = f(at3 + d3 + 1)
  y += `    - id: ${ch.id}
      title: ${q(ch.name)}
      background: ${shrink(ch.id + '-plate', 'bg')}
      duration: ${duration}
      transition: ${i === 0 || i % 2 === 1 ? 'turn' : 'fade'}
      alt: ${q(ch.alt)}
      layers:\n`
  ch.fold.forEach((p, k) => { y += `        - {image: ${shrink(ch.id + '-' + p.id, 'piece')}, at: {x: ${p.at.x}, y: ${p.at.z}}, size: ${p.size}, animate: ${k % 2 ? 'rise' : 'sway'}, delay: ${f(0.3 + k * 0.3)}}\n` })
  y += `      lines:
        - {text: ${q(ch.story)}, by: narrator, at: 0.5}
        - {text: ${q(ch.lesson)}, by: ${first}, at: ${at2}}
        - {text: ${q(ch.solved)}, by: ${last}, at: ${at3}}
      characters:\n`
  ch.cast.forEach((cid, k) => {
    const n = ch.cast.length
    y += `        - {cast: ${cid}, at: {x: ${f(0.12 + 0.76 * (k + 0.5) / n)}, y: 0.62}, size: 0.17, animate: bob, enter: ${['left', 'bottom', 'right', 'top'][k % 4]}}\n`
  })
})
const file = resolve(out, `${doc.metadata.name}.tale.dna.yaml`)
writeFileSync(file, y)
console.log(`ok: ${s.chapters.length} chapters -> ${s.chapters.length} scenes, ${resized.size} reduced images -> ${file}`)
