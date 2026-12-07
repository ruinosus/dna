// Checks dna-notation as a person gets it — DNA's neutral core: the examples (a Kind a team declares, its data, a
// Table, a pack) check, draw and export; broken files are refused with every error at once, each on its line; the
// importer from JSON with its round trip; the core knows no engine (an engine's target is its own package); in a
// browser the global script draws at load and presents. And, until 3.0.0, the games' parts that moved to the keepforge
// plugin still answer here, with a word that they moved.
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { check, checkPack, exportDoc, knownTargets, migrate, registerTarget, slides, use } from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const MOVED = /moved to the keepforge plugin \(skill keepforge:dna-games, npx @ruinosus\/keepforge-dna\); still here until DNA 3\.0\.0/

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
  const words = ['index.mjs', 'define.mjs', 'infer.mjs', 'migrate.mjs'].flatMap((f) => { const t = readFileSync(join(repo, 'npm/dna-render', f), 'utf8'); return [...(t.match(/Roblox|Luau|lune|godot|unreal/gi) || []), ...(t.match(/Color3|Vector3|UDim/g) || [])] })
  ok(!words.length && knownTargets().join() === 'json', `DNA's core (dna-render) names no engine, and its one target is json${words.length ? ` — not: ${[...new Set(words)].join(', ')}` : ''}`)
  const roblox = run(join(skill, 'examples/risks.table.dna.yaml'), '--export', '--target', 'roblox')
  ok(roblox.status === 1 && /the target roblox is an engine's: Roblox \(Luau\) moved to the keepforge plugin/.test(roblox.stderr), 'an engine\'s target is told where it is (roblox: the keepforge plugin)', roblox.stderr)
}

// the examples: a Kind a team declares, its data, a Table and a pack — check, draw, export
{
  const ex = join(skill, 'examples')
  const all = run(ex, '--check')
  ok(all.status === 0 && /3 files of the pack team \(/.test(all.stdout) && !/moved/.test(all.stdout), 'the examples (a declared Kind, its data, a Table) check as a pack, with no word about the games', all.stdout)
  const out = mkdtempSync(join(tmpdir(), 'dna-notation-check-'))
  const drawn = run(ex, '--out', out)
  const pages = readdirSync(out).filter((f) => f.endsWith('.html'))
  ok(drawn.status === 0 && pages.length === 3 && pages.every((p) => { const h = readFileSync(join(out, p), 'utf8'); return /^<!doctype html>/i.test(h) && h.includes('<meta charset="utf-8">') && !/(src|href)="https?:/.test(h) }), `each draws an offline page (${pages.join(', ')})`, drawn.stdout)
  ok(/<table class="dna-table dna-rows">[\s\S]*r3/.test(readFileSync(join(out, 'risks.table.html'), 'utf8')), 'the Table is drawn as its rows')
  const exp = run(ex, '--export', '--out', out)
  const risks = existsSync(join(out, 'risks.json')) ? JSON.parse(readFileSync(join(out, 'risks.json'), 'utf8')) : null
  const dec = existsSync(join(out, 'decisions.json')) ? JSON.parse(readFileSync(join(out, 'decisions.json'), 'utf8')) : null
  ok(exp.status === 0 && risks?.length === 3 && dec?.[1]?.supersedes === 'd1', 'the pack exports what dna-pack.yaml lists, as JSON (the declared Kind\'s root, the Table\'s rows)', exp.stdout)
  const one = run(join(ex, 'decisions.decision.dna.yaml'), '--check')
  ok(one.status === 0, 'a file of a declared Kind checks alone: its folder\'s declarations are read first', one.stdout)
  const broken = readFileSync(join(ex, 'decisions.decision.dna.yaml'), 'utf8').replace('status: accepted', 'status: maybe')
  const errs = checkPack([...readdirSync(ex).filter((f) => f !== 'decisions.decision.dna.yaml').map((f) => ({ file: f, text: readFileSync(join(ex, f), 'utf8') })), { file: 'decisions.decision.dna.yaml', text: broken }]).errors
  const errs2 = checkPack([...readdirSync(ex).filter((f) => f !== 'decisions.decision.dna.yaml').map((f) => ({ file: f, text: readFileSync(join(ex, f), 'utf8') })), { file: 'decisions.decision.dna.yaml', text: readFileSync(join(ex, 'decisions.decision.dna.yaml'), 'utf8').replace('supersedes: d1', 'supersedes: d9') }]).errors
  ok(errs.some((e) => /"maybe" is not one of proposed, accepted, superseded/.test(e.msg) && e.line > 1) && errs2.some((e) => /"d9": not one of the decisions/.test(e.msg) && e.line > 1), 'a value outside a declared enum, and a reference to a decision not there: each refused on its line', JSON.stringify([...errs, ...errs2]))
}

// a Kind declared in DNA and the Table: what each refuses
{
  const dir = join(here, '../fixtures/declared')
  const src = readdirSync(dir).filter((f) => f.endsWith('.dna.yaml') || f === 'dna-pack.yaml').map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }))
  const clean = checkPack(src)
  ok(!clean.errors.length && ['Item', 'Recipe', 'Table'].every((k) => clean.files.some((f) => f.kind === k)), 'a pack with two Kinds it declares and a Table checks clean, with no change to DNA', JSON.stringify(clean.errors))
  const edit = (file, from, to) => src.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const cases = [
    ['a value outside a declared enum', edit('items.item.dna.yaml', 'rarity: common, stack: 50}', 'rarity: epic, stack: 50}'), /"epic" is not one of common, rare, legendary/],
    ['a declared minimum', edit('items.item.dna.yaml', 'price: 3,', 'price: -3,'), /at least 0/],
    ['a declared list\'s key twice', edit('items.item.dna.yaml', '{id: stone,', '{id: wood,'), /id "wood" is there twice/],
    ['a reference to an item that is not there', edit('recipes.recipe.dna.yaml', 'makes: pearl', 'makes: necklace'), /"necklace": not one of the items of any Item/],
    ['a map key that must be an item', edit('recipes.recipe.dna.yaml', 'cost: {stone: 2}', 'cost: {gold: 2}'), /"gold": not one of the items of any Item/],
    ['a declared field the file does not have', edit('recipes.recipe.dna.yaml', ', station: Forge}', '}'), /`station` is missing/],
    ['a Table whose weights do not add up', edit('chest.table.dna.yaml', 'weight: 5}', 'weight: 6}'), /rows\.weight adds up to 101, not 100/],
    ['a Table cell of the wrong type', edit('chest.table.dna.yaml', 'weight: 25}', 'weight: lots}'), /must be a number/],
    ['a Table column that is not declared', edit('chest.table.dna.yaml', 'weight: 70}', 'weight: 70, color: blue}'), /unknown field `color`/],
    ['a declaration of a Kind DNA has', edit('item.kind.dna.yaml', 'name: Item', 'name: Table'), /Table is a Kind DNA has already/],
    ['a declaration with a type that is not one', edit('item.kind.dna.yaml', 'stack: integer', 'stack: integerx'), /"integerx" is not a type/],
    ['a rule on a field that is not declared', edit('item.kind.dna.yaml', '  export: {root: items}', '  rules: [{sum: prices.value, equals: 1}]\n  export: {root: items}'), /prices: no such field in fields/],
    ['a sentence left without quotes', edit('items.item.dna.yaml', '{id: pearl, price: 120, rarity: rare, stack: 5}', '{id: pearl, price: 120, rarity: rare, stack: 5, note: very dear, almost rare}'), /a sentence with ": " or ", " in it goes in quotes/],
  ]
  for (const [what, s, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => want.test(e.msg) && e.line >= 1), `${what} is refused with its line`, JSON.stringify(errors))
  }
  checkPack(src) // the fixtures' own declarations again, after the cases redeclared them
  const ex = exportDoc(src.find((s) => s.file === 'chest.table.dna.yaml').text, { target: 'json' })
  ok(ex.ok && ex.data.guarantee === 8 && ex.data.rows.length === 3, 'a Table exports its constants on top and its rows')
}

// references that name what they point at: in the same file, ambiguous, of another Kind; a unit; an enum's meanings
{
  const dir = join(here, '../fixtures/refs')
  const src = readdirSync(dir).filter((f) => f.endsWith('.dna.yaml')).map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }))
  const clean = checkPack(src)
  ok(!clean.errors.length && clean.files.length === 6, 'a pack with a ref to its own list (ref .markers), a unit and an enum with meanings checks clean', JSON.stringify(clean.errors))
  const edit = (file, from, to) => src.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const cases = [
    ['a ref .list to an id of another file (the marker of another clip)', edit('wave.clip.dna.yaml', 'marker: lift', 'marker: kick'), /"kick": not one of the markers of this file \(lift, drop\)/],
    ['a ref .list to a list with no key', edit('clip.kind.dna.yaml', 'marker: ref .markers', 'marker: ref .keys'), /\.keys: this Clip has no list with a key named keys at its top/],
    ['an id two files hold, from a ref that names no file', edit('clip.kind.dna.yaml', 'joint: ref Rig/r15.joints*', 'joint: ref Rig.joints*'), /"torso" is in 2 Rig files \(r15, r6\): write ref Rig\/<name>\.joints/],
    ['a name that is a file of another Kind', edit('wave.clip.dna.yaml', 'rig: r15', 'rig: cast'), /"cast": no Rig has this name in the pack \(there is a Clip named "cast"\)/],
    ['a value outside an enum with meanings, told with them', edit('wave.clip.dna.yaml', 'effort: light', 'effort: medium'), /"medium" is not one of light \(follows the motion\), heavy \(carries the weight\)/],
    ['a number past its bound, told in its unit', edit('wave.clip.dna.yaml', 'angle: 90', 'angle: 200'), /at most 180 deg/],
    ['a number in a unit written as text', edit('wave.clip.dna.yaml', 'angle: 90', 'angle: 90deg'), /must be a number in deg, not "90deg"/],
    ['a list longer than its max', edit('clip.kind.dna.yaml', 'max: 4', 'max: 1'), /markers: at most 1 item$/],
    ['a unit on a text', edit('rig.kind.dna.yaml', 'id: id*', 'id: {type: id, unit: deg}'), /unit is for a number or an integer/],
    ['a unit that is not a short word', edit('clip.kind.dna.yaml', 'unit: deg', 'unit: "deg (0-180)"'), /unit "deg \(0-180\)" is a short word/],
    ['an enum whose meanings are not texts', edit('clip.kind.dna.yaml', 'heavy: carries the weight', 'heavy: [1, 2]'), /each value of the enum means a text/],
  ]
  for (const [what, s, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => want.test(e.msg) && e.line > 1), `${what} is refused with its line`, JSON.stringify(errors))
  }
  checkPack(src) // the fixtures' own declarations again, after the cases redeclared them
  const out = mkdtempSync(join(tmpdir(), 'dna-refs-'))
  const page = run(join(dir, 'wave.clip.dna.yaml'), '--out', out)
  const html = existsSync(join(out, 'wave.clip.html')) ? readFileSync(join(out, 'wave.clip.html'), 'utf8') : ''
  ok(page.status === 0 && /90 <span class="dna-mut">deg<\/span>/.test(html) && /heavy <span class="dna-mut">— carries the weight<\/span>/.test(html), 'the page shows a number with its unit (90 deg) and an enum value with its meaning', page.stdout)
}

// the importer from JSON, with its round trip
{
  const imp = join(here, '../fixtures/import-json')
  const out = mkdtempSync(join(tmpdir(), 'dna-import-'))
  const r = run(join(imp, 'products.json'), join(imp, 'service-desk.json'), '--import', '--out', out)
  const same = (r.stdout.match(/round trip .*✓ the same data/g) || []).length
  ok(r.status === 0 && same === 2, `any JSON → its Kind and its data → JSON, the same data (${same}/2)`, r.stdout)
  ok(/key: id/.test(readFileSync(join(out, 'products.kind.dna.yaml'), 'utf8')) && /type: map/.test(readFileSync(join(out, 'service-desk.kind.dna.yaml'), 'utf8')), 'it infers a list\'s key and a map (queues by name)')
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
      ok(r && r[0] === 2 && r[1] === 4 && r[2] === 1 && /^id: r2 · risk: The migration loses data/.test(r[3]) && r[4] === true, `DNA.present: 4 slides (the whole Table, then a row each), → → lights the 2nd row and tells it, Esc closes (${JSON.stringify(r)})`)
    } finally { for (const f of [off, flag, pres]) rmSync(f, { force: true }) }
  }
  const s = slides([{ title: 'Risks', text: readFileSync(join(skill, 'examples/risks.table.dna.yaml'), 'utf8') }])
  ok(s.length === 4 && s[0].title === 'Risks' && !s[0].lit && s[1].lit[0] === '.dna-rows tbody tr' && s[3].at.join('/') === '3/3', 'DNA.slides: the drawing, then one slide per row, each with what to light')
}

// until 3.0.0: the games' parts, moved to the keepforge plugin, still answer here — with a word that they moved
{
  use(keepforge)
  const pack = run(join(here, '../fixtures/pack'), '--check')
  ok(pack.status === 0 && MOVED.test(pack.stdout), 'a game pack (github.com/ruinosus/keepforge/v1) still checks, and says it moved', pack.stdout)
  const inv = join(here, '../fixtures/inventory')
  const found = run(inv, '--find', 'fishing')
  ok(found.status === 0 && MOVED.test(found.stdout) && /2 mechanics with «fishing»/.test(found.stdout), '--find still finds the games\' mechanics, and says it moved', found.stdout)
  const cli = join(repo, 'npm/dna/cli.mjs')
  spawnSync(process.execPath, [join(repo, 'dev/dna/tools/pack.mjs')], { encoding: 'utf8' })
  const out = mkdtempSync(join(tmpdir(), 'dna-matrix-'))
  const mx = spawnSync(process.execPath, [cli, 'matrix', inv, '--out', out], { encoding: 'utf8' })
  ok(mx.status === 0 && MOVED.test(mx.stdout) && existsSync(join(out, 'coverage-matrix.html')), 'npx @ruinosus/dna matrix still draws the matrix, and says it moved', mx.stdout + mx.stderr)
  const bad = check(readFileSync(join(here, '../fixtures/pack/quests.quest.dna.yaml'), 'utf8').replace('goal: fish', 'goal: swim'))
  ok(bad.errors.some((e) => /"swim" is not one of/.test(e.msg)), 'a game file is still refused where it breaks')
}

// 2.13.0 — DNA's names are English: a file with the old ones is refused with the hint; dna migrate-names rewrites them
{
  const old = join(here, '../fixtures/old-names')
  const src = readdirSync(old).filter((f) => f.endsWith('.yaml')).map((f) => ({ file: f, text: readFileSync(join(old, f), 'utf8') }))
  const refused = checkPack(src).errors
  ok(refused.some((e) => e.file === 'bau.tabela.dna.yaml' && /kind "Tabela" is now Table: run dna migrate-names/.test(e.msg)) && refused.some((e) => e.file === 'item.kind.dna.yaml' && /old names \(before 2\.13\.0\): run dna migrate-names/.test(e.msg)), 'a file with an old name is refused with the hint «run dna migrate-names»', JSON.stringify(refused))
  const tmp = mkdtempSync(join(tmpdir(), 'dna-migrate-'))
  cpSync(old, tmp, { recursive: true })
  const cli = join(repo, 'npm/dna/cli.mjs')
  const m = spawnSync(process.execPath, [cli, 'migrate-names', tmp], { encoding: 'utf8' })
  ok(m.status === 0 && /4 of 6 files rewritten, 1 renamed/.test(m.stdout) && existsSync(join(tmp, 'bau.table.dna.yaml')), `npx @ruinosus/dna migrate-names <folder> rewrites the old names and the file names (${m.stdout.trim().split('\n').pop()})`, m.stdout + m.stderr)
  const again = spawnSync(process.execPath, [cli, 'migrate-names', tmp], { encoding: 'utf8' })
  ok(/0 of 6 files rewritten, 0 renamed \(already in English\)/.test(again.stdout), 'and a second run changes nothing (idempotent)', again.stdout)
  const clean = run(tmp, '--check')
  const kind = readFileSync(join(tmp, 'item.kind.dna.yaml'), 'utf8')
  ok(clean.status === 0 && /^# A squad declares/m.test(kind) && /  fields:\n/.test(kind) && /export: \{root: itens\}/.test(kind), 'what it writes checks clean, comments and layout kept (a declared Kind: fields, export; a Table: columns, rows)', clean.stdout + kind)
  const exp = run(tmp, '--export', '--out', tmp)
  const bau = existsSync(join(tmp, 'bau.json')) ? JSON.parse(readFileSync(join(tmp, 'bau.json'), 'utf8')) : null
  ok(exp.status === 0 && bau?.garantia === 8 && bau?.rows?.length === 3, 'and exports as before, the Table\'s rows under rows', exp.stdout + JSON.stringify(bau))
  const neutral = migrate('apiVersion: github.com/x/v1\nkind: Item\nmetadata:\n  name: a\nspec:\n  title: A\n  tint: {$cor: [1, 2, 3]}  # a color\n  at: {$vetor3: [0, 1, 0]}\n')
  ok(neutral.changed && neutral.text.includes('  tint: {$color: [1, 2, 3]}  # a color\n') && /\$vector3/.test(neutral.text) && !migrate(neutral.text).changed, 'the neutral values too ($cor → $color), anywhere in a file, its comment kept', neutral.text)
}

// 2.14.0 — a Table points at another Table's rows, and at the code: an inCode column's values are in the code's files
{
  const dir = join(here, '../fixtures/code'), root = ['--root', `shop=${join(dir, 'repo-shop')}`]
  const src = readdirSync(dir).filter((f) => f.endsWith('.dna.yaml')).map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }))
  const read = (r, f) => (r === 'shop' && existsSync(join(dir, 'repo-shop', f)) ? readFileSync(join(dir, 'repo-shop', f), 'utf8') : undefined)
  const clean = run(dir, '--check', ...root)
  ok(clean.status === 0 && /2 files \(Table\)/.test(clean.stdout), 'a Table of flags found in the code and a Table that points at its rows check clean, with the code\'s root', clean.stdout)
  const edit = (file, from, to) => src.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const ghost = checkPack(edit('flags.table.dna.yaml', '{id: darkMode,', '{id: lightMode,'), { read }).errors
  ok(ghost.some((e) => e.file === 'flags.table.dna.yaml' && /"lightMode": not in src\/flags\.js \(shop's code\)/.test(e.msg) && e.line > 1) && ghost.some((e) => e.file === 'rollout.table.dna.yaml' && /"darkMode": not one of the rows of flags/.test(e.msg)), 'a flag not in the code is refused on its line, and so is a row that points at a flag no longer there', JSON.stringify(ghost))
  ok(!checkPack(edit('flags.table.dna.yaml', '{id: darkMode,', '{id: lightMode,')).errors.some((e) => /shop's code/.test(e.msg)), 'without the code\'s root, the code is not read (nothing is refused for it)')
  const prop = checkPack(edit('flags.table.dna.yaml', '{id: oneClickPay, owner: Ana, proposed: true}', '{id: oneClickPay, owner: Ana}'), { read }).errors
  ok(prop.some((e) => /"oneClickPay": not in src\/flags\.js/.test(e.msg)) && !checkPack(src, { read }).errors.length, 'a row marked proposed: true is not looked for in the code (it is not there yet); without the mark it is refused', JSON.stringify(prop))
  ok(check(src[0].text.replace(/\n  code: .*\n/, '\n')).errors.some((e) => /id is inCode: say where the code is/.test(e.msg)), 'an inCode column with no code: {root, files} is told')
  // a Kind of several words: its file name may put a hyphen between them (and the checker suggests it)
  const kind = 'apiVersion: github.com/ruinosus/dna/v1\nkind: Kind\nmetadata:\n  name: risk-review\nspec:\n  title: A risk review\n  name: RiskReview\n  owner: github.com/example/team/v1\n  fields: {verdict: text*}\n'
  const data = 'apiVersion: github.com/example/team/v1\nkind: RiskReview\nmetadata:\n  name: q4\nspec:\n  title: Q4\n  verdict: fine\n'
  const two = (file) => checkPack([{ file: 'risk-review.kind.dna.yaml', text: kind }, { file, text: data }]).errors
  ok(!two('q4.risk-review.dna.yaml').length && !two('q4.riskreview.dna.yaml').length && two('q4.risk.dna.yaml').some((e) => /it is q4\.risk-review\.dna\.yaml/.test(e.msg)), 'a Kind of several words names its files with a hyphen between them (q4.risk-review.dna.yaml; the joined form still reads)')
}

// 2.16.0 — a Table exported as a map of scalars or a nested map; what the export says of its fields reaches the target
{
  const T = (rows, exp, cols) => `apiVersion: github.com/ruinosus/dna/v1\nkind: Table\nmetadata:\n  name: t\nspec:\n  title: T\n  columns: ${cols}\n  rows: ${rows}\n  export: ${exp}\n`
  const flags = exportDoc(T('[{key: darkMode, value: true}, {key: newCheckout, value: false}]', '{as: map, keys: [key], value: value}', '{key: id*, value: boolean*}'), { target: 'json' })
  ok(flags.ok && JSON.stringify(flags.data) === '{"darkMode":true,"newCheckout":false}', 'a Table exported as a map of scalars (keys: [key], value: value): {darkMode: true, …}', JSON.stringify(flags.data ?? flags.errors))
  const texts = exportDoc(T('[{lang: pt, key: hi, text: oi}, {lang: en, key: hi, text: hello}, {lang: pt, key: bye, text: tchau}]', '{as: map, keys: [lang, key], value: text}', '{lang: text*, key: text*, text: text*}'), { target: 'json' })
  ok(texts.ok && JSON.stringify(texts.data) === '{"pt":{"hi":"oi","bye":"tchau"},"en":{"hi":"hello"}}', 'and as a nested map (keys: [lang, key], value: text): {pt: {hi: oi}, en: {hi: hello}}', JSON.stringify(texts.data ?? texts.errors))
  ok(check(T('[{lang: pt, key: hi, text: oi}, {lang: pt, key: hi, text: ola}]', '{as: map, keys: [lang, key], value: text}', '{lang: text*, key: text*, text: text*}')).errors.some((e) => /lang \+ key \["pt","hi"\] is there twice/.test(e.msg)), 'two rows filed under the same keys are refused')
  ok(check(T('[{key: a, value: true}]', '{as: list, value: value}', '{key: id*, value: boolean*}')).errors.some((e) => /keys and value are for as: map/.test(e.msg)), 'keys and value without as: map are told')
  registerTarget({ name: 'notes-echo', serialize: (data, o) => JSON.stringify(o.notes ?? null) })
  const echo = exportDoc(T('[{key: a, value: true}]', '{as: map, keys: [key], value: value, comments: {a: the a flag}, types: {a: boolean}}', '{key: id*, value: boolean*}'), { target: 'notes-echo' })
  ok(echo.ok && echo.text === '{"comments":{"a":"the a flag"},"types":{"a":"boolean"}}', 'the export\'s comments and types reach the target (notes), for it to write if it can', echo.text)
  const named = exportDoc(T('[{key: a, value: true}]', '{as: map, keys: [key], value: value, header: The flags, order: alpha, name: Flags}', '{key: id*, value: boolean*}'), { target: 'notes-echo' })
  ok(named.ok && /"header":"The flags","order":"alpha","name":"Flags"/.test(named.text), 'and its header, order and name (2.17.0)', named.text)
}

// 2.19.0 — Method (how to make something with a tool), no secret in any file, a Kind's JSON Schema, a whole package
{
  const file = join(here, '../fixtures/method/meeting-notes.method.dna.yaml'), text = readFileSync(file, 'utf8')
  const r = run(file, '--check')
  ok(r.status === 0 && /Method meeting-notes/.test(r.stdout), 'a Method checks clean (tool, steps, cost with its cap, the key by its name, the license and who confirmed it)', r.stdout)
  const cases = [
    ['a method that costs money with no total cap', text.replace('      total: 2\n', ''), /costs money needs a total cap/],
    ['a script that does not travel and is not said', text.replace(/ {2}notIncluded:\n.*\n/, ''), /notes\.py does not travel: say so in notIncluded/],
    ['a key written in a method', text.replace('permissions: transcription', 'permissions: "sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz123456"'), /looks like a key or a token/],
  ]
  for (const [what, t, want] of cases) ok(check(t, { file: 'meeting-notes.method.dna.yaml' }).errors.some((e) => want.test(e.msg) && e.line > 1), `${what} is refused on its line`, JSON.stringify(check(t, { file: 'meeting-notes.method.dna.yaml' }).errors))
  // no Kind holds a key; a git commit's id is not one
  const T = (cell) => `apiVersion: github.com/ruinosus/dna/v1\nkind: Table\nmetadata:\n  name: t\nspec:\n  title: T\n  columns: {id: id*, note: text}\n  rows:\n    - {id: a, note: "${cell}"}\n`
  ok(check(T('Bearer abcdefghijklmnopqrstuvwxyz0123')).errors.some((e) => /looks like a key or a token/.test(e.msg) && e.line === 9) && check(T('ghp_abcdefghijklmnopqrstuvwxyz0123456789')).errors.length === 1, 'a token in any Kind\'s file (a Table\'s cell) is refused on its line')
  ok(!check(T('fixed in 2a79544b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f')).errors.length, 'and a git commit id (a long hexadecimal) is not taken for one')
  // a Kind's JSON Schema, from the core and the command (a declared Kind too)
  const sch = run('--schema', 'Method')
  const js = JSON.parse(sch.stdout || '{}')
  ok(sch.status === 0 && js.$id === 'github.com/ruinosus/dna/v1/Method' && js.properties.kind.const === 'Method' && js.properties.spec.required.includes('cost'), 'build.mjs --schema Method prints the Kind\'s JSON Schema (the whole file: apiVersion, kind, metadata, spec)', sch.stdout.slice(0, 200) + sch.stderr)
  const dec = run('--schema', 'Decision', join(skill, 'examples'))
  ok(dec.status === 0 && JSON.parse(dec.stdout).properties.apiVersion.const === 'github.com/example/team/v1', 'and of a Kind a folder declares (--schema Decision <folder>)', dec.stdout.slice(0, 200) + dec.stderr)
  // the npm package carries every module its index imports (0.6.0–0.11.0 shipped without migrate.mjs)
  const pack = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: join(repo, 'npm/dna-render'), encoding: 'utf8' })
  const shipped = new Set(JSON.parse(pack.stdout || '[{"files":[]}]')[0].files.map((x) => x.path))
  const missing = [...shipped].filter((p) => p.endsWith('.mjs')).flatMap((p) => [...readFileSync(join(repo, 'npm/dna-render', p), 'utf8').matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1])).filter((p) => !shipped.has(p))
  ok(pack.status === 0 && shipped.has('index.mjs') && !missing.length, `the npm package @ruinosus/dna-render carries every module it imports${missing.length ? ` — missing: ${missing.join(', ')}` : ''}`)
}

// 2.20.0 — WorkItem: a piece of work with a state, its links across the pack and the way its status moved
{
  const dir = join(here, '../fixtures/work')
  const src = readdirSync(dir).filter((f) => f.endsWith('.dna.yaml')).map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }))
  const clean = run(dir, '--check')
  ok(clean.status === 0 && /3 files \(WorkItem\)/.test(clean.stdout), 'three work items (a ticket being fixed, a story it blocks, a duplicate closed) check clean as a pack', clean.stdout)
  const edit = (file, from, to) => src.map((s) => (s.file === file ? { ...s, text: s.text.replace(from, to) } : s))
  const cases = [
    ['a blocks loop across items', edit('monthly-report.workitem.dna.yaml', '    - {rel: blockedBy, to: export-crash}', '    - {rel: blockedBy, to: export-crash}\n    - {rel: blocks, to: export-crash}'), 'monthly-report.workitem.dna.yaml', /monthly-report blocks export-crash, and export-crash already blocks monthly-report \(a loop\)/],
    ['a link to an item not in the pack', edit('export-spaces.workitem.dna.yaml', '{rel: dup, to: export-crash}', '{rel: dup, to: export-crash-2}'), 'export-spaces.workitem.dna.yaml', /"export-crash-2": no WorkItem has this name/],
    ['a duplicate still open', edit('export-spaces.workitem.dna.yaml', 'status: dropped', 'status: new'), 'export-spaces.workitem.dna.yaml', /a duplicate of export-crash: its status is dropped \(or done\), not new/],
    ['a move the history cannot make', edit('export-crash.workitem.dna.yaml', '{status: ready, when: "2026-12-02"}', '{status: done, when: "2026-12-02"}'), 'export-crash.workitem.dna.yaml', /new → done is not a move/],
    ['a history that ends elsewhere than the status', edit('export-crash.workitem.dna.yaml', 'status: doing\n  from', 'status: blocked\n  from'), 'export-crash.workitem.dna.yaml', /the history ends at doing, but the status is blocked/],
    ['done with a criterion not met', edit('export-crash.workitem.dna.yaml', 'status: doing\n  from', 'status: done\n  from'), 'export-crash.workitem.dna.yaml', /done, but this criterion is not met/],
    ['a ticket with no evidence', edit('export-spaces.workitem.dna.yaml', '  evidence:\n    - the same error line as export-crash\n', ''), 'export-spaces.workitem.dna.yaml', /a ticket needs evidence/],
  ]
  for (const [what, s, file, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => e.file === file && want.test(e.msg) && e.line > 1), `${what} is refused on its file and line`, JSON.stringify(errors))
  }
  ok(!checkPack(edit('monthly-report.workitem.dna.yaml', '{rel: blockedBy, to: export-crash}', '{rel: blockedBy, to: "https://example.com/issues/7"}')).errors.some((e) => /no WorkItem/.test(e.msg)), 'a link outside the pack (a URL, #123) is not looked for in it')
}

// 2.21.0 — --with <folder>: another team's files, read so the pack's references find them, their errors not reported
{
  const mine = join(here, '../fixtures/with/mine'), work = join(here, '../fixtures/work'), theirs = join(here, '../fixtures/with/theirs')
  const alone = run(mine, '--check')
  ok(alone.status === 1 && /"export-crash": no WorkItem has this name/.test(alone.stdout), 'alone, a folder whose item points at another folder\'s is refused', alone.stdout)
  const both = run(mine, '--check', '--with', work, '--with', theirs)
  ok(both.status === 0 && /1 file \(WorkItem\)/.test(both.stdout) && /against 3 of .*\(read, not checked\)/.test(both.stdout) && !/half-written/.test(both.stdout), 'with --with, the reference finds the other folder\'s item, and that folder\'s refused file is not reported', both.stdout)
  const own = run(theirs, '--check', '--with', work)
  ok(own.status === 1 && /half-written.*a ticket needs evidence/.test(own.stdout), 'the folder being checked is still checked in full', own.stdout)
  const none = run(mine, '--check', '--with', join(here, '../fixtures/nowhere'))
  ok(none.status === 1 && /--with .*nowhere: no such folder/.test(none.stderr), 'a --with folder that is not there is said', none.stderr)
}

// 2.22.0 — Tale: a tale told in scenes (the example is the tale skill's); not a user story
{
  const file = 'three-islands.tale.dna.yaml'
  const dir = join(repo, 'skills/tale/examples/beach')
  const text = readFileSync(join(dir, file), 'utf8')
  const clean = run(dir, '--check')
  ok(clean.status === 0 && /1 files? \(Tale\)/.test(clean.stdout), "the tale skill's example checks clean as a Tale", clean.stdout)
  const edit = (from, to) => [{ file, text: text.replace(from, to) }]
  const cases = [
    ['a line by someone not in the cast', edit('by: fisher', 'by: ghost'), /"ghost" is not in the cast \(or narrator\)/],
    ['a character not in the cast', edit('{cast: child,', '{cast: ghost,'), /"ghost" is not in the cast/],
    ["a line outside the scene's duration", edit('at: 3.5, voice', 'at: 9, voice'), /at 9 is not inside the scene's duration \(7\)/],
    ['a scene id twice', edit('id: lighthouse', 'id: beach'), /scene id twice: beach/],
    ['a cast id twice', edit('id: child', 'id: fisher'), /cast id twice: fisher/],
    ['a next that is no scene', edit('id: beach\n', 'id: beach\n      next: nowhere\n'), /"nowhere" is not a scene of this tale/],
    ['a palette color that is no hex color', edit('"#f2e3bc", "#7fc8c2"', '"red", "#7fc8c2"'), /pattern|match|palette/i],
  ]
  for (const [what, s, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => want.test(e.msg) && e.line > 1), `${what} is refused on its line`, JSON.stringify(errors))
  }
  ok(checkPack(edit('kind: Tale', 'kind: Story')).errors.length > 0, 'the old name, Story, is not a Kind of the core')
}

// 2.23.0 — Codex: a project book, generated (the example is the codex skill's); every statement sealed
{
  const dir = join(repo, 'skills/codex/examples/harbor')
  const file = 'harbor.codex.dna.yaml'
  const text = readFileSync(join(dir, file), 'utf8')
  const clean = run(dir, '--check')
  ok(clean.status === 0 && /Codex/.test(clean.stdout), "the codex skill's example checks clean as a pack (a Codex, its Gdd and its Tale)", clean.stdout)
  const edit = (from, to) => [{ file, text: text.replace(from, to) }]
  const cases = [
    ['a claim without its seal', edit('seal: planned}', '}'), /seal/],
    ['exists without a proof', edit(', proof: "seen on a phone, 2026-12-06, build 0.3.0"', ''), /`exists` says it was seen working/],
    ['the cover hidden', edit('hide: [money]', 'hide: [cover]'), /the cover stays/],
    ['a capture without date and version', edit('label: capture, date: "2026-12-06", version: "0.3.0"', 'label: capture'), /a capture says its date and its version/],
    ['a claim for a hidden section', edit('{section: vision,', '{section: money,'), /which is hidden/],
    ['a sheet picture that is not in images', edit('image: images/capture-home.png}', 'image: images/nowhere.png}'), /is not in `images`/],
    ['a source of the wrong Kind', edit('gdd: Gdd/harbor', 'gdd: Tale/harbor-evening'), /gdd is a Gdd: "Tale\/harbor-evening" is a Tale/],
  ]
  for (const [what, s, want] of cases) {
    const { errors } = checkPack(s)
    ok(errors.some((e) => want.test(e.msg) && e.line > 1), `${what} is refused on its line`, JSON.stringify(errors))
  }
  const gdd = { file: 'harbor.gdd.dna.yaml', text: readFileSync(join(dir, 'harbor.gdd.dna.yaml'), 'utf8') }
  const tale = { file: 'harbor-evening.tale.dna.yaml', text: readFileSync(join(dir, 'harbor-evening.tale.dna.yaml'), 'utf8') }
  ok(checkPack([{ file, text }, gdd, tale]).errors.filter((e) => e.file === file).length === 0, 'a Codex whose Gdd is in the pack has no error')
  ok(checkPack([{ file, text: text.replace('gdd: Gdd/harbor', 'gdd: Gdd/nowhere') }, gdd, tale]).errors.some((e) => e.file === file && /no Gdd has this name/.test(e.msg) && e.line > 1), 'a Gdd that is not in the pack is refused on its line')
}

if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ dna-notation holds')
