// Spec 2026-10-30 (stage-door): sheets of rows (workbook.ts) as an .xlsx, with no library — the zip (stored, with its
// CRC-32) and the SpreadsheetML Excel, Numbers and LibreOffice read: a style per look (bold, a fill, centred, wrapped),
// column widths, the header frozen with a filter. Strings go inline, so there is no shared-strings table to keep.
import type { Cell, Sheet, Value } from './workbook'

const enc = new TextEncoder()
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')

/** A column's letters (0 → A, 26 → AA). */
export const columnName = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : columnName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)))
/** A sheet's name as Excel takes it: 31 characters at most, none of : \ / ? * [ ]. */
const sheetName = (s: string) => s.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Sheet'

type Look = Omit<Cell, 'v'>
function styles(sheets: Sheet[]) {
  const looks: Look[] = [{}]
  const keyOf = (l: Look) => JSON.stringify([l.bold ?? false, l.fill ?? '', l.color ?? '', l.center ?? false, l.wrap ?? false])
  const index = new Map([[keyOf({}), 0]])
  for (const s of sheets) for (const row of s.rows) for (const v of row) {
    if (typeof v !== 'object') continue
    const { v: _v, ...look } = v // eslint-disable-line @typescript-eslint/no-unused-vars -- only the look
    const k = keyOf(look)
    if (!index.has(k)) {
      index.set(k, looks.length)
      looks.push(look)
    }
  }
  const fonts = new Map<string, number>([['|', 0]])
  const fills = new Map<string, number>([['', 0]])
  const fontOf = (l: Look) => {
    const k = `${l.bold ? 'b' : ''}|${l.color ?? ''}`
    if (!fonts.has(k)) fonts.set(k, fonts.size)
    return fonts.get(k)!
  }
  // fill 0 and 1 are Excel's own (none, gray125)
  const fillOf = (l: Look) => {
    if (!l.fill) return 0
    if (!fills.has(l.fill)) fills.set(l.fill, fills.size + 1)
    return fills.get(l.fill)!
  }
  const xfs = looks.map((l) => {
    const align = l.center || l.wrap ? `<alignment${l.center ? ' horizontal="center"' : ''}${l.wrap ? ' wrapText="1"' : ''} vertical="top"/>` : '<alignment vertical="top"/>'
    return `<xf numFmtId="0" fontId="${fontOf(l)}" fillId="${fillOf(l)}" borderId="${l.fill || l.bold ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`
  })
  const fontXml = [...fonts.keys()].map((k) => {
    const [b, color] = k.split('|')
    return `<font>${b ? '<b/>' : ''}<sz val="11"/>${color ? `<color rgb="FF${color}"/>` : ''}<name val="Calibri"/><family val="2"/></font>`
  })
  const fillXml = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', ...[...fills.keys()].filter(Boolean).map((rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`)]
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${fontXml.length}">${fontXml.join('')}</fonts>
<fills count="${fillXml.length}">${fillXml.join('')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right><top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`
  return { xml, styleOf: (v: Value) => (typeof v === 'object' ? index.get(keyOf((({ v: _v, ...l }) => l)(v))) ?? 0 : 0) } // eslint-disable-line @typescript-eslint/no-unused-vars -- only the look
}

function sheetXml(s: Sheet, styleOf: (v: Value) => number): string {
  const width = Math.max(s.columns.length, ...s.rows.map((r) => r.length), 1)
  const rows = s.rows.map((row, r) => {
    const cells = row.map((v, c) => {
      const ref = `${columnName(c)}${r + 1}`
      const value = typeof v === 'object' ? v.v : v
      const st = styleOf(v)
      const sAttr = st ? ` s="${st}"` : ''
      if (value === '' || value === undefined || value === null) return st ? `<c r="${ref}"${sAttr}/>` : ''
      if (typeof value === 'number') return `<c r="${ref}"${sAttr}><v>${value}</v></c>`
      return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${esc(String(value))}</t></is></c>`
    }).join('')
    return `<row r="${r + 1}">${cells}</row>`
  })
  const last = `${columnName(width - 1)}${Math.max(1, s.rows.length)}`
  const frozen = s.header ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' : ''
  const cols = s.columns.length ? `<cols>${s.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols>` : ''
  const filter = s.header && s.rows.length > 1 ? `<autoFilter ref="A1:${columnName(Math.max(0, s.columns.length - 1))}${s.rows.length}"/>` : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0">${frozen}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rows.join('')}</sheetData>${filter}
</worksheet>`
}

/** The .xlsx of these sheets. */
export function xlsx(sheets: Sheet[]): Uint8Array {
  const { xml: stylesXml, styleOf } = styles(sheets)
  const names = sheets.map((s) => sheetName(s.name))
  // the filters' ranges, as Excel keeps them
  const filters = sheets.map((s, i) => (s.header && s.rows.length > 1 ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(names[i]).replace(/'/g, "''")}'!$A$1:$${columnName(Math.max(0, s.columns.length - 1))}$${s.rows.length}</definedName>` : '')).join('')
  const files: [string, string][] = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filters ? `<definedNames>${filters}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', stylesXml],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, styleOf)] as [string, string]),
  ]
  return zip(files.map(([n, t]) => [n, enc.encode(t)]))
}

// ---- the zip: stored (no compression), which every reader takes ----
const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
export function zip(files: [string, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const [name, data] of files) {
    const n = enc.encode(name)
    const crc = crc32(data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // names in UTF-8
    local.setUint16(8, 0, true) // stored
    local.setUint32(14, crc, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, data.length, true)
    local.setUint16(26, n.length, true)
    parts.push(new Uint8Array(local.buffer), n, data)
    const dir = new DataView(new ArrayBuffer(46))
    dir.setUint32(0, 0x02014b50, true)
    dir.setUint16(4, 20, true)
    dir.setUint16(6, 20, true)
    dir.setUint16(8, 0x0800, true)
    dir.setUint32(16, crc, true)
    dir.setUint32(20, data.length, true)
    dir.setUint32(24, data.length, true)
    dir.setUint16(28, n.length, true)
    dir.setUint32(42, offset, true)
    central.push(new Uint8Array(dir.buffer), n)
    offset += 30 + n.length + data.length
  }
  const size = central.reduce((s, p) => s + p.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0))
  let at = 0
  for (const p of all) {
    out.set(p, at)
    at += p.length
  }
  return out
}
