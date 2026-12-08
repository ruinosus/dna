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

/** A PNG file -> { w, h, hasAlpha, alphaAt(x, y) } (alpha 255 when the file has none); null when it is not a PNG we read. */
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
  return { w, h, hasAlpha, alphaAt }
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
