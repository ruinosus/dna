// png.mjs: a tiny PNG writer and reader (zlib only), enough to draw the fake and local images and to check the
// alpha channel of a cut-out. No dependency. 8-bit, not interlaced (what the image services and sips write).
import { deflateSync, inflateSync } from 'node:zlib'

const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length); head.write(type, 4, 'latin1')
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])))
  return Buffer.concat([head, data, tail])
}

/** RGBA pixels (a Buffer of w*h*4) -> a PNG file. */
export function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

/** A PNG file -> { w, h, hasAlpha, alphaAt(x, y), rgba() } (alpha 255 when the file has none); null when it is not a PNG we read. */
export function readPng(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0, trns = null
  const idat = []
  for (let i = 8; i + 8 <= buf.length;) {
    const len = buf.readUInt32BE(i), name = buf.toString('latin1', i + 4, i + 8), data = buf.subarray(i + 8, i + 8 + len)
    if (name === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12] }
    else if (name === 'tRNS') trns = data
    else if (name === 'IDAT') idat.push(data)
    else if (name === 'IEND') break
    i += 12 + len
  }
  if (depth !== 8 || interlace || ![0, 2, 3, 4, 6].includes(type)) return null
  const bpp = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], stride = w * bpp
  const raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0, b = y ? px[dst - stride + x] : 0, c = x >= bpp && y ? px[dst - stride + x - bpp] : 0
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      px[dst + x] = (raw[src + x] + pred) & 255
    }
  }
  const hasAlpha = type === 4 || type === 6 || (type === 3 && !!trns)
  const alphaAt = (x, y) => type === 6 ? px[y * stride + x * 4 + 3] : type === 4 ? px[y * stride + x * 2 + 1] : type === 3 && trns ? (trns[px[y * stride + x]] ?? 255) : 255
  const rgba = () => { // every pixel as RGBA (palette files are not decoded: null)
    if (type === 3) return null
    const o = Buffer.alloc(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const s = i * bpp
      if (type === 6) px.copy(o, i * 4, s, s + 4)
      else if (type === 2) { o[i * 4] = px[s]; o[i * 4 + 1] = px[s + 1]; o[i * 4 + 2] = px[s + 2]; o[i * 4 + 3] = 255 }
      else { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = px[s]; o[i * 4 + 3] = type === 4 ? px[s + 1] : 255 }
    }
    return o
  }
  return { w, h, hasAlpha, alphaAt, rgba }
}

/** Is it a real cut-out? It needs an alpha channel, a transparent border and some transparent area (a drawn checkerboard
 * has no alpha at all). */
export function alphaReport(buf) {
  const p = readPng(buf)
  if (!p) return { ok: false, why: 'not a PNG this tool can read' }
  if (!p.hasAlpha) return { ok: false, why: 'no alpha channel (a drawn checkerboard or a solid background is not transparency)' }
  let border = 0, borderOpaque = 0, clear = 0, total = 0
  const step = Math.max(1, Math.floor(Math.min(p.w, p.h) / 64))
  for (let y = 0; y < p.h; y += step) for (let x = 0; x < p.w; x += step) {
    const a = p.alphaAt(x, y); total++; if (a < 16) clear++
    if (x < step || y < step || x >= p.w - step || y >= p.h - step) { border++; if (a > 200) borderOpaque++ }
  }
  const clearRatio = clear / total, opaqueBorder = borderOpaque / border
  if (clearRatio < 0.1) return { ok: false, why: `only ${(clearRatio * 100).toFixed(0)}% of the picture is transparent (a backdrop was painted)`, clearRatio, opaqueBorder }
  if (opaqueBorder > 0.1) return { ok: false, why: `${(opaqueBorder * 100).toFixed(0)}% of the border is opaque (a halo or a frame)`, clearRatio, opaqueBorder }
  return { ok: true, clearRatio, opaqueBorder }
}

const SOLID = 200 // an alpha from here up counts as the body of the figure (a generated cut-out is often 250-253, not 255)

/** How much stray ink the edge of a cut-out leaks, per pixel of its outline: every semitransparent pixel (alpha under
 * SOLID) adds its alpha share times how far its colour is from the closest colour among the solid pixels around it; the sum is divided by the
 * length of the outline. A clean edge is near 0; a dark or orange glow around the figure is high. */
export function haloScore(buf) {
  const p = readPng(buf), d = p?.rgba()
  if (!d) return 0
  const { w, h } = p, A = (x, y) => d[(y * w + x) * 4 + 3]
  let ink = 0, outline = 0
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const a = A(x, y)
    if (a >= SOLID) { if (A(x - 1, y) < SOLID || A(x + 1, y) < SOLID || A(x, y - 1) < SOLID || A(x, y + 1) < SOLID) outline++; continue }
    if (a === 0) continue
    const i = (y * w + x) * 4
    let best = Infinity // the colour distance to the closest-looking solid pixel around (3 px each way)
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const X = x + dx, Y = y + dy
      if (X < 0 || Y < 0 || X >= w || Y >= h || A(X, Y) < SOLID) continue
      const j = (Y * w + X) * 4
      best = Math.min(best, (Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2])) / 3)
    }
    ink += a / 255 * (best === Infinity ? 128 : best)
  }
  return outline ? ink / outline : 0
}

/** Removes the fringe of a cut-out (the dark or glowing halo of the semitransparent edge):
 *  1. the faint tail of the alpha (under `floor`) goes to clear, and the edge is taken in by `erode` pixels and softened;
 *  2. the colour of every pixel that is not clearly inside the figure is thrown away and painted again from the nearest
 *     inside colours, so a half-transparent pixel carries the colour of the figure and not of the glow.
 * The pixels inside the figure are not touched. Returns a new PNG; the input comes back as it is when it has no alpha or is
 * a format this reader does not decode. */
export function cleanEdge(buf, { floor = 40, erode = 1, reach = 8 } = {}) {
  const p = readPng(buf), src = p?.hasAlpha ? p.rgba() : null
  if (!src) return buf
  const { w, h } = p, out = Buffer.from(src), N = w * h
  const a0 = new Uint8Array(N)
  for (let i = 0; i < N; i++) a0[i] = src[i * 4 + 3] < floor ? 0 : src[i * 4 + 3]
  let a = a0
  for (let t = 0; t < erode; t++) { // erosion: the smallest alpha of the 3x3 window
    const b = new Uint8Array(N)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 255
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy
        m = Math.min(m, X < 0 || Y < 0 || X >= w || Y >= h ? 0 : a[Y * w + X])
      }
      b[y * w + x] = m
    }
    a = b
  }
  const trusted = new Uint8Array(N)
  for (let i = 0; i < N; i++) trusted[i] = a[i] >= SOLID ? 1 : 0
  const col = new Float32Array(N * 3), have = new Uint8Array(N)
  for (let i = 0; i < N; i++) if (trusted[i]) { col[i * 3] = src[i * 4]; col[i * 3 + 1] = src[i * 4 + 1]; col[i * 3 + 2] = src[i * 4 + 2]; have[i] = 1 }
  for (let ring = 0; ring < reach; ring++) { // spread the trusted colour outwards, one ring at a time
    const add = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (have[i] || a0[i] === 0) continue
      let r = 0, g = 0, b = 0, k = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue
        const j = Y * w + X
        if (have[j]) { r += col[j * 3]; g += col[j * 3 + 1]; b += col[j * 3 + 2]; k++ }
      }
      if (k) add.push(i, r / k, g / k, b / k)
    }
    if (!add.length) break
    for (let m = 0; m < add.length; m += 4) { const i = add[m]; col[i * 3] = add[m + 1]; col[i * 3 + 1] = add[m + 2]; col[i * 3 + 2] = add[m + 3]; have[i] = 1 }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // soften the edge band only (3x3 mean of the eroded alpha)
    const i = y * w + x
    let v = a0[i] // a body pixel keeps its alpha; only the rim is softened
    if (!trusted[i]) {
      let s = 0, k = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue
        s += a[Y * w + X]; k++
      }
      v = Math.min(a0[i], Math.round(s / k))
    }
    out[i * 4 + 3] = v
    if (!trusted[i] && have[i]) { out[i * 4] = Math.round(col[i * 3]); out[i * 4 + 1] = Math.round(col[i * 3 + 1]); out[i * 4 + 2] = Math.round(col[i * 3 + 2]) }
  }
  return encodePng(w, h, out)
}
