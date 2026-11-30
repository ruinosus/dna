// Checks dna-notation as a person gets it — DNA's neutral core: the examples (a Kind a team declares, its data, a
// Tabela, a pack) check, draw and export; broken files are refused with every error at once, each on its line; the
// importer from JSON with its round trip; the core knows no engine (an engine's target is its own package); in a
// browser the global script draws at load and presents. And, until 3.0.0, the games' parts that moved to the keepforge
// plugin still answer here, with a word that they moved.
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { check, checkPack, exportDoc, knownTargets, slides, use } from '@ruinosus/dna-render'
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
const MOVED = /moved to the keepforge plugin \(skill keepforge:dna-jogos, npx @ruinosus\/keepforge-dna\); still here until DNA 3\.0\.0/

checkSkillMd(ok, join(skill, 'SKILL.md'), 'dna-notation')
ok(readFileSync(join(skill, 'SKILL.md'), 'utf8').includes(`version: "${release}"`), `SKILL.md carries the release (${release})`)

// the generated files are what assets.mjs makes now
{
  const files = ['skills/dna-notation/scripts/build.mjs', 'npm/dna-render/dist/dna-render.global.js', 'npm/dna-render/play.html']
  const before = files.map((f) => readFileSync(join(repo, f), 'utf8'))
  spawnSync(process.execPath, [join(here, 'assets.mjs')], { encoding: 'utf8' })
  ok(files.every((f, i) => readFileSync(join(repo, f), 'utf8') === before[i]), 'the generated files are up to date (npm run assets -w dev/dna-notation/tools)')
}

// the core knows no engine: no engine's word in it, json its one target; an engine's target is refused with where it is
{
  const words = ['index.mjs', 'define.mjs', 'infer.mjs'].flatMap((f) => (readFileSync(join(repo, 'npm/dna-render', f), 'utf8').match(/Roblox|Luau|lune|Color3|Vector3|UDim|godot|unreal/gi) || []))
  ok(!words.length && knownTargets().join() === 'json', `DNA's core (dna-render) names no engine, and its one target is json${words.length ? ` — not: ${[...new Set(words)].join(', ')}` : ''}`)
  const roblox = run(join(skill, 'examples/riscos.tabela.dna.yaml'), '--export', '--target', 'roblox')
  ok(roblox.status === 1 && /the target roblox is an engine's: Roblox \(Luau\) moved to the keepforge plugin/.test(roblox.stderr), 'an engine\'s target is told where it is (roblox: the keepforge plugin)', roblox.stderr)
}

// the examples: a Kind a team declares, its data, a Tabela and a pack — check, draw, export
{
  const ex = join(skill, 'examples')
  const all = run(ex, '--check')
  ok(all.status === 0 && /3 files of the pack equipe \(/.test(all.stdout) && !/moved/.test(all.stdout), 'the examples (a declared Kind, its data, a Tabela) check as a pack, with no word about the games', all.stdout)
  const out = mkdtempSync(join(tmpdir(), 'dna-notation-check-'))
  const drawn = run(ex, '--out', out)
  const pages = readdirSync(out).filter((f) => f.endsWith('.html'))
  ok(drawn.status === 0 && pages.length === 3 && pages.every((p) => { const h = readFileSync(join(out, p), 'utf8'); return /^<!doctype html>/i.test(h) && h.includes('<meta charset="utf-8">') && !/(src|href)="https?:/.test(h) }), `each draws an offline page (${pages.join(', ')})`, drawn.stdout)
  ok(/<table class="dna-table dna-rows">[\s\S]*r3/.test(readFileSync(join(out, 'riscos.tabela.html'), 'utf8')), 'the Tabela is drawn as its rows')
  const exp = run(ex, '--export', '--out', out)
  const riscos = existsSync(join(out, 'riscos.json')) ? JSON.parse(readFileSync(join(out, 'riscos.json'), 'utf8')) : null
  const dec = existsSync(join(out, 'decisoes.json')) ? JSON.parse(readFileSync(join(out, 'decisoes.json'), 'utf8')) : null
  ok(exp.status === 0 && riscos?.length === 3 && dec?.[1]?.substitui === 'd1', 'the pack exports what dna-pack.yaml lists, as JSON (the declared Kind\'s root, the Tabela\'s rows)', exp.stdout)
  const one = run(join(ex, 'decisoes.decisao.dna.yaml'), '--check')
  ok(one.status === 0, 'a file of a declared Kind checks alone: its folder\'s declarations are read first', one.stdout)
  const broken = readFileSync(join(ex, 'decisoes.decisao.dna.yaml'), 'utf8').replace('status: aceita', 'status: talvez')
  const errs = checkPack([...readdirSync(ex).filter((f) => f !== 'decisoes.decisao.dna.yaml').map((f) => ({ file: f, text: readFileSync(join(ex, f), 'utf8') })), { file: 'decisoes.decisao.dna.yaml', text: broken }]).errors
  const errs2 = checkPack([...readdirSync(ex).filter((f) => f !== 'decisoes.decisao.dna.yaml').map((f) => ({ file: f, text: readFileSync(join(ex, f), 'utf8') })), { file: 'decisoes.decisao.dna.yaml', text: readFileSync(join(ex, 'decisoes.decisao.dna.yaml'), 'utf8').replace('substitui: d1', 'substitui: d9') }]).errors
  ok(errs.some((e) => /"talvez" is not one of proposta, aceita, substituida/.test(e.msg) && e.line > 1) && errs2.some((e) => /"d9": not one of the decisoes/.test(e.msg) && e.line > 1), 'a value outside a declared enum, and a reference to a decision not there: each refused on its line', JSON.stringify([...errs, ...errs2]))
}

// a Kind declared in DNA and the Tabela: what each refuses
{
  const dir = join(here, '../fixtures/declarado')
  const src = readdirSync(dir).filter((f) => f.endsWith('.dna.yaml') || f === 'dna-pack.yaml').map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }))
  const clean = checkPack(src)
  ok(!clean.errors.length && ['Item', 'Receita', 'Tabela'].every((k) => clean.files.some((f) => f.kind === k)), 'a pack with two Kinds it declares and a Tabela checks clean, with no change to DNA', JSON.stringify(clean.errors))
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
    ['a declaration of a Kind DNA has', edit('item.kind.dna.yaml', 'nome: Item', 'nome: Tabela'), /Tabela is a Kind DNA has already/],
    ['a declaration with a type that is not one', edit('item.kind.dna.yaml', 'pilha: inteiro', 'pilha: inteirox'), /"inteirox" is not a type/],
    ['a rule on a field that is not declared', edit('item.kind.dna.yaml', '  exporta: {raiz: itens}', '  regras: [{soma: precos.valor, igual: 1}]\n  exporta: {raiz: itens}'), /precos: no such field in campos/],
    ['a sentence left without quotes', edit('itens.item.dna.yaml', '{id: perola, preco: 120, raridade: raro, pilha: 5}', '{id: perola, preco: 120, raridade: raro, pilha: 5, nota: muito cara, quase rara}'), /a sentence with ": " or ", " in it goes in quotes/],
  ]
  for (const [what, s, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => want.test(e.msg) && e.line >= 1), `${what} is refused with its line`, JSON.stringify(errors))
  }
  checkPack(src) // the fixtures' own declarations again, after the cases redeclared them
  const ex = exportDoc(src.find((s) => s.file === 'bau.tabela.dna.yaml').text, { target: 'json' })
  ok(ex.ok && ex.data.garantia === 8 && ex.data.linhas.length === 3, 'a Tabela exports its constants on top and its rows')
}

// the importer from JSON, with its round trip
{
  const imp = join(here, '../fixtures/import-json')
  const out = mkdtempSync(join(tmpdir(), 'dna-import-'))
  const r = run(join(imp, 'produtos.json'), join(imp, 'atendimento.json'), '--import', '--out', out)
  const same = (r.stdout.match(/round trip .*✓ the same data/g) || []).length
  ok(r.status === 0 && same === 2, `any JSON → its Kind and its data → JSON, the same data (${same}/2)`, r.stdout)
  ok(/chave: id/.test(readFileSync(join(out, 'produtos.kind.dna.yaml'), 'utf8')) && /tipo: mapa/.test(readFileSync(join(out, 'atendimento.kind.dna.yaml'), 'utf8')), 'it infers a list\'s key and a map (queues by name)')
  const both = run(out, '--check')
  ok(both.status === 0 && /4 files/.test(both.stdout), 'what it writes checks as a pack', both.stdout)
  const luau = join(out, 'Config.luau')
  writeFileSync(luau, 'return { a = 1 }\n')
  const moved = run(luau, '--import', '--out', out)
  ok(moved.status === 1 && /DNA imports JSON\. A game's Luau \(target roblox\) is moved to the keepforge plugin/.test(moved.stdout), 'a game\'s Luau is told where it is read now (the keepforge plugin)', moved.stdout)
}

// in a browser, like Mermaid: the global script draws the page's blocks by itself, unless told not to; and presents
{
  const chrome = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p))
  if (!chrome) console.log('• no Chrome here: the page was not opened')
  else {
    const dist = join(repo, 'npm/dna-render/dist')
    const dom = (file) => spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'dna-chrome-'))}`, '--virtual-time-budget=4000', '--dump-dom', `file://${file}`], { encoding: 'utf8', timeout: 60000 }).stdout ?? ''
    const demo = dom(join(dist, 'demo.html'))
    ok(/class="dna-block"/.test(demo) && (demo.match(/<tr>/g) || []).length >= 4 && !/<pre class="dna"/.test(demo), 'the demo page (one script tag, one block) is drawn at load, without calling run()', demo.slice(0, 400))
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
      ok(r && r[0] === 2 && r[1] === 4 && r[2] === 1 && /^id: r2 · risco: A migração perde dados/.test(r[3]) && r[4] === true, `DNA.present: 4 slides (the whole Tabela, then a row each), → → lights the 2nd row and tells it, Esc closes (${JSON.stringify(r)})`)
    } finally { for (const f of [off, flag, pres]) rmSync(f, { force: true }) }
  }
  const s = slides([{ title: 'Riscos', text: readFileSync(join(skill, 'examples/riscos.tabela.dna.yaml'), 'utf8') }])
  ok(s.length === 4 && s[0].title === 'Riscos' && !s[0].lit && s[1].lit[0] === '.dna-rows tbody tr' && s[3].at.join('/') === '3/3', 'DNA.slides: the drawing, then one slide per row, each with what to light')
}

// until 3.0.0: the games' parts, moved to the keepforge plugin, still answer here — with a word that they moved
{
  use(keepforge)
  const pack = run(join(here, '../fixtures/pack'), '--check')
  ok(pack.status === 0 && MOVED.test(pack.stdout), 'a game pack (github.com/ruinosus/keepforge/v1) still checks, and says it moved', pack.stdout)
  const inv = join(here, '../fixtures/inventario')
  const found = run(inv, '--find', 'pesca')
  ok(found.status === 0 && MOVED.test(found.stdout) && /2 mechanics with «pesca»/.test(found.stdout), '--find still finds the games\' mechanics, and says it moved', found.stdout)
  const cli = join(repo, 'npm/dna/cli.mjs')
  spawnSync(process.execPath, [join(repo, 'dev/dna/tools/pack.mjs')], { encoding: 'utf8' })
  const out = mkdtempSync(join(tmpdir(), 'dna-matrix-'))
  const mx = spawnSync(process.execPath, [cli, 'matrix', inv, '--out', out], { encoding: 'utf8' })
  ok(mx.status === 0 && MOVED.test(mx.stdout) && existsSync(join(out, 'coverage-matrix.html')), 'npx @ruinosus/dna matrix still draws the matrix, and says it moved', mx.stdout + mx.stderr)
  const bad = check(readFileSync(join(here, '../fixtures/pack/quests.quest.dna.yaml'), 'utf8').replace('goal: pescar', 'goal: nadar'))
  ok(bad.errors.some((e) => /"nadar" is not one of/.test(e.msg)), 'a game file is still refused where it breaks')
}

if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ dna-notation holds')
