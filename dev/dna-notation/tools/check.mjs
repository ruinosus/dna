// Checks the skill as a person gets it: each example checks clean and draws its page (offline, one per Kind) and its
// Mermaid; a broken file is refused with every error at once, each on its line (exit 1); a wrong file name and a bare
// .dna are said; the generated files are up to date with src/ and the packages; and the blind test of the names, run
// again by this checker, gives what the Python runtime gave (resultados.csv).
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { check, checkPack, exportDoc, slides, use } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../..')
const skill = join(repo, 'skills/dna-notation')
const build = join(skill, 'scripts/build.mjs')
const release = JSON.parse(readFileSync(join(repo, '.claude-plugin/plugin.json'), 'utf8')).version
let failed = 0
const ok = (cond, what, detail = '') => {
  console.log(`${cond ? '✓' : '✗'} ${what}${!cond && detail ? `\n${detail}` : ''}`)
  if (!cond) failed++
}
const run = (...args) => spawnSync(process.execPath, [build, ...args], { encoding: 'utf8' })
use(keepforge)

checkSkillMd(ok, join(skill, 'SKILL.md'), 'dna-notation')
ok(readFileSync(join(skill, 'SKILL.md'), 'utf8').includes(`version: "${release}"`), `SKILL.md carries the release (${release})`)
ok(!/genetics|A\/C\/G\/T/.test(readFileSync(join(skill, 'SKILL.md'), 'utf8')), 'SKILL.md is the variant without the line on genetics (dna-cru passed the blind test)')

// the generated files are what assets.mjs makes now
{
  const before = ['skills/dna-notation/scripts/build.mjs', 'npm/dna-render/dist/dna-render.global.js', 'npm/dna-render/play.html'].map((f) => readFileSync(join(repo, f), 'utf8'))
  spawnSync(process.execPath, [join(here, 'assets.mjs')], { encoding: 'utf8' })
  const after = ['skills/dna-notation/scripts/build.mjs', 'npm/dna-render/dist/dna-render.global.js', 'npm/dna-render/play.html'].map((f) => readFileSync(join(repo, f), 'utf8'))
  ok(before.every((b, i) => b === after[i]), 'the generated files are up to date (npm run assets -w dev/dna-notation/tools)')
}

// every example: checks clean, draws one offline page, has its Mermaid when its Kind draws one
const examples = readdirSync(join(skill, 'examples')).map((f) => join(skill, 'examples', f))
ok(['Mesa', 'Fluxo', 'Quest'].every((k) => examples.some((f) => f.endsWith(`.${k.toLowerCase()}.dna.yaml`))), 'an example of each Kind (Mesa, Fluxo, Quest)')
const out = mkdtempSync(join(tmpdir(), 'dna-notation-check-'))
const drawn = run(...examples, '--out', out)
const pages = readdirSync(out).filter((f) => f.endsWith('.html'))
ok(drawn.status === 0 && pages.length === examples.length, `the examples check clean and draw (${pages.join(', ')})`, drawn.stdout + drawn.stderr)
const offline = pages.every((p) => { const h = readFileSync(join(out, p), 'utf8'); return /^<!doctype html>/i.test(h) && h.includes('<meta charset="utf-8">') && !/(src|href)="https?:/.test(h) })
ok(offline, 'each page says its charset and loads nothing from the internet')
ok(/<svg class="dna-svg"[\s\S]*class="dna-node/.test(readFileSync(join(out, 'pescaria.fluxo.html'), 'utf8')), 'the Fluxo is drawn as phases (.dna-node), for the present mode of the VS Code extension')
ok((readFileSync(join(out, 'primeira-cioba.quest.html'), 'utf8').match(/<li>/g) || []).length === 3, 'the Quest is drawn as its 3 steps (.dna-steps li)')
const mmd = run(join(skill, 'examples/pescaria.fluxo.dna.yaml'), '--mermaid')
ok(mmd.status === 0 && mmd.stdout.startsWith('stateDiagram-v2') && mmd.stdout.includes('[*] --> lancar'), 'a Fluxo gives its Mermaid (stateDiagram-v2)', mmd.stdout + mmd.stderr)

// a broken file: every error at once, each on its line, exit 1
{
  const r = run(join(here, '../fixtures/pescaria.fluxo.dna.yaml'), '--check')
  const lines = [...r.stdout.matchAll(/^✗ .*?:(\d+) {2}(.*)$/gm)].map((m) => `${m[1]} ${m[2]}`)
  const want = [/^1 file name pescaria\.fluxo\.dna\.yaml: it is pesca\.fluxo\.dna\.yaml/, /^9 .*shot: "drone" is not one of/, /^9 .*fov: at most 120/, /^11 .*secs: "3 a 9" does not fit/,
    /^12 next "fisgda" is the id of no phase/, /^13 .*unknown field `cor`/, /^14 phase "fisgada" is never reached/]
  ok(r.status === 1 && lines.length === want.length && want.every((w, i) => w.test(lines[i])), `a broken Fluxo: its ${want.length} errors at once, each on its line (exit 1)`, r.stdout + r.stderr)
}
const quest = readFileSync(join(skill, 'examples/primeira-cioba.quest.dna.yaml'), 'utf8')
const cases = [
  ['the header out of order', quest.replace(/^kind: Quest\n/m, '').replace(/^metadata:/m, 'kind: Quest\nmetadata:').replace('apiVersion: github.com/ruinosus/keepforge/v1\n', '') + 'apiVersion: github.com/ruinosus/keepforge/v1\n', /the top keys are apiVersion, kind, metadata, spec, in this order/],
  ['another apiVersion', quest.replace('keepforge/v1', 'keepforge/v2'), /apiVersion "github\.com\/ruinosus\/keepforge\/v2": Quest is github\.com\/ruinosus\/keepforge\/v1/],
  ['an unknown kind', quest.replace('kind: Quest', 'kind: Missao'), /kind "Missao": unknown \(the Kinds: .*Mesa, Fluxo, Quest/],
  ['a name in capitals', quest.replace('name: primeira-cioba', 'name: Primeira_Cioba'), /metadata\.name: lowercase/],
  ['a goal outside its list', quest.replace('goal: pescar', 'goal: nadar'), /"nadar" is not one of ir, falar, pescar, coletar, entregar/],
  ['broken YAML', quest.replace('spec:', 'spec: [') , /^YAML: /],
]
for (const [what, text, want] of cases) {
  const { errors } = check(text, { file: 'primeira-cioba.quest.dna.yaml' })
  ok(errors.some((e) => want.test(e.msg) && e.line >= 1), `${what} is refused with its line`, JSON.stringify(errors))
}
ok(check(quest, { file: 'primeira-cioba.dna' }).errors.some((e) => /the bare \.dna is another format/.test(e.msg)), 'a bare .dna file name is told')
ok(!check(quest, { file: 'primeira-cioba.quest.dna.yaml' }).errors.length, 'the right file name passes')

// the blind test of the names, again, by this checker
{
  const r = spawnSync(process.execPath, [join(here, '../teste-cego/rerun.mjs')], { encoding: 'utf8' })
  ok(r.status === 0, `the blind test, again in Node: ${r.stdout.trim().split('\n').pop()}`, r.stdout + r.stderr)
}

// 2.8.0 — a pack: its files checked against each other, its exports, and the export against the game's real module
const packDir = join(here, '../fixtures/pack')
const packSources = readdirSync(packDir).filter((f) => f.endsWith('.dna.yaml') || f === 'dna-pack.yaml').map((f) => ({ file: f, text: readFileSync(join(packDir, f), 'utf8') }))
{
  const r = checkPack(packSources)
  ok(!r.errors.length && r.manifest?.metadata.name === 'jogo-de-pesca' && ['Pesca', 'Album', 'Quest', 'Gdd'].every((k) => r.files.some((f) => f.kind === k)), 'the sample pack (Pesca, Album, Quest, Gdd and dna-pack.yaml) checks clean, its files against each other', JSON.stringify(r.errors))
  const cli = run(packDir, '--check')
  ok(cli.status === 0 && /4 files of the pack jogo-de-pesca/.test(cli.stdout), 'build.mjs <folder> --check checks a pack', cli.stdout + cli.stderr)
}
{
  // each of these breaks what one file says of another, and is told on its file and line
  const edit = (file, from, to) => packSources.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const cases = [
    ['an album species that is no fish of the Pesca', edit('album.album.dna.yaml', 'species: [garoupa, caranguejo_azul]', 'species: [garoupa, cioba]'), 'album.album.dna.yaml', /"cioba": not one of the fish of pesca/],
    ['a fish on a page whose zones it never bites in', edit('album.album.dna.yaml', 'species: [lambari, sardinha, atum]', 'species: [lambari, sardinha, atum, garoupa]').map((s) => (s.file === 'album.album.dna.yaml' ? { ...s, text: s.text.replace('species: [garoupa, caranguejo_azul]', 'species: [caranguejo_azul]') } : s)), 'album.album.dna.yaml', /garoupa bites in Reef, Wreckage: none of the page's zones \(OpenSea\)/],
    ['a quest that requires one not in the pack', edit('quests.quest.dna.yaml', '  giver: Pescador', '  giver: Pescador\n  requires: [quest-que-nao-existe]'), 'quests.quest.dna.yaml', /"quest-que-nao-existe": no Quest has this name/],
    ['a quest that asks to fish what no Pesca has', edit('quests.quest.dna.yaml', 'target: atum', 'target: cioba'), 'quests.quest.dna.yaml', /"cioba": not one of the fish of any Pesca/],
    ['a design system pointing at a file not there', edit('jogo.gdd.dna.yaml', 'files: [Quest/quests]', 'files: [Fluxo/pescaria]'), 'jogo.gdd.dna.yaml', /"pescaria": no Fluxo has this name/],
    ['a mystical spot asking for a bait that is not one', edit('pesca.pesca.dna.yaml', 'baits: [isca_luz, raw_tuna]', 'baits: [isca_luz, isca_fantasma]'), 'pesca.pesca.dna.yaml', /"isca_fantasma" is not a bait/],
    ['an export of a file not in the pack', edit('dna-pack.yaml', 'Album/album', 'Album/outro'), 'dna-pack.yaml', /"outro": no Album has this name/],
    ['a file of an apiVersion the pack does not use', edit('dna-pack.yaml', 'uses: [github.com/ruinosus/keepforge/v1]', 'uses: [github.com/ruinosus/outro/v1]'), 'album.album.dna.yaml', /the pack jogo-de-pesca uses github\.com\/ruinosus\/outro\/v1/],
  ]
  for (const [what, sources, file, want] of cases) {
    const { errors } = checkPack(sources)
    ok(errors.some((e) => e.file === file && want.test(e.msg) && e.line > 1), `${what} is refused on its file and line`, JSON.stringify(errors))
  }
}
{
  // the rules a Pesca's schema cannot say
  const pesca = readFileSync(join(packDir, 'pesca.pesca.dna.yaml'), 'utf8')
  const cases = [
    ['chances that do not add up to 100', pesca.replace('chance: 60,', 'chance: 50,'), /chances add up to 90, not 100/],
    ['a fish of a rarity that is not there', pesca.replace('rarity: rare, weight: 8', 'rarity: raro, weight: 8'), /rarity "raro" is not one of/],
    ['a rod above the caps', pesca.replace('reach: 1.5, zone: 0.25', 'reach: 1.9, zone: 0.25'), /reach 1\.9 is above the cap 1\.5/],
    ['milestones out of order', pesca.replace('milestones: [1, 5, 10, 15', 'milestones: [1, 10, 5, 15'), /milestone 5 is not above 10/],
    ['an unlock of nothing there', pesca.replace('recife: 15}', 'farol_velho: 15}'), /unlocks "farol_velho": not a rod, a bait or an area/],
    ['a bait boosting what is no fish', pesca.replace('boosts: {mackerel: 1.5}', 'boosts: {cioba: 1.5}'), /boosts "cioba": neither a fish nor the item of one/],
    ['a fish twice', pesca.replace('{id: sardinha,', '{id: lambari,'), /fish "lambari" is there twice/],
  ]
  for (const [what, text, want] of cases) ok(check(text).errors.some((e) => want.test(e.msg) && e.line > 1), `a Pesca with ${what} is refused with its line`, JSON.stringify(check(text).errors))
}
{
  // the quest the game counts: an event, its filter, the shells and the skill it teaches (Mar Sem Fim's Config/Quests)
  const q = `apiVersion: github.com/ruinosus/keepforge/v1\nkind: Quest\nmetadata:\n  name: iron\nspec:\n  title: Ferro\n  giver: Ferreiro\n  steps:\n    - {goal: minerar, target: IronOre, count: 4, event: NodeDepleted, filter: {nodeType: IronOre}}\n  reward: {xp: 120, shells: 25, teaches: charge}\n`
  const r = exportDoc(q, { format: 'json' })
  ok(r.ok && JSON.stringify(r.data) === JSON.stringify({ id: 'iron', event: 'NodeDepleted', filter: { nodeType: 'IronOre' }, goal: 4, xp: 120, shells: 25, teaches: 'charge' }), 'a Quest with an event, a filter, shells and a skill exports as the game\'s row', JSON.stringify(r.data ?? r.errors))
  ok(check(q.replace(', event: NodeDepleted', '')).errors.some((e) => /needs the step's `event`/.test(e.msg)), 'a filter without its event is refused')
}
{
  // the end-to-end case: the two mystical spots in DNA → exported → the same data as the game's PescaMisticos.luau
  const out = mkdtempSync(join(tmpdir(), 'dna-notation-export-'))
  const exp = run(join(here, '../fixtures/misticos'), '--export', '--out', out)
  const luau = join(out, 'PescaMisticos.luau')
  ok(exp.status === 0 && existsSync(luau) && readFileSync(luau, 'utf8').startsWith('--!strict\n-- GENERATED from pontos.pesca.dna.yaml'), 'a pack exports what its dna-pack.yaml lists (PescaMisticos.luau)', exp.stdout + exp.stderr)
  const real = join(here, '../fixtures/misticos/game/PescaMisticos.luau')
  const cmp = spawnSync(process.execPath, [join(here, 'compare.mjs'), luau, real], { encoding: 'utf8' })
  if (cmp.status === 2) console.log('• no lune here: the export was not compared with the game\'s module')
  else {
    ok(cmp.status === 0 && /the same data: \d+ values, none differs/.test(cmp.stdout), `the export holds the same data as a game's module written by hand (fixtures/misticos/game) (${cmp.stdout.trim().split('\n').pop()})`, cmp.stdout + cmp.stderr)
    writeFileSync(join(out, 'changed.luau'), readFileSync(luau, 'utf8').replace('guarantee = 6', 'guarantee = 9'))
    const bad = spawnSync(process.execPath, [join(here, 'compare.mjs'), join(out, 'changed.luau'), real], { encoding: 'utf8' })
    ok(bad.status === 1 && /✗ guarantee: DNA 9 · game 6/.test(bad.stdout), 'and a changed value is told with its path', bad.stdout)
  }
}

// 2.8.0 — in a browser, like Mermaid: the global script draws the page's blocks by itself, unless told not to; and
// presents a block (DNA.present): ← → move, the phase lit, Esc closes
{
  const chrome = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p))
  if (!chrome) console.log('• no Chrome here: the page was not opened')
  else {
    const dist = join(repo, 'npm/dna-render/dist')
    const dom = (file) => spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'dna-chrome-'))}`, '--virtual-time-budget=4000', '--dump-dom', `file://${file}`], { encoding: 'utf8', timeout: 60000 }).stdout ?? ''
    const demo = dom(join(dist, 'demo.html'))
    ok(/class="dna-block"/.test(demo) && (demo.match(/class="dna-node/g) || []).length === 6 && !/<pre class="dna"/.test(demo), 'the demo page (one script tag, one block) is drawn at load, without calling run()', demo.slice(0, 400))
    const block = readFileSync(join(dist, 'demo.html'), 'utf8').match(/<pre class="dna"[\s\S]*?<\/pre>/)[0]
    const page = (body) => { const f = join(dist, `.check-${Math.random().toString(36).slice(2)}.html`); writeFileSync(f, `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`); return f }
    const off = page(`${block}<script src="dna-render.global.js" data-autorun="false"></script>`)
    const flag = page(`<script>window.DNA_AUTORUN = false</script>${block}<script src="dna-render.global.js"></script>`)
    const pres = page(`${block}<script src="dna-render.global.js"></script><script>
      document.addEventListener('DOMContentLoaded', () => { const key = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
      const p = DNA.present(document.querySelector('.dna-block')); key('ArrowRight'); key('ArrowRight')
      const seen = [p.at, p.count, document.querySelectorAll('.dna-present .dna-lit').length, document.querySelector('.dna-present .dna-note')?.textContent]
      key('Escape'); seen.push(!document.querySelector('.dna-present')); document.title = 'R:' + JSON.stringify(seen) })</script>`)
    try {
      ok(/<pre class="dna"/.test(dom(off)) && /<pre class="dna"/.test(dom(flag)), 'data-autorun="false" on the script, or window.DNA_AUTORUN = false, leaves the blocks as they are')
      const r = JSON.parse(dom(pres).match(/<title>R:(.*?)<\/title>/)?.[1].replace(/&quot;/g, '"') ?? 'null')
      ok(r && r[0] === 2 && r[1] === 7 && r[2] === 1 && /^espera · 3-9 s/.test(r[3]) && r[4] === true, `DNA.present: 7 slides (the whole Fluxo, then a phase each), → → lights the 2nd phase and tells it, Esc closes (${JSON.stringify(r)})`)
    } finally { for (const f of [off, flag, pres]) rmSync(f, { force: true }) }
  }
}
{
  // the slides are pure: the VS Code extension builds the same ones
  const fluxo = readFileSync(join(skill, 'examples/pescaria.fluxo.dna.yaml'), 'utf8')
  const s = slides([{ title: 'Pesca', text: fluxo }])
  ok(s.length === 7 && s[0].title === 'Pesca' && !s[0].lit && s[1].lit[0] === '.dna-node' && s[6].at.join('/') === '6/6', 'DNA.slides: the drawing, then one slide per phase, each with what to light')
}

// 2.9.0 — the games' inventory: Jogo and Mecanica, checked against the pack and the game's repository; find; matrix
{
  const inv = join(here, '../fixtures/inventario')
  const root = ['--root', `ilha-do-farol=${join(inv, 'repo-ilha-do-farol')}`]
  const all = run(inv, '--check', ...root)
  ok(all.status === 0 && /10 files \(Jogo, Mecanica\)/.test(all.stdout), 'the factory inventory (2 games, 8 mechanics) checks clean, with a game\'s repository to look in', all.stdout + all.stderr)
  const squad = run(join(inv, 'ilha-do-farol'), '--check')
  ok(squad.status === 0, 'a squad checks its own game\'s folder alone (a game it shares with is not there, and is not asked for)', squad.stdout)
  const sources = (dir) => readdirSync(join(inv, dir)).filter((f) => f.endsWith('.dna.yaml')).map((f) => ({ file: `${dir}/${f}`, text: readFileSync(join(inv, dir, f), 'utf8') }))
  const both = [...sources('ilha-do-farol'), ...sources('barco-veloz')]
  const edit = (file, from, to) => both.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const exists = (r, f) => (r === 'ilha-do-farol' ? existsSync(join(inv, 'repo-ilha-do-farol', f)) : undefined)
  const cases = [
    ['a mechanic of a game that is not there', edit('barco-veloz/corridas.mecanica.dna.yaml', 'jogo: barco-veloz', 'jogo: jogo-sumido'), /"jogo-sumido": no Jogo has this name/],
    ['a Kind DNA does not know, not marked proposed', edit('ilha-do-farol/clima.mecanica.dna.yaml', '  proposto: true\n', ''), /kind Clima: DNA knows no such Kind .* mark it proposto: true/],
    ['a file of `onde` not in the game\'s repository', edit('ilha-do-farol/missoes.mecanica.dna.yaml', 'src/Config/Missoes.luau', 'src/Config/Sumiu.luau'), /src\/Config\/Sumiu\.luau: not in ilha-do-farol's repository/],
    ['complete coverage with gaps', edit('ilha-do-farol/missoes.mecanica.dna.yaml', 'cobertura: completa', 'cobertura: completa\n  lacunas: [falta algo]'), /cobertura completa with lacunas/],
    ['partial coverage without its gaps', edit('barco-veloz/corridas.mecanica.dna.yaml', /\n {2}lacunas: .*\n/, '\n'), /cobertura parcial: say what the Kind does not say/],
    ['a shared game that is not in the factory', edit('ilha-do-farol/peixes.mecanica.dna.yaml', 'compartilhada: [barco-veloz]', 'compartilhada: [barco-lento]'), /"barco-lento": no Jogo has this name in the pack \(/],
    ['an area outside the list', edit('ilha-do-farol/missoes.mecanica.dna.yaml', 'area: quest', 'area: missoes'), /"missoes" is not one of pesca, receita/],
    ['a path that climbs out of the repository', edit('ilha-do-farol/missoes.mecanica.dna.yaml', 'src/Config/Missoes.luau', '../segredo.luau'), /is not in the form/],
    // 2.10.0: the fields the squads' first inventories asked for
    ['a mechanic without a Kind that is not marked naoCobrir', edit('barco-veloz/corridas.mecanica.dna.yaml', '  kind: Fluxo\n', ''), /`kind` is missing/],
    ['naoCobrir with a coverage other than nenhuma', edit('ilha-do-farol/testadores.mecanica.dna.yaml', 'cobertura: nenhuma', 'cobertura: parcial\n  lacunas: [x]'), /naoCobrir: a mechanic never to be covered has cobertura nenhuma/],
    ['an extension of a Kind DNA does not know', edit('ilha-do-farol/peixes.mecanica.dna.yaml', '{kind: Pesca, campos:', '{kind: Pescaria, campos:'), /extensoes: Pescaria is no Kind DNA knows/],
    ['read-only data the game owns', edit('barco-veloz/itens.mecanica.dna.yaml', 'fonte: base', 'fonte: jogo'), /somenteLeitura with fonte jogo/],
    ['a fonte outside its list', edit('barco-veloz/itens.mecanica.dna.yaml', 'fonte: base', 'fonte: kit'), /"kit" is not one of jogo, base, ferramenta/],
    ['a status outside its list', edit('ilha-do-farol/chefe.mecanica.dna.yaml', 'status: proposta', 'status: talvez'), /"talvez" is not one of proposta, aprovado/],
  ]
  for (const [what, src, want] of cases) {
    const { errors } = checkPack(src, { exists })
    ok(errors.some((e) => want.test(e.msg) && e.line > 1), `${what} is refused on its file and line`, JSON.stringify(errors))
  }
  // 2.11.0: code or behaviour (a camera, a screen) is documented, with no Kind and no coverage
  const camera = (cov) => ({ file: 'barco-veloz/camera.mecanica.dna.yaml', text: `apiVersion: github.com/ruinosus/keepforge/v1\nkind: Mecanica\nmetadata:\n  name: camera\nspec:\n  title: A câmera da corrida\n  jogo: barco-veloz\n  area: interface\n  resumo: Como a câmera segue o barco.\n  onde: [src/client/Camera.luau]\n  somenteDocumentar: true\n  cobertura: ${cov}\n${cov === 'parcial' ? '  lacunas: [x]\n' : ''}` })
  ok(!checkPack([...both, camera('nenhuma')], { exists }).errors.length && checkPack([...both, camera('parcial')], { exists }).errors.some((e) => /somenteDocumentar: code is documented/.test(e.msg)), 'code marked somenteDocumentar needs no Kind, and is never «covered»')
  const cli = join(repo, 'npm/dna/cli.mjs')
  spawnSync(process.execPath, [join(repo, 'dev/dna/tools/pack.mjs')], { encoding: 'utf8' })
  const found = spawnSync(process.execPath, [cli, 'find', 'pesca', inv], { encoding: 'utf8' })
  ok(found.status === 0 && /2 mechanics with «pesca» \(of 8\)/.test(found.stdout), 'npx @ruinosus/dna find pesca <folder> lists the mechanics of an area', found.stdout + found.stderr)
  const byGap = spawnSync(process.execPath, [cli, 'find', 'vento', inv], { encoding: 'utf8' })
  ok(/1 mechanic with «vento»/.test(byGap.stdout) && /Corridas entre boias/.test(byGap.stdout), 'and finds a text inside a gap', byGap.stdout)
  const out = mkdtempSync(join(tmpdir(), 'dna-matrix-'))
  const mx = spawnSync(process.execPath, [cli, 'matrix', inv, '--out', out], { encoding: 'utf8' })
  ok(mx.status === 0 && /pesca\s+○ nenhuma 1\s+◐ parcial 1/.test(mx.stdout) && /Clima\*/.test(mx.stdout), 'npx @ruinosus/dna matrix <folder>: areas and Kinds by game, each cell its coverage', mx.stdout + mx.stderr)
  const page = existsSync(join(out, 'coverage-matrix.html')) ? readFileSync(join(out, 'coverage-matrix.html'), 'utf8') : ''
  ok(/^<!doctype html>/i.test(page) && page.includes('<meta charset="utf-8">') && !/(src|href)="https?:/.test(page) && /"jogo":"barco-veloz"/.test(page), 'and its page, offline, carries the mechanics for its filter')
  ok(/hardcoded\s+·\s+1/.test(mx.stdout) && /somenteLeitura\s+1\s+·/.test(mx.stdout) && /naoCobrir\s+·\s+1/.test(mx.stdout) && !/flags\s+.*○ nenhuma/.test(mx.stdout), 'the matrix counts the marks apart (hardcoded, somenteLeitura, proposta, extensoes, naoCobrir), and naoCobrir is no gap in its cells', mx.stdout)
  const hard = spawnSync(process.execPath, [cli, 'find', 'hardcoded', inv], { encoding: 'utf8' })
  const ext = spawnSync(process.execPath, [cli, 'find', 'zoneHalf', inv], { encoding: 'utf8' })
  ok(/1 mechanic with «hardcoded»/.test(hard.stdout) && /O chefe do farol/.test(hard.stdout) && /1 mechanic with «zoneHalf»/.test(ext.stdout), 'find finds a mark (hardcoded) and a field an extension asks for (zoneHalf)', hard.stdout + ext.stdout)
}

// 2.11.0 — a Kind declared in DNA (kind: Kind), the generic Tabela, and the importer from a game's Luau with its round trip
{
  const dir = join(here, '../fixtures/declarado')
  const src = readdirSync(dir).filter((f) => f.endsWith('.dna.yaml') || f === 'dna-pack.yaml').map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }))
  const clean = checkPack(src)
  ok(!clean.errors.length && ['Item', 'Receita', 'Tabela'].every((k) => clean.files.some((f) => f.kind === k)), 'a pack with two Kinds it declares (Item, Receita) and a Tabela checks clean, with no change to DNA', JSON.stringify(clean.errors))
  const edit = (file, from, to) => src.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const cases = [
    ['a value outside a declared enum', edit('itens.item.dna.yaml', 'raridade: comum, pilha: 50}', 'raridade: epico, pilha: 50}'), /"epico" is not one of comum, raro, lendario/],
    ['a declared minimum', edit('itens.item.dna.yaml', 'preco: 3,', 'preco: -3,'), /at least 0/],
    ['a declared list\'s key twice', edit('itens.item.dna.yaml', '{id: pedra,', '{id: madeira,'), /id "madeira" is there twice/],
    ['a reference to an item that is not there', edit('receitas.receita.dna.yaml', 'faz: perola', 'faz: colar'), /"colar": not one of the itens of any Item/],
    ['a map key that must be an item', edit('receitas.receita.dna.yaml', 'custo: {pedra: 2}', 'custo: {ouro: 2}'), /"ouro": not one of the itens of any Item/],
    ['a declared field the file does not have', edit('receitas.receita.dna.yaml', ', estacao: Forja}', '}'), /`estacao` is missing/],
    ['a Tabela whose weights do not add up', edit('bau.tabela.dna.yaml', 'peso: 5}', 'peso: 6}'), /linhas\.peso adds up to 101, not 100/],
    ['a Tabela cell of the wrong type', edit('bau.tabela.dna.yaml', 'peso: 25}', 'peso: muito}'), /must be a number/],
    ['a Tabela column that is not declared', edit('bau.tabela.dna.yaml', 'peso: 70}', 'peso: 70, cor: azul}'), /unknown field `cor`/],
    ['a Tabela row pointing at no item', edit('bau.tabela.dna.yaml', 'item: perola', 'item: diamante'), /"diamante": not one of the itens/],
    ['a declaration of a Kind DNA has', edit('item.kind.dna.yaml', 'nome: Item', 'nome: Pesca'), /Pesca is a Kind DNA has already/],
    ['a declaration with a type that is not one', edit('item.kind.dna.yaml', 'pilha: inteiro', 'pilha: inteirox'), /"inteirox" is not a type/],
    ['a rule on a field that is not declared', edit('item.kind.dna.yaml', '  exporta: {raiz: itens}', '  regras: [{soma: precos.valor, igual: 1}]\n  exporta: {raiz: itens}'), /precos: no such field in campos/],
  ]
  for (const [what, s, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => want.test(e.msg) && e.line >= 1), `${what} is refused with its line`, JSON.stringify(errors))
  }
  checkPack(src) // the fixtures' own declarations again, after the cases redeclared them
  const out = mkdtempSync(join(tmpdir(), 'dna-declared-'))
  const ex = run(dir, '--export', '--out', out)
  const bau = existsSync(join(out, 'Bau.luau')) ? readFileSync(join(out, 'Bau.luau'), 'utf8') : ''
  const itens = existsSync(join(out, 'Itens.luau')) ? readFileSync(join(out, 'Itens.luau'), 'utf8') : ''
  ok(ex.status === 0 && /garantia = 8,/.test(bau) && /linhas = \{/.test(bau) && /^return \{\n\t\{\n\t\tid = "madeira"/m.test(itens), 'a declared Kind and a Tabela export as the game reads them (the root a list, the constants on top)', ex.stdout + bau + itens)
  const one = run(join(dir, 'itens.item.dna.yaml'), '--check')
  ok(one.status === 0, 'one file of a declared Kind checks alone: its folder\'s declarations are read first', one.stdout)
}
{
  const imp = join(here, '../fixtures/import')
  const out = mkdtempSync(join(tmpdir(), 'dna-import-'))
  const mods = ['Itens', 'Receitas', 'Loja', 'Flags', 'Textos', 'Visual'].map((m) => join(imp, `${m}.luau`))
  const r = run(...mods, '--import', '--out', out)
  if (/no lune/.test(r.stdout)) console.log('• no lune here: the importer was not run')
  else {
    const same = (r.stdout.match(/round trip .*✓ the same data/g) || []).length
    ok(r.status === 0 && same === 6, `the importer: 6 made-up Configs (a list, recipes by name with costs, a shop with constants, flags, texts, Roblox types and numeric keys) → DNA → Luau, the same data each (${same}/6)`, r.stdout)
    ok(/tipo: mapa/.test(readFileSync(join(out, 'receitas.kind.dna.yaml'), 'utf8')) && /chave: id/.test(readFileSync(join(out, 'itens.kind.dna.yaml'), 'utf8')) && /\$Color3: \[90, 235, 225\]/.test(readFileSync(join(out, 'visual.visual.dna.yaml'), 'utf8')), 'and it infers maps, keys and Roblox types, written short')
    const both = run(out, '--check')
    ok(both.status === 0 && /12 files/.test(both.stdout), 'what it writes checks as a pack (6 Kinds, 6 files of data)', both.stdout)
    // 2.12.0: code is left out of the data and told, instead of refusing the module
    const code = run(join(imp, 'Codigo.luau'), '--import', '--out', out)
    ok(code.status === 0 && /round trip .*✓ the same data/.test(code.stdout) && /left out, not data \(somenteDocumentar\): code \.price/.test(code.stdout) && /Left out, not data .*code at \.price/.test(readFileSync(join(out, 'codigo.kind.dna.yaml'), 'utf8')), 'a Config with code in it: its data imported, the function left out and told where (also in the Kind)', code.stdout)
    // 2.12.0: a module run where the game places it (its Rojo project): a sibling's require, a shared package's, the engine
    const rojo = run(join(here, '../fixtures/import-rojo/src/shared/Config/Loja.luau'), '--import', '--out', out)
    const loja = existsSync(join(out, 'loja.loja.dna.yaml')) ? readFileSync(join(out, 'loja.loja.dna.yaml'), 'utf8') : ''
    ok(rojo.status === 0 && /round trip .*✓ the same data/.test(rojo.stdout) && /code \.desconto, engine \.servico/.test(rojo.stdout) && /\{id: madeira, preco: 6\}/.test(loja), 'a Config that requires a sibling and a shared package (placed by the Rojo project) and asks the engine for a service imports: the values resolved, code and engine left out and told', rojo.stdout)
  }
}

if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ dna-notation holds')
