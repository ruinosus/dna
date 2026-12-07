#!/usr/bin/env node
// test-video.mjs <saida.mp4> [--tale <file.tale.dna.yaml>] [--ignore a-b ...] [--from s --to s] [--max 2.0]
// Video regression: frames at 6 fps (160x90, gray), mean brightness difference (0-255) between neighbouring frames.
// Ignores the windows the Tale declares (scene transitions, title, caption in and out) and those of --ignore. Fails (exit 1) if the maximum > --max.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { loadTale, CAPTION, captionOutAt } from './dna-tale.mjs'

const a = process.argv.slice(2), opt = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d)
const mp4 = a.find((x) => x.endsWith('.mp4'))
if (!mp4) { console.error('usage: test-video.mjs <saida.mp4> [--tale f] [--ignore a-b ...] [--from s --to s] [--max 2.0]'); process.exit(2) }
const FPS = 6, W = 160, H = 90, N = W * H, MAX = +opt('--max', 2.0), T = 0.9
const win = []
a.forEach((x, i) => { if (a[i - 1] === '--ignore') { const [p, q] = x.split('-').map(Number); win.push([p, q]) } })
const sf = opt('--tale')
if (sf) {
  const { doc } = loadTale(resolve(sf)); let t0 = 0
  doc.spec.scenes.forEach((s, i) => {
    if (i > 0) win.push([t0 - 0.1, t0 + T + 0.1]) // scene comes in + the previous one goes out (overlap)
    win.push([t0 - 0.1, t0 + 0.8]) // title
    const L = s.lines || []
    L.forEach((l, k) => {
      const at = l.at || 0, end = k + 1 < L.length ? (L[k + 1].at || 0) : s.duration
      const out = t0 + captionOutAt(at, end)
      win.push([t0 + at - 0.1, t0 + at + CAPTION.in + 0.1]) // caption in
      win.push([out - 0.1, out + CAPTION.out + 0.1]) // caption out
    })
    t0 += s.duration
  })
}
const de = +opt('--from', 0), ate = opt('--to')
const args = ['-v', 'error', '-ss', String(de), ...(ate ? ['-t', String(ate - de)] : []), '-i', resolve(mp4), '-vf', `fps=${FPS},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-']
const r = spawnSync('ffmpeg', args, { maxBuffer: 1 << 30 })
if (r.status !== 0) { console.error(String(r.stderr)); process.exit(2) }
const buf = r.stdout, n = Math.floor(buf.length / N)
let max = 0, at = 0, mean = 0, cnt = 0, skipped = 0
for (let f = 1; f < n; f++) {
  let s = 0
  for (let i = 0, o = f * N, p = (f - 1) * N; i < N; i++) s += Math.abs(buf[o + i] - buf[p + i])
  const d = s / N, t = de + f / FPS
  if (win.some(([p, q]) => t >= p && t <= q)) { skipped++; continue }
  mean += d; cnt++
  if (d > max) { max = d; at = t }
}
console.log(`${mp4}: ${n} frames, ${cnt} pairs measured, ${skipped} skipped; max ${max.toFixed(2)} at ${at.toFixed(2)}s, mean ${(mean / Math.max(cnt, 1)).toFixed(2)}, limit ${MAX}`)
if (max > MAX) { console.log('FAILED'); process.exit(1) }
console.log('OK')
