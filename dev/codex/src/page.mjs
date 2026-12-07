// The book as one offline page: light and dark, readable on a phone, a coloured seal on every statement, gaps in the
// open. A statement without a valid seal is not drawn: renderPage throws.
import { sealed, statements, gapsOf, SEALS } from './model.mjs'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const ICON = { exists: '✓', unseen: '◐', planned: '◇', unsourced: '?' }

const CSS = `:root{color-scheme:light dark;--bg:#fbfaf7;--fg:#1d2330;--mut:#5d6677;--card:#fff;--line:#d9dde5;--acc:#1f5fbf;--exists:#17803d;--unseen:#a15c00;--planned:#1f5fbf;--unsourced:#b4234a;--exists-bg:#dff3e5;--unseen-bg:#fdecc8;--planned-bg:#dce9fb;--unsourced-bg:#fbdde5}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#12161e;--fg:#e8ebf2;--mut:#9aa4b6;--card:#1a202b;--line:#2f3848;--acc:#7db0ff;--exists:#6fd391;--unseen:#f0b95a;--planned:#8db8ff;--unsourced:#ff8fa8;--exists-bg:#16311f;--unseen-bg:#3a2a0b;--planned-bg:#14284a;--unsourced-bg:#41141f}}
:root[data-theme=dark]{--bg:#12161e;--fg:#e8ebf2;--mut:#9aa4b6;--card:#1a202b;--line:#2f3848;--acc:#7db0ff;--exists:#6fd391;--unseen:#f0b95a;--planned:#8db8ff;--unsourced:#ff8fa8;--exists-bg:#16311f;--unseen-bg:#3a2a0b;--planned-bg:#14284a;--unsourced-bg:#41141f}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:64px}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
a{color:var(--acc)}
.top{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;padding:8px 14px;background:var(--bg);border-bottom:1px solid var(--line)}
.top nav{display:flex;gap:6px;overflow-x:auto;flex:1;scrollbar-width:thin}
.top nav a{white-space:nowrap;text-decoration:none;font-size:13px;padding:3px 9px;border:1px solid var(--line);border-radius:99px;color:var(--fg)}
.top nav a b{color:var(--mut);margin-right:4px}
.top button{font:inherit;font-size:13px;background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:4px 10px;cursor:pointer}
main{max-width:980px;margin:0 auto;padding:0 16px 64px}
.cover{padding:44px 0 24px;border-bottom:1px solid var(--line)}
.cover h1{font-size:clamp(2rem,6vw,3.4rem);line-height:1.1;margin:0 0 10px}
.meta{color:var(--mut);display:flex;gap:16px;flex-wrap:wrap;font-size:14px;margin-top:12px}
.bar{display:flex;height:12px;border-radius:99px;overflow:hidden;margin:18px 0 8px;border:1px solid var(--line)}
.bar i{display:block}.bar .exists{background:var(--exists)}.bar .unseen{background:var(--unseen)}.bar .planned{background:var(--planned)}.bar .unsourced{background:var(--unsourced)}
.legend{display:flex;gap:8px;flex-wrap:wrap}
section{padding:28px 0 8px;border-bottom:1px solid var(--line)}
h2{font-size:1.5rem;margin:0 0 14px;display:flex;gap:10px;align-items:baseline}h2 .num{color:var(--mut);font-weight:400;font-size:1rem}
h3{font-size:1.05rem;margin:18px 0 8px}
.seal{display:inline-flex;gap:5px;align-items:center;font-size:12px;font-weight:600;padding:1px 9px;border-radius:99px;white-space:nowrap;vertical-align:middle;border:1px solid currentColor}
.seal-exists{color:var(--exists);background:var(--exists-bg)}.seal-unseen{color:var(--unseen);background:var(--unseen-bg)}.seal-planned{color:var(--planned);background:var(--planned-bg)}.seal-unsourced{color:var(--unsourced);background:var(--unsourced-bg);border-style:dashed}
.claim{margin:8px 0}.claim .text{margin-right:8px}.src{color:var(--mut);font-size:12px;margin-left:6px}.proof{display:block;color:var(--mut);font-size:13px}
.num-tag{font-weight:700;color:var(--mut);margin-right:6px}
.pillar{padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);display:block}
.gap{margin:10px 0;padding:10px 14px;border:2px dashed var(--unsourced);border-radius:10px;color:var(--unsourced);background:var(--unsourced-bg)}
.gap b{margin-right:6px}
.tablewrap{overflow-x:auto;margin:10px 0}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mut);font-weight:600}
.sheets{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;margin:10px 0}
.sheet{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:6px}
.sheet h3{margin:0;font-size:1.05rem}.sheet .tag{color:var(--mut);font-size:12px}
.sheet dl{margin:0;font-size:14px}.sheet dt{color:var(--mut);font-size:12px;margin-top:6px}.sheet dd{margin:0;overflow-wrap:anywhere}
.sheet .gap{margin:6px 0 0;padding:6px 10px;font-size:13px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}
figure{margin:0}figure img{width:100%;height:auto;display:block;border-radius:8px;border:1px solid var(--line);background:var(--card)}
figcaption{font-size:12px;color:var(--mut);margin-top:4px}
.tagpic{display:inline-block;font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.04em;padding:1px 7px;border-radius:6px;margin-right:6px}
.tagpic-capture{background:var(--exists-bg);color:var(--exists)}.tagpic-concept{background:var(--planned-bg);color:var(--planned)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin:10px 0}
.swatches{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.sw{width:76px;font-size:11px;text-align:center}.sw i{display:block;height:44px;border-radius:8px;border:1px solid var(--line);margin-bottom:3px}
.tale{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin:12px 0}
.tale iframe{width:100%;height:min(70vh,520px);border:1px solid var(--line);border-radius:10px;margin-top:10px;background:#000}
details{margin:10px 0}summary{cursor:pointer;font-weight:600;margin:6px 0}
footer{color:var(--mut);font-size:13px;padding:24px 0}
@media(max-width:600px){.pair{grid-template-columns:1fr}main{padding:0 12px 48px}h2{font-size:1.3rem}}
@media print{.top{display:none}}`

const seal = (it, L) => `<span class="seal seal-${it.seal}" title="${esc(L[`${it.seal}Help`])}"><span aria-hidden="true">${ICON[it.seal]}</span>${esc(L[it.seal])}</span>`
const proof = (it) => (it.proof ? `<span class="proof">✓ ${esc(it.proof)}</span>` : '')
const src = (it) => (it.source ? `<span class="src">${esc(it.source)}</span>` : '')

function image(it, L) {
  const tag = it.label === 'capture' ? `${L.capture}${it.date ? ` · ${it.date}` : ''}${it.version ? ` · ${it.version}` : ''}` : L.concept
  return `<figure><img src="${it.src}" alt="${esc(it.caption)}" loading="lazy"><figcaption><span class="tagpic tagpic-${it.label}">${esc(tag)}</span>${esc(it.caption)}</figcaption></figure>`
}
const gapHtml = (it, L) => `<div class="gap"><b>${esc(L.gap)}:</b>${esc(it.what)}</div>`

function item(it, L, ctx) {
  const need = (x, what) => sealed(x.seal, x.proof, what)
  switch (it.t) {
    case 'claim':
      need(it, 'a statement')
      return `<p class="claim${it.pillar ? ' pillar' : ''}" data-seal="${it.seal}">${it.num ? `<span class="num-tag">${esc(it.num)}</span>` : ''}${it.step ? `<span class="num-tag">${it.step}.</span>` : ''}<span class="text">${esc(it.text)}</span>${seal(it, L)}${src(it)}${proof(it)}</p>`
    case 'gap': return gapHtml(it, L)
    case 'image': return image(it, L)
    case 'grid': return `<div class="grid">${it.items.map((x) => (x.t === 'gap' ? gapHtml(x, L) : image(x, L))).join('')}</div>`
    case 'table':
      return `<div class="tablewrap"><table><thead><tr>${it.head.map((h) => `<th>${esc(h)}</th>`).join('')}<th>${esc(L.seal)}</th></tr></thead><tbody>${it.rows.map((r) => { need(r, 'a row'); return `<tr class="claim" data-seal="${r.seal}">${r.cells.map((c) => `<td>${esc(c)}</td>`).join('')}<td>${seal(r, L)}${proof(r)}</td></tr>` }).join('')}</tbody></table></div>`
    case 'swatches':
      need(it, 'the palette')
      return `<div class="claim" data-seal="${it.seal}"><div class="swatches">${it.colors.map((c) => `<div class="sw"><i style="background:${esc(c)}"></i>${esc(c)}</div>`).join('')}</div>${seal(it, L)}</div>`
    case 'sheet': {
      need(it, `the sheet of ${it.id}`)
      const pics = [it.image, it.image2].filter(Boolean)
      return `<article class="sheet claim" data-seal="${it.seal}" id="m-${esc(it.id)}"><div>${seal(it, L)} <span class="tag">${esc(it.tag ?? '')}</span></div><h3>${esc(it.title)}</h3>${pics.length ? `<div class="${pics.length > 1 ? 'pair' : ''}">${pics.map((p) => (p.t === 'gap' ? gapHtml(p, L) : image(p, L))).join('')}</div>` : ''}<dl>${it.fields.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${it.proof ? proof(it) : ''}${it.missing.length ? `<div class="gap"><b>${esc(L.gap)}:</b>${esc(it.missing.join(', '))}</div>` : ''}</article>`
    }
    case 'tale': {
      need(it, `the tale ${it.name}`)
      return `<div class="tale claim" data-seal="${it.seal}"><h3>${esc(it.title)} ${seal(it, L)}</h3><p>${esc(it.pitch)}</p><p class="src">${esc(it.cast.join(' · '))} · ${it.scenes.length} ${esc(L.t.scenes)}</p>`
        + `<div class="tablewrap"><table><thead><tr><th>${esc(L.t.scene)}</th><th>${esc(L.t.line)}</th><th>${esc(L.t.seconds)}</th></tr></thead><tbody>${it.scenes.map((s) => `<tr><td>${esc(s.title)}</td><td>${esc(s.first)}</td><td>${esc(s.seconds)}</td></tr>`).join('')}</tbody></table></div>`
        + `${it.link ? `<p><a href="${esc(it.link)}">${esc(L.t.tale)}</a></p>` : ''}${it.embed ? `<iframe src="${esc(it.link)}" title="${esc(it.title)}" loading="lazy"></iframe>` : ''}</div>`
    }
    case 'group': {
      const body = it.items.map((x) => item(x, L, ctx)).join('')
      return it.fold ? `<details><summary>${esc(it.title)} (${it.items.length})</summary>${body}</details>` : `<h3>${esc(it.title)}</h3>${body}`
    }
    default: throw new Error(`the book holds an item of no kind: ${it.t}`)
  }
}

export function renderPage(book) {
  const L = book.L
  const all = statements(book)
  for (const s of all) sealed(s.seal, s.proof) // a statement that left the model without a seal stops the page here
  const count = Object.fromEntries(SEALS.map((k) => [k, all.filter((s) => s.seal === k).length]))
  const gaps = gapsOf(book).length
  const sections = book.sections.filter((s) => s.id !== 'cover')
  const body = sections.map((s) => {
    const html = []
    let run = []
    const flush = () => { if (run.length) { html.push(`<div class="sheets">${run.join('')}</div>`); run = [] } }
    for (const it of s.items) { if (it.t === 'sheet') run.push(item(it, L)); else { flush(); html.push(item(it, L)) } }
    flush()
    return `<section id="s-${s.id}" data-section="${s.id}"><h2><span class="num">${s.n}</span>${esc(s.title)}</h2>${html.join('')}</section>`
  }).join('')
  const legend = SEALS.map((k) => `<span class="seal seal-${k}" title="${esc(L[`${k}Help`])}"><span aria-hidden="true">${ICON[k]}</span>${esc(L[k])}: ${count[k]}</span>`).join('')
  const bar = SEALS.map((k) => `<i class="${k}" style="flex:${count[k]}" title="${esc(L[k])}: ${count[k]}"></i>`).join('')
  const nav = book.sections.map((s) => `<a href="#s-${s.id}"><b>${s.n}</b>${esc(s.title)}</a>`).join('')
  const cover = book.sections[0]
  const coverClaims = cover.items.map((i) => item(i, L)).join('')
  const defs = SEALS.map((k) => `<span class="seal seal-${k}"><span aria-hidden="true">${ICON[k]}</span>${esc(L[k])}</span> ${esc(L[`${k}Help`])}`).join(' · ')
  return `<!doctype html>
<html lang="${book.language === 'pt-BR' ? 'pt-BR' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(book.title)}</title><style>${CSS}</style></head>
<body data-codex="${esc(book.name)}" data-hidden="${esc(book.hidden.join(','))}">
<div class="top"><nav>${nav}</nav><button type="button" id="theme" aria-label="${esc(L.theme)}">◐</button></div>
<main>
<header class="cover" id="s-cover" data-section="cover"><h1>${esc(book.title)}</h1>${coverClaims}
<div class="meta">${book.version ? `<span>${esc(L.version)}: ${esc(book.version)}</span>` : ''}<span>${esc(L.date)}: ${esc(book.date)}</span><span>${gaps} ${esc(L.gaps)}</span></div>
<div class="bar" role="img" aria-label="${esc(L.bySeal)}">${bar}</div><div class="legend">${legend}</div></header>
${body}
<footer><p><b>${esc(L.legend)}:</b> ${defs}</p>${book.hidden.length ? `<p>${esc(L.hidden)}: ${book.hidden.map((h) => esc(LABELS_SEC(book, h))).join(', ')}</p>` : ''}<p>${esc(L.generated)}</p></footer>
</main>
<script>(function(){var r=document.documentElement,b=document.getElementById('theme');b.onclick=function(){var d=r.getAttribute('data-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');r.setAttribute('data-theme',d==='dark'?'light':'dark')}})()</script>
</body></html>
`
}
const LABELS_SEC = (book, id) => book.L.sec[id] ?? id

/** Checks a page already made: every statement has a valid seal, every picture a label and an alt, every section is there
 *  (or declared hidden) and holds a statement or a gap. Returns the list of what is wrong (empty: the page holds). */
export function audit(html) {
  const bad = []
  const hidden = new Set((html.match(/data-hidden="([^"]*)"/)?.[1] || '').split(',').filter(Boolean))
  const tags = [...html.matchAll(/<[a-z0-9]+\b[^>]*\bclass="([^"]*)"[^>]*>/g)]
  tags.filter((m) => /(^|\s)claim(\s|$)/.test(m[1])).forEach((m) => {
    const seal = m[0].match(/data-seal="([^"]*)"/)?.[1]
    if (!SEALS.includes(seal)) bad.push(`a statement without a valid seal: ${m[0].slice(0, 100)}`)
  })
  ;[...html.matchAll(/<img\b[^>]*>/g)].forEach((m) => { if (!/\balt="[^"]+"/.test(m[0])) bad.push('a picture without alt') })
  ;[...html.matchAll(/<figure>[\s\S]*?<\/figure>/g)].forEach((m) => { if (!/tagpic-(capture|concept)/.test(m[0])) bad.push('a picture without its label (capture or concept)') })
  const ids = ['cover', 'vision', 'world', 'beats', 'mechanics', 'economy', 'content', 'tales', 'art', 'screens', 'sound', 'money', 'phases', 'open']
  for (const id of ids) {
    if (hidden.has(id)) { if (new RegExp(`data-section="${id}"`).test(html)) bad.push(`section ${id} is hidden but it is on the page`); continue }
    const m = html.match(new RegExp(`<(section|header)[^>]*data-section="${id}"[\\s\\S]*?(?=<section id="s-|<footer>)`))
    if (!m) { bad.push(`section ${id} is not on the page`); continue }
    if (id !== 'cover' && !/class="[^"]*\bclaim\b|class="gap"/.test(m[0])) bad.push(`section ${id} has neither a statement nor a gap`)
  }
  return bad
}
