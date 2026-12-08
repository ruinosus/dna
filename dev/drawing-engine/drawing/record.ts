// Spec 2026-10-30 (chalk-talk, onda 4): taking a drawing elsewhere without the app around it — the SVG on its own (with
// its fonts inside), painted on a canvas, drawn out of sight, and recorded while it draws itself: a WebM, or frames for a
// GIF. The app's export.ts and the chalk-talk player both use it; each brings its own fonts (and the app its voice).
import type { Scene } from './recipe'
import { ANIMATION_CSS, Renderer, type Theme } from './renderer'

const NS = 'http://www.w3.org/2000/svg'

const sizeOf = (svg: SVGSVGElement) => {
  const vb = svg.viewBox.baseVal
  return vb && vb.width ? { w: vb.width, h: vb.height } : { w: svg.clientWidth || 900, h: svg.clientHeight || 560 }
}

/** The drawing as a standalone SVG: its size, `paper` behind it, the `faces` (@font-face rules) inside, no pointer outline. */
export function standaloneSvg(svg: SVGSVGElement, faces: string, paper: string): string {
  const { w, h } = sizeOf(svg)
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.querySelectorAll('.dw-pointer').forEach((e) => e.remove())
  // Animação: an image of the drawing does not keep time, so each moving element is stopped where it is now — a
  // frame of a GIF or a video catches the motion at its moment.
  const now = performance.now()
  copy.querySelectorAll<SVGElement>('[data-anim]').forEach((e) => {
    if (e.style.animationPlayState === 'paused') return
    e.style.animationDelay = `${-Math.round(now - Number(e.dataset.animStart ?? now))}ms`
    e.style.animationPlayState = 'paused'
  })
  copy.setAttribute('xmlns', NS)
  copy.setAttribute('width', String(w))
  copy.setAttribute('height', String(h))
  const style = document.createElementNS(NS, 'style')
  style.textContent = faces
  const back = document.createElementNS(NS, 'rect')
  back.setAttribute('width', '100%')
  back.setAttribute('height', '100%')
  back.setAttribute('fill', paper)
  copy.prepend(back)
  copy.prepend(style)
  return new XMLSerializer().serializeToString(copy)
}

/** Spec 2026-10-30 (SVG animado): the recipe drawn by `css: true` as one SVG that draws itself with no script — it plays
 * inside an <img> (a README on GitHub, say). Only the faces the drawing uses go in; without the pencil. */
export async function animatedSvg(scene: Scene, values: Record<string, number>, faces: string, theme?: Theme): Promise<string> {
  const { svg, done } = offstage(scene.width)
  try {
    await new Renderer(svg).render(scene, values, { animate: false, css: true, theme })
    const copy = svg.cloneNode(true) as SVGSVGElement
    copy.querySelector('.dw-pencil')?.remove()
    copy.removeAttribute('style')
    copy.setAttribute('xmlns', NS)
    copy.setAttribute('width', String(scene.width))
    copy.setAttribute('height', String(scene.height))
    const drawn = new XMLSerializer().serializeToString(copy)
    const used = faces.split(/(?=@font-face)/).filter((rule) => {
      const family = rule.match(/font-family:\s*['"]?([^'";]+)/)?.[1]
      const weight = rule.match(/font-weight:\s*(\d+)/)?.[1]
      return family && drawn.includes(family) && (!weight || new RegExp(`font-weight="${weight}"`).test(drawn))
    })
    const style = document.createElementNS(NS, 'style')
    style.textContent = used.join('') + ANIMATION_CSS
    copy.prepend(style)
    return new XMLSerializer().serializeToString(copy)
  } finally {
    done()
  }
}

/** The drawing painted on a canvas, `scale` times its size (a new canvas, or `into`). */
export async function paintSvg(svg: SVGSVGElement, faces: string, paper: string, scale = 2, into?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const { w, h } = sizeOf(svg)
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(standaloneSvg(svg, faces, paper))}`
  await img.decode()
  const canvas = into ?? document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** Draws the recipe out of sight (as the reviewer does) and gives the SVG; it is removed with `done`. */
export function offstage(width: number) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;pointer-events:none`
  const svg = document.createElementNS(NS, 'svg')
  host.append(svg)
  document.body.append(host)
  return { svg, done: () => host.remove() }
}

export interface Recording {
  faces: string
  paper: string
  theme?: Theme
  /** Awaited before each beat with its narration (the voice speaks, then the stroke is drawn). */
  say?: (text: string | undefined) => Promise<void>
  onProgress?: (fraction: number) => void
  /** back-of-napkin 0.2.0: only a stretch — the steps before `from` already drawn, the drawing stopping at `until`. */
  from?: number
  until?: number
}

/** The drawing drawing itself out of sight, `frame` called `fps` times a second with the canvas (and once at the end). */
export async function playFrames(
  scene: Scene,
  values: Record<string, number>,
  rec: Recording & { fps: number; scale: number },
  frame: (canvas: HTMLCanvasElement) => void | Promise<void>,
) {
  const { svg, done } = offstage(scene.width)
  const canvas = document.createElement('canvas')
  const r = new Renderer(svg)
  let painting = false
  const tick = async () => {
    if (painting) return
    painting = true
    try {
      await paintSvg(svg, rec.faces, rec.paper, rec.scale, canvas)
      await frame(canvas)
    } finally {
      painting = false
    }
  }
  const timer = setInterval(() => void tick(), 1000 / rec.fps)
  try {
    const from = rec.from ?? 0
    const until = rec.until ?? scene.steps.length - 1
    await r.render(scene, values, {
      animate: true,
      theme: rec.theme,
      beforeBeat: rec.say,
      from: rec.from,
      until: rec.until,
      onStep: (i) => rec.onProgress?.((i - from + 1) / (until - from + 1)),
    })
    // The last stroke stays on screen for a moment.
    await new Promise((resolve) => setTimeout(resolve, 1500))
  } finally {
    clearInterval(timer)
    while (painting) await new Promise((resolve) => setTimeout(resolve, 20))
    await paintSvg(svg, rec.faces, rec.paper, rec.scale, canvas)
    await frame(canvas)
    r.stop()
    done()
  }
}

/** Which recording the browser makes: an MP4 (H.264, what PowerPoint plays) when `prefer` is mp4 and it can, else WebM. */
export function videoType(prefer: 'mp4' | 'webm', supported: (type: string) => boolean = (t) => MediaRecorder.isTypeSupported(t)): string | undefined {
  const mp4 = ['video/mp4;codecs=avc1', 'video/mp4']
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
  return (prefer === 'mp4' ? [...mp4, ...webm] : webm).find(supported)
}

/** The drawing drawing itself, as a video (`prefer` mp4 or webm, the other when the browser cannot); `audio` may add
 * tracks (the app's voice) and returns how to take them off. */
export async function recordVideo(
  scene: Scene,
  values: Record<string, number>,
  rec: Recording & { prefer: 'mp4' | 'webm'; audio?: (stream: MediaStream) => () => void },
): Promise<Blob> {
  // The canvas takes the recipe's size: an empty SVG measured before the drawing would give the browser's 300 × 150.
  const canvas = document.createElement('canvas')
  canvas.width = scene.width
  canvas.height = scene.height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = rec.paper
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const stream = canvas.captureStream(24)
  const off = rec.audio?.(stream)
  const mime = videoType(rec.prefer)
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()))
  recorder.start(500)
  try {
    await playFrames(scene, values, { ...rec, fps: 12, scale: 1 }, (frame) => {
      // The recorded canvas keeps its size: resizing it would clear the stream.
      ctx.drawImage(frame, 0, 0, canvas.width, canvas.height)
    })
  } finally {
    recorder.stop()
    await stopped
    off?.()
  }
  return new Blob(chunks, { type: recorder.mimeType || mime || 'video/webm' })
}

/** The drawing drawing itself, as a WebM; `audio` may add tracks (the app's voice) and returns how to take them off. */
export function recordWebm(scene: Scene, values: Record<string, number>, rec: Recording & { audio?: (stream: MediaStream) => () => void }): Promise<Blob> {
  return recordVideo(scene, values, { ...rec, prefer: 'webm' })
}
