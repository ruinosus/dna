#!/usr/bin/env node
// tale-video.mjs <file.tale.dna.yaml> --out <dir> [--render]
// Tale (DNA) -> a hyperframes composition (index.html + gsap.min.js + assets) and, with --render, saida.mp4.
// Always runs hyperframes with telemetry/update/auto-install off and GSAP local. Exports buildVideo() for build.mjs.
import { writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { loadTale, CAPTION, captionOutAt } from './dna-tale.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
// hyperframes and GSAP are installed on demand, outside the repository: TALE_HYPERFRAMES_DIR (default ~/.cache/dna-tale/hyperframes).
// Install once: npm install --prefix "$HOME/.cache/dna-tale/hyperframes" hyperframes@0.10.21 gsap  (or run with --install).
const DIR = process.env.TALE_HYPERFRAMES_DIR || resolve(homedir(), '.cache/dna-tale/hyperframes')
const HF = resolve(DIR, 'node_modules/.bin/hyperframes')
const GSAP = resolve(DIR, 'node_modules/gsap/dist/gsap.min.js')
export function ensureHyperframes(install = false) {
  if (install && !existsSync(HF)) {
    mkdirSync(DIR, { recursive: true })
    execFileSync('npm', ['install', '--prefix', DIR, '--no-audit', '--no-fund', 'hyperframes@0.10.21', 'gsap'], { stdio: 'inherit', env: SAFE_ENV })
  }
  if (!existsSync(HF) || !existsSync(GSAP)) {
    console.error(`hyperframes or GSAP not found in ${DIR}. Install them once:\n  npm install --prefix "${DIR}" hyperframes@0.10.21 gsap\nor add --install. They are not part of this skill.`)
    process.exit(1)
  }
}
const W = 1280, H = 720, T = 0.9 // size; transition length in seconds (overlap between scenes)
const SAFE_ENV = { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1', HYPERFRAMES_NO_AUTO_INSTALL: '1' }

const audioLen = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f]).toString()
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const n2 = (x) => +x.toFixed(3)

export function buildVideo(doc, base, out) {
  const s = doc.spec, cast = Object.fromEntries(s.cast.map((c) => [c.id, c]))
  mkdirSync(out, { recursive: true })
  const used = new Set()
  const A = (rel) => { // copy an asset next to index.html, keeping its relative path
    if (!used.has(rel)) { used.add(rel); mkdirSync(dirname(resolve(out, rel)), { recursive: true }); copyFileSync(resolve(base, rel), resolve(out, rel)) }
    return rel
  }
  const total = s.scenes.reduce((a, x) => a + x.duration, 0)
  let t0 = 0, html = '', js = '', audio = ''
  s.scenes.forEach((x, i) => {
    const d = x.duration, p = `s${i}`, last = i === s.scenes.length - 1, tr = x.transition || 'turn'
    html += `<section id="${p}" class="clip scene" data-start="${n2(t0)}" data-duration="${n2(d + (last ? 0 : T))}" data-track-index="${i % 2}">
  <img class="bg" src="${A(x.background)}" alt="${esc(x.alt)}">\n`
    ;(x.layers || []).forEach((L, k) => {
      html += `  <img id="${p}-L${k}" class="ly" src="${A(L.image)}" style="left:${L.at.x * 100}%;top:${L.at.y * 100}%;width:${(L.size || 0.25) * 100}%">\n`
      js += `tl.fromTo("#${p}-L${k}",{opacity:0,y:40},{opacity:1,y:0,duration:.8,ease:"power2.out",immediateRender:false},${n2(t0 + (L.delay || 0))});\n`
      if (L.animate === 'sway') js += `tl.fromTo("#${p}-L${k}",{rotation:0},{rotation:3,duration:1.2,yoyo:true,repeat:${Math.max(1, Math.floor(d / 2.4)) * 2 - 1},ease:"sine.inOut",immediateRender:false},${n2(t0 + 1)});\n`
    })
    ;(x.characters || []).forEach((C, k) => {
      const c = cast[C.cast], from = { left: { x: -300 }, right: { x: 300 }, bottom: { y: 200 }, top: { y: -200 } }[C.enter || 'fade'] || {}
      html += `  <img id="${p}-C${k}" class="ch" src="${A(c.image)}" style="left:${C.at.x * 100}%;top:${C.at.y * 100}%;width:${(C.size || 0.2) * 100}%">\n`
      js += `tl.fromTo("#${p}-C${k}",{opacity:0,x:${from.x || 0},y:${from.y || 0}},{opacity:1,x:0,y:0,duration:.9,ease:"power3.out",immediateRender:false},${n2(t0 + 0.3)});\n`
      if (C.animate === 'bob' || !C.animate) js += `tl.fromTo("#${p}-C${k}",{y:0},{y:-10,duration:.6,yoyo:true,repeat:${Math.max(1, Math.floor(d / 0.6) - 3)},ease:"sine.inOut",immediateRender:false},${n2(t0 + 1.3)});\n`
    })
    const lines = x.lines || []
    lines.forEach((Ln, k) => {
      const who = Ln.by === 'narrator' ? 'Narrator' : cast[Ln.by].name, at = Ln.at || 0
      const end = k + 1 < lines.length ? (lines[k + 1].at || 0) : d
      html += `  <p id="${p}-T${k}" class="line"><b>${esc(who)}</b>${esc(Ln.text)}</p>\n`
      js += `tl.fromTo("#${p}-T${k}",{opacity:0,y:20},{opacity:1,y:0,duration:${CAPTION.in},immediateRender:false},${n2(t0 + at)});\n`
      js += `tl.fromTo("#${p}-T${k}",{opacity:1},{opacity:0,duration:${CAPTION.out},immediateRender:false},${n2(t0 + captionOutAt(at, end))});\n`
      if (Ln.voice) {
        const len = Math.min(audioLen(resolve(base, Ln.voice)), d - at)
        audio += `<audio id="${p}-V${k}" src="${A(Ln.voice)}" data-start="${n2(t0 + at)}" data-duration="${n2(len)}" data-track-index="3" data-volume="1"></audio>\n`
      }
    })
    html += `  <h2 class="title">${esc(x.title)}</h2>\n</section>\n`
    js += `tl.fromTo("#${p} .title",{opacity:0,y:-20},{opacity:1,y:0,duration:.6,immediateRender:false},${n2(t0)});\n`
    if (x.music) {
      const len = Math.min(audioLen(resolve(base, x.music)), d)
      audio += `<audio id="${p}-M" src="${A(x.music)}" data-start="${n2(t0)}" data-duration="${n2(len)}" data-track-index="2" data-volume="0.5" data-fade-in="0.3" data-fade-out="0.3"></audio>\n`
    }
    // transition INTO this scene (same names as the page: turn | fade | slide); the old scene stays alive for T seconds (overlap)
    if (i > 0) {
      const prev = `#s${i - 1}`, cur = `#${p}`
      if (tr === 'turn') {
        js += `tl.fromTo("${cur}",{rotationY:-70,opacity:0,transformOrigin:"left center"},{rotationY:0,opacity:1,duration:${T},ease:"power2.out",immediateRender:false},${n2(t0)});\n`
        js += `tl.fromTo("${prev}",{rotationY:0,opacity:1,transformOrigin:"left center"},{rotationY:70,opacity:0,duration:${T},ease:"power2.in",immediateRender:false},${n2(t0)});\n`
      } else if (tr === 'slide') {
        js += `tl.fromTo("${cur}",{xPercent:12,opacity:0},{xPercent:0,opacity:1,duration:${T},immediateRender:false},${n2(t0)});\n`
        js += `tl.fromTo("${prev}",{xPercent:0,opacity:1},{xPercent:-12,opacity:0,duration:${T},immediateRender:false},${n2(t0)});\n`
      } else js += `tl.fromTo("${cur}",{opacity:0},{opacity:1,duration:${T},immediateRender:false},${n2(t0)});\n`
    }
    t0 += d
  })
  ensureHyperframes()
  copyFileSync(GSAP, resolve(out, 'gsap.min.js'))
  writeFileSync(resolve(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=${W}, height=${H}">
<script src="./gsap.min.js"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#2a1d12;font-family:Georgia,serif}
#root{perspective:1600px}
.scene{position:absolute;inset:0;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ly,.ch{position:absolute}
.title{position:absolute;top:24px;left:32px;color:#f2e3bc;font-size:40px;text-shadow:0 2px 6px #000}
.line{position:absolute;left:5%;right:5%;bottom:28px;background:rgba(42,29,18,.82);color:#f2e3bc;font-size:28px;padding:14px 22px;border-radius:12px;opacity:0}
.line b{display:block;color:#e9a23b;font-size:18px;margin-bottom:4px}
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${n2(total)}" data-width="${W}" data-height="${H}">
${html}${audio}</div>
<script>
const tl = gsap.timeline({ paused: true });
gsap.set(".ly,.ch",{xPercent:-50,yPercent:-50});
${js}window.__timelines["main"] = tl;
tl.seek(0);
</script></body></html>
`)
  return { scenes: s.scenes.length, seconds: total, dir: out }
}

export function renderVideo(dir, mp4) {
  execFileSync(HF, ['render', dir, '-o', mp4, '--quiet'], { env: SAFE_ENV, stdio: ['ignore', 'inherit', 'inherit'] })
  return mp4
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), oi = args.indexOf('--out')
  if (!args[0] || oi < 0) { console.error('usage: tale-video.mjs <file.tale.dna.yaml> --out <dir> [--render] [--install]'); process.exit(2) }
  const { doc, base } = loadTale(args[0]), out = resolve(args[oi + 1])
  ensureHyperframes(args.includes('--install'))
  const r = buildVideo(doc, base, out)
  console.log(`ok: ${r.scenes} scenes, ${r.seconds}s -> ${out}/index.html`)
  if (args.includes('--render')) console.log('mp4:', renderVideo(out, resolve(out, 'saida.mp4')))
}
