// The inventory across games: every Mecanica of the packs given, searched (find) or crossed into a matrix of areas
// (and Kinds) by game, each cell the coverage of what that game has there. Used by build.mjs --find / --matrix.
import { tags } from '@ruinosus/keepforge-kinds/inventario.mjs'

const COVERAGE = ['nenhuma', 'parcial', 'completa']
const MARK = { completa: '●', parcial: '◐', nenhuma: '○' }

/** The Mecanica files as rows (and each game's Jogo). */
export function rows(files) {
  const games = Object.fromEntries(files.filter((f) => f.kind === 'Jogo').map((f) => [f.doc.metadata.name, f.doc.spec]))
  const out = files.filter((f) => f.kind === 'Mecanica').map((f) => ({ ...f.doc.spec, kind: f.doc.spec.kind ?? '', id: f.doc.metadata.name, file: f.file, tags: tags(f.doc.spec) }))
  return { games, rows: out }
}

/** A text, an area, a Kind, a coverage or a game: the rows that have it. */
export function find(list, query) {
  const q = query.toLowerCase()
  const exact = list.filter((r) => [r.area, r.kind.toLowerCase(), r.cobertura, r.jogo, ...r.tags.map((t) => t.toLowerCase())].includes(q))
  if (exact.length) return exact
  // a word that starts with the text: «vento» finds «vento», not «evento»
  const word = new RegExp(`(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu')
  return list.filter((r) => [r.id, r.title, r.resumo, r.kind, r.area, r.jogo, r.exporta, r.dono, r.naoCobrir?.motivo, ...(r.campos || []), ...(r.lacunas || []), ...r.onde, ...r.tags, ...(r.extensoes || []).flatMap((x) => [x.kind, ...x.campos])].some((x) => word.test(String(x ?? ''))))
}

// a cell: every row of it complete → completa; every one none → nenhuma; else parcial
const cell = (rs) => (!rs.length ? null : rs.every((r) => r.cobertura === 'completa') ? 'completa' : rs.every((r) => r.cobertura === 'nenhuma') ? 'nenhuma' : 'parcial')

/** { games: [names], byArea: [[area, {game: {cov, n}}]], byKind: [...] } */
export function matrix(all, gameNames) {
  const games = [...new Set([...gameNames, ...all.map((r) => r.jogo)])].sort()
  const list = all.filter((r) => !r.naoCobrir && !r.somenteDocumentar) // never to be covered, or code: counted apart, not as a gap
  const count = (g, f) => all.filter((r) => r.jogo === g && f(r)).length
  const apart = Object.fromEntries(games.map((g) => [g, { naoCobrir: count(g, (r) => r.naoCobrir), somenteDocumentar: count(g, (r) => r.somenteDocumentar), hardcoded: count(g, (r) => r.hardcoded), somenteLeitura: count(g, (r) => r.somenteLeitura), proposta: count(g, (r) => r.status === 'proposta'), extensoes: count(g, (r) => r.extensoes?.length) }]))
  const cross = (key) => [...new Set(list.map((r) => (key === 'kind' ? `${r.kind}${r.proposto ? '*' : ''}` : r[key])))].sort().map((k) => [k, Object.fromEntries(games.map((g) => {
    const rs = list.filter((r) => r.jogo === g && (key === 'kind' ? `${r.kind}${r.proposto ? '*' : ''}` : r[key]) === k)
    return [g, { cov: cell(rs), n: rs.length }]
  }))])
  return { games, byArea: cross('area'), byKind: cross('kind'), apart }
}

export function matrixText(m) {
  const w = Math.max(14, ...m.byArea.map(([a]) => a.length), ...m.byKind.map(([k]) => k.length)) + 2
  const head = (title) => `${title.padEnd(w)}${m.games.map((g) => g.slice(0, 14).padEnd(16)).join('')}`
  const line = ([k, cells]) => `${k.padEnd(w)}${m.games.map((g) => (cells[g].cov ? `${MARK[cells[g].cov]} ${cells[g].cov} ${cells[g].n}` : '·').padEnd(16)).join('')}`
  const flags = ['hardcoded', 'somenteLeitura', 'proposta', 'extensoes', 'naoCobrir', 'somenteDocumentar'].map((k) => `${k.padEnd(w)}${m.games.map((g) => String(m.apart[g][k] || '·').padEnd(16)).join('')}`)
  return [head('area'), ...m.byArea.map(line), '', head('kind'), ...m.byKind.map(line), '', head('marks'), ...flags, '', `● completa  ◐ parcial  ○ nenhuma  · nothing   (* a proposed Kind; naoCobrir is counted apart, not in the cells)`].join('\n')
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** The matrix as one offline page, with a filter (text, coverage, game) that redraws it and lists the mechanics. */
export function matrixPage(list, gameNames, { version }) {
  const data = JSON.stringify({ rows: list.map(({ id, title, jogo, area, kind, proposto, cobertura, resumo, onde, lacunas, file, tags: t, extensoes, naoCobrir, somenteDocumentar }) => ({ id, title, jogo, area, kind, proposto, cobertura, resumo, onde, lacunas, file, tags: t, extensoes, naoCobrir: naoCobrir?.motivo, somenteDocumentar })), games: gameNames }).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Coverage matrix</title><meta name="generator" content="dna-notation ${esc(version)}">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0b1a2c);--ink:light-dark(#0b1a2c,#e8f1fb);--mut:light-dark(#4a5d72,#9db3c9);--line:light-dark(#dbe3ec,#1d3350);--card:light-dark(#f4f8fc,#0e2238);--ok:#0f9a62;--mid:#d99a00;--no:#d93a6a}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
header{background:#0a2540;color:#e8f1fb;padding:18px max(16px,4vw)}header h1{margin:0;font-size:24px}header p{margin:4px 0 0;color:#c9dcef}
main{padding:16px max(16px,4vw);max-width:1300px;margin:0 auto}
.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}.bar input,.bar select{font:15px system-ui,sans-serif;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);min-height:40px}.bar input{flex:1;min-width:200px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;margin-bottom:22px}th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}thead th{font-size:13px;color:var(--mut)}thead th+th{text-align:center}
td.c{text-align:center;cursor:pointer}td.c span{display:inline-block;min-width:96px;border-radius:99px;padding:2px 10px;font-weight:700;font-size:13px}
.completa{background:color-mix(in srgb,var(--ok) 25%,transparent)}.parcial{background:color-mix(in srgb,var(--mid) 28%,transparent)}.nenhuma{background:color-mix(in srgb,var(--no) 22%,transparent)}
h2{font-size:18px;margin:6px 0 8px}.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}.m{border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--card)}.m b{display:block}.m small{color:var(--mut)}.m code{font-size:12px;overflow-wrap:anywhere}.m ul{margin:6px 0 0;padding-left:18px;font-size:13px}
.empty{color:var(--mut)}
</style></head><body>
<header><h1>Coverage matrix</h1><p>What DNA says of each game, by area and by Kind. Click a cell to see its mechanics.</p></header>
<main>
<div class="bar"><input id="q" type="search" placeholder="Search: a text, an area, a Kind, a field…" aria-label="Search"><select id="cov" aria-label="Coverage"><option value="">any coverage</option>${COVERAGE.map((c) => `<option>${c}</option>`).join('')}</select><select id="game" aria-label="Game"><option value="">every game</option></select></div>
<h2>By area</h2><div class="scroll"><table id="area"></table></div>
<h2>By Kind</h2><div class="scroll"><table id="kind"></table></div>
<h2 id="count"></h2><div class="list" id="list"></div>
</main>
<script>
{
const D = ${data}
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const games = [...new Set([...D.games, ...D.rows.map((r) => r.jogo)])].sort()
const q = document.getElementById('q'), cov = document.getElementById('cov'), game = document.getElementById('game')
game.innerHTML += games.map((g) => '<option>' + E(g) + '</option>').join('')
let pick = null
const kindOf = (r) => r.kind + (r.proposto ? '*' : '')
const cell = (rs) => !rs.length ? null : rs.every((r) => r.cobertura === 'completa') ? 'completa' : rs.every((r) => r.cobertura === 'nenhuma') ? 'nenhuma' : 'parcial'
function shown () {
  const t = q.value.trim().toLowerCase()
  return D.rows.filter((r) => (!cov.value || r.cobertura === cov.value) && (!game.value || r.jogo === game.value)
    && (!t || [r.id, r.title, r.resumo, r.kind, r.area, r.jogo, r.naoCobrir, ...(r.lacunas || []), ...r.onde, ...r.tags, ...(r.extensoes || []).flatMap((x) => [x.kind, ...x.campos])].some((x) => String(x ?? '').toLowerCase().includes(t))))
}
function table (el, rs, key, label) {
  const keys = [...new Set(rs.map(key))].sort()
  const gs = game.value ? [game.value] : games
  el.innerHTML = keys.length ? '<thead><tr><th>' + label + '</th>' + gs.map((g) => '<th>' + E(g) + '</th>').join('') + '</tr></thead><tbody>' + keys.map((k) => '<tr><th>' + E(k) + '</th>' + gs.map((g) => {
    const c = rs.filter((r) => r.jogo === g && key(r) === k), v = cell(c)
    return v ? '<td class="c" data-k="' + E(label + '|' + k + '|' + g) + '"><span class="' + v + '">' + v + ' · ' + c.length + '</span></td>' : '<td class="c empty">·</td>'
  }).join('') + '</tr>').join('') + '</tbody>' : '<tbody><tr><td class="empty">nothing</td></tr></tbody>'
}
function draw () {
  const rs = shown()
  table(document.getElementById('area'), rs.filter((r) => !r.naoCobrir && !r.somenteDocumentar), (r) => r.area, 'area')
  table(document.getElementById('kind'), rs.filter((r) => !r.naoCobrir && !r.somenteDocumentar), kindOf, 'kind')
  const list = pick ? rs.filter((r) => r.jogo === pick[2] && (pick[0] === 'area' ? r.area : kindOf(r)) === pick[1]) : rs
  document.getElementById('count').textContent = list.length + ' mechanic' + (list.length === 1 ? '' : 's') + (pick ? ' · ' + pick[2] + ' · ' + pick[1] : '')
  document.getElementById('list').innerHTML = list.map((r) => '<div class="m"><b>' + E(r.title) + '</b><small>' + E(r.jogo) + ' · ' + E(r.area) + ' · ' + E(kindOf(r)) + ' · </small><span class="' + r.cobertura + '">' + r.cobertura + '</span>' + (r.tags.length ? ' <small>· ' + r.tags.map(E).join(' · ') + '</small>' : '') + '<p>' + E(r.resumo) + '</p>' + (r.naoCobrir ? '<p><small>not to be covered: ' + E(r.naoCobrir) + '</small></p>' : '') + '<code>' + r.onde.map(E).join(' · ') + '</code>' + (r.lacunas?.length ? '<ul>' + r.lacunas.map((l) => '<li>' + E(l) + '</li>').join('') + '</ul>' : '') + (r.extensoes?.length ? '<ul>' + r.extensoes.map((x) => '<li><b>' + E(x.kind) + '</b> + ' + x.campos.map(E).join(', ') + '</li>').join('') + '</ul>' : '') + '</div>').join('') || '<p class="empty">No mechanic.</p>'
}
for (const el of [q, cov, game]) el.addEventListener('input', () => { pick = null; draw() })
document.addEventListener('click', (e) => { const c = e.target.closest('td[data-k]'); if (!c) return; const p = c.dataset.k.split('|'); pick = pick && pick.join() === p.join() ? null : p; draw() })
draw()
}
</script>
</body></html>
`
}
