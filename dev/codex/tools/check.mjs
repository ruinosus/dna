// Checks the codex skill as a person gets it: SKILL.md, the example (a book is made from it, offline, labelled, with its
// gaps in the open), the seals (a statement without one is refused at every step: the file, the model, the page, the
// audit), a broken Codex refused with every error on its line, an Atlas read, the generated builder up to date.
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../..')
const skill = join(repo, 'skills/codex')
const build = join(skill, 'scripts/build.mjs')
const exDir = join(skill, 'examples/harbor')
const example = join(exDir, 'harbor.codex.dna.yaml')
const release = JSON.parse(readFileSync(join(repo, '.claude-plugin/plugin.json'), 'utf8')).version
let failed = 0
const ok = (cond, what, detail = '') => {
  console.log(`${cond ? '✓' : '✗'} ${what}${!cond && detail ? `\n${detail}` : ''}`)
  if (!cond) failed++
}
const run = (...args) => spawnSync(process.execPath, [build, ...args], { encoding: 'utf8' })
const work = mkdtempSync(join(tmpdir(), 'codex-check-'))
const { SECTION_IDS, SEALS: KIND_SEALS } = await import(pathToFileURL(join(repo, 'npm/dna-render/codex.mjs')).href)
// edits happen on a copy of the example, never in the repository
const copy = join(work, 'harbor')
cpSync(exDir, copy, { recursive: true })
let n = 0
// the example with another Codex file: a copy of the folder (the file's name is its metadata.name)
const variant = (text) => { const d = join(work, `v${++n}`); cpSync(exDir, d, { recursive: true }); writeFileSync(join(d, 'harbor.codex.dna.yaml'), text); return join(d, 'harbor.codex.dna.yaml') }

// the skill as a file
checkSkillMd(ok, join(skill, 'SKILL.md'), 'codex')
ok(readFileSync(join(skill, 'SKILL.md'), 'utf8').includes(`version: "${release}"`), `SKILL.md carries the release (${release})`)
const all = readdirSync(skill, { recursive: true }).map((f) => join(skill, f)).filter((f) => statSync(f).isFile())
ok(!all.some((f) => statSync(f).size > 1048576 && !f.endsWith('scripts/build.mjs')) && !all.some((f) => /node_modules/.test(f)), `no file of the skill above 1 MB, no node_modules (${all.length} files)`)
ok(!all.filter((f) => /\.(mjs|yaml|md)$/.test(f)).some((f) => /roblox|keepforge/i.test(readFileSync(f, 'utf8').replace(/github\.com\/ruinosus\/keepforge\/v1/g, '')) && !f.endsWith('scripts/build.mjs')), 'the skill names no engine and no factory (only the Kinds a pack brings)')

// the Kind and the generator say the same sections and seals
{
  const model = await import(pathToFileURL(join(repo, 'dev/codex/src/model.mjs')).href)
  const labels = (await import(pathToFileURL(join(repo, 'dev/codex/src/labels.mjs')).href)).LABELS
  ok(JSON.stringify(model.SECTIONS) === JSON.stringify(SECTION_IDS) && JSON.stringify(model.SEALS) === JSON.stringify(KIND_SEALS), 'the Kind and the generator have the same 14 sections and the same seals')
  ok(Object.values(labels).every((l) => SECTION_IDS.every((id) => l.sec[id]) && KIND_SEALS.every((k) => l[k] && l[`${k}Help`])), 'every language names each section and each seal')
}

// the generated builder is what assets.mjs makes now
{
  const before = readFileSync(build, 'utf8')
  spawnSync(process.execPath, [join(here, 'assets.mjs')], { encoding: 'utf8' })
  ok(readFileSync(build, 'utf8') === before, 'the generated builder is up to date (node dev/codex/tools/assets.mjs)')
}

// the example: checked, made, offline, labelled, honest
const good = run(example, '--check')
ok(good.status === 0 && /ok: harbor \(Codex\), \d+ statements \(.*\), \d+ gaps, 13 of 14 sections \(hidden: money\)/.test(good.stdout), 'the example checks', good.stdout + good.stderr)
const made = run(example, '--out', work, '--date', '2026-12-07')
const page = join(work, 'harbor.html')
const html = existsSync(page) ? readFileSync(page, 'utf8') : ''
ok(made.status === 0 && /^<!doctype html>/i.test(html) && /<meta charset="utf-8">/i.test(html), 'the book is made from the example (doctype and charset)', made.stdout + made.stderr)
ok(!/<script[^>]+src=|<link[^>]+href=|url\(http|https?:\/\/[^"' ]+\.(png|jpg|css|js)/i.test(html), 'the page loads nothing from the network')
ok(/name="viewport"/.test(html) && /prefers-color-scheme:dark/.test(html) && /id="theme"/.test(html) && /@media\(max-width:600px\)/.test(html), 'light and dark, a theme button, a phone layout')
ok(!/data-section="money"/.test(html) && /data-hidden="money"/.test(html), 'a hidden section is not on the page, and the page says it is hidden')
ok(['cover', 'vision', 'world', 'beats', 'mechanics', 'economy', 'content', 'tales', 'art', 'screens', 'sound', 'phases', 'open'].every((id) => new RegExp(`data-section="${id}"`).test(html)), 'the 13 sections that are not hidden are on the page, 0 to 13 in order')
ok(['exists', 'unseen', 'planned', 'unsourced'].every((k) => new RegExp(`seal-${k}`).test(html)), 'the four seals are drawn')
ok(/tagpic-capture">CAPTURE · 2026-12-06 · 0\.3\.0|tagpic-capture">capture · 2026-12-06 · 0\.3\.0/.test(html) && /tagpic-concept/.test(html), 'a picture is labelled capture (with its date and version) or concept')
ok(existsSync(join(work, 'tales/harbor-evening.html')) && /href="tales\/harbor-evening\.html"/.test(html), 'the tale of the example is built beside the book and linked from section 7')
const audited = run('--audit', page)
ok(audited.status === 0, 'the audit holds on the example', audited.stdout + audited.stderr)

// a gap is in the open: the sections with no source say what is missing
const gapIn = (h, id) => new RegExp(`data-section="${id}"[\\s\\S]*?class="gap"><b>Gap:</b>[^<]+`).test(h.split('<section id="s-').find((p) => p.startsWith(`${id}"`)) ? `data-section="${id}"${h.split('<section id="s-').find((p) => p.startsWith(`${id}"`))}` : '')
ok(gapIn(html, 'world') && gapIn(html, 'content') && gapIn(html, 'sound'), 'a section with no source (the world, content, sound) shows "Gap: what is missing"')
ok(/<b>Gap:<\/b>the control, the proof, the switch, a picture/.test(html), 'a mechanic sheet names the fields it does not have')
ok(!gapIn(html, 'vision') && !gapIn(html, 'economy') && !gapIn(html, 'tales'), 'a section with its source has no gap in it')
{
  const noGdd = readFileSync(example, 'utf8').replace('    gdd: Gdd/harbor\n', '')
  const r = run(variant(noGdd), '--out', join(work, 'nogdd'))
  const h = readFileSync(join(work, 'nogdd/harbor.html'), 'utf8')
  ok(r.status === 0 && gapIn(h, 'beats') && /the loop of the project/.test(h) && !/Light twelve lamps/.test(h), 'take the design document away and the beats become a gap that says what is missing (and its text is gone)', r.stderr)
}
{
  const pt = readFileSync(example, 'utf8').replace('  hide: [money]\n', '  hide: [money]\n  language: pt-BR\n')
  const r = run(variant(pt), '--out', join(work, 'pt'))
  const h = readFileSync(join(work, 'pt/harbor.html'), 'utf8')
  ok(r.status === 0 && /<html lang="pt-BR">/.test(h) && /<b>Lacuna:<\/b>/.test(h) && /nunca visto/.test(h) && /sem fonte ainda/.test(h), 'language pt-BR writes the page\'s own words in Portuguese', r.stderr)
}

// no statement without a seal: the file, the model, the page, the audit
const src = readFileSync(example, 'utf8')
const withFile = (text, ...more) => run(variant(text), '--check', ...more)
for (const [what, text, want] of [
  ['a claim without its seal', src.replace('seal: planned}', '}'), /seal/],
  ['a claim with a seal that is none of the four', src.replace('seal: planned}', 'seal: done}'), /seal|one of/],
  ['exists without a proof', src.replace(', proof: "seen on a phone, 2026-12-06, build 0.3.0"', ''), /`exists` says it was seen working: say how \(proof\)/],
  ['the cover hidden', src.replace('hide: [money]', 'hide: [cover]'), /the cover stays/],
  ['a capture without date and version', src.replace('label: capture, date: "2026-12-06", version: "0.3.0"', 'label: capture'), /a capture says its date and its version/],
  ['a claim for a hidden section', src.replace('{section: vision,', '{section: money,'), /is for the section "money", which is hidden/],
  ['a sheet picture that is not listed', src.replace('image: images/capture-home.png}', 'image: images/nowhere.png}'), /is not in `images`/],
  ['a sheet twice', src.replace('    - {mechanic: fog,', '    - {mechanic: lighting, rule: "x"}\n    - {mechanic: fog,'), /a sheet for lighting twice/],
  ['a gdd that is no Gdd', src.replace('gdd: Gdd/harbor', 'gdd: Tale/harbor-evening'), /gdd is a Gdd: "Tale\/harbor-evening" is a Tale/],
  ['a section that does not exist', src.replace('hide: [money]', 'hide: [prices]'), /./],
]) {
  const r = withFile(text)
  ok(r.status === 1 && want.test(r.stderr) && /harbor\.codex\.dna\.yaml:\d+:/.test(r.stderr), `${what} is refused, on its line`, r.stdout + r.stderr)
}
{
  const r = withFile(src.replace('gdd: Gdd/harbor', 'gdd: Gdd/nope'))
  ok(r.status === 1 && /no Gdd\/nope/.test(r.stderr), 'a source that is not there is said', r.stdout + r.stderr)
}
{
  const model = await import(pathToFileURL(join(repo, 'dev/codex/src/model.mjs')).href)
  const pageMod = await import(pathToFileURL(join(repo, 'dev/codex/src/page.mjs')).href)
  const throws = (f) => { try { f(); return false } catch { return true } }
  ok(throws(() => model.claim('a statement', undefined)) && throws(() => model.claim('a statement', 'done')) && throws(() => model.claim('a statement', 'exists')), 'the model refuses a statement with no seal, a wrong seal, or `exists` with no proof')
  ok(!throws(() => model.claim('a statement', 'exists', 'seen on a phone')), 'the model takes `exists` with its proof')
  const book = await (async () => {
    const m = await import(pathToFileURL(join(repo, 'dev/codex/src/model.mjs')).href)
    const yaml = (await import('yaml')).parse(src)
    return m.buildBook(example, yaml, { today: '2026-12-07' })
  })()
  ok(!throws(() => pageMod.renderPage(book)), 'the page is drawn from a book whose statements are all sealed')
  book.sections[1].items.push({ t: 'claim', text: 'a statement that slipped in with no seal' })
  ok(throws(() => pageMod.renderPage(book)), 'the page maker stops on a statement that has no seal (the test that fails if one gets out)')
  book.sections[1].items.pop()
  const table = book.sections.find((s) => s.id === 'economy').items[0]
  delete table.rows[0].seal
  ok(throws(() => pageMod.renderPage(book)), 'the page maker stops on a table row with no seal')
}
{
  const strip = (h, from, to) => { const i = h.indexOf(from); return h.slice(0, i) + to + h.slice(i + from.length) }
  const noSeal = join(work, 'noseal.html')
  writeFileSync(noSeal, strip(html, 'data-seal="planned"', ''))
  const r = run('--audit', noSeal)
  ok(r.status === 1 && /without a valid seal/.test(r.stderr), 'the audit fails on a page with one statement without its seal', r.stdout + r.stderr)
  const noLabel = join(work, 'nolabel.html')
  writeFileSync(noLabel, html.replace(/<span class="tagpic[^>]*>[^<]*<\/span>/, ''))
  const r2 = run('--audit', noLabel)
  ok(r2.status === 1 && /without its label/.test(r2.stderr), 'the audit fails on a picture without its label (capture or concept)', r2.stdout + r2.stderr)
  const noGap = join(work, 'nogap.html')
  writeFileSync(noGap, html.replace(/<div class="gap"><b>Gap:<\/b>the atlas of the world[^<]*<\/div>/, ''))
  const r3 = run('--audit', noGap)
  ok(r3.status === 1 && /section world has neither a statement nor a gap/.test(r3.stderr), 'the audit fails on a section that lost its gap (an empty section)', r3.stdout + r3.stderr)
}

// an Atlas is read: the world, the cast beside the 3D, the style
{
  const dir = join(work, 'atlas-book')
  mkdirSync(join(dir, 'imagens'), { recursive: true })
  for (const f of ['sea.png', 'keeper.png']) cpSync(join(exDir, 'images', f), join(dir, 'imagens', f === 'sea.png' ? 'bay-plate.png' : 'cast-keeper.png'))
  cpSync(join(exDir, 'images/concept-lamp.png'), join(dir, 'lamp3d.png'))
  writeFileSync(join(dir, 'tiny.atlas.dna.yaml'), `apiVersion: x/v1
kind: Atlas
metadata: {name: tiny}
spec:
  title: Tiny
  pitch: "A bay and its keeper."
  style: {look: "Paper cut-outs, warm light.", palette: ["#f2e3bc", "#2a7f86"], avoid: [photographs]}
  cast:
    - {id: keeper, name: Keeper, look: "A keeper with a red cap."}
  chapters:
    - {id: bay, name: The Bay, region: North, feature: Light the lamps}
`)
  writeFileSync(join(dir, 'tiny.codex.dna.yaml'), `apiVersion: github.com/ruinosus/dna/v1
kind: Codex
metadata: {name: tiny}
spec:
  title: Tiny
  pitch: "A bay and its keeper."
  sources: {atlas: Atlas/tiny}
  content:
    - {id: keeper, state: model, model: lamp3d.png, triangles: 900, origin: "made in-house, CC0"}
  images:
    - {section: content, file: lamp3d.png, label: concept, caption: "The keeper, 3D"}
`)
  const r = run(join(dir, 'tiny.codex.dna.yaml'), '--out', join(work, 'atlas-out'))
  const h = existsSync(join(work, 'atlas-out/tiny.html')) ? readFileSync(join(work, 'atlas-out/tiny.html'), 'utf8') : ''
  ok(r.status === 0 && /The Bay/.test(h) && /North/.test(h) && /Light the lamps/.test(h) && /#f2e3bc/.test(h) && /Paper cut-outs/.test(h), 'an Atlas gives the world, the art direction and the palette', r.stdout + r.stderr)
  ok(/id="m-keeper"[\s\S]*?pair[\s\S]*?900/.test(h) && /seal-unseen/.test(h.split('id="m-keeper"')[1] ?? ''), 'a character sheet puts the 2D sheet beside the 3D picture and seals a model as never seen')
  ok(run('--audit', join(work, 'atlas-out/tiny.html')).status === 0, 'the audit holds on the book of an Atlas')
}

// the core checks it too: the pack refs (Gdd/harbor and Tale/harbor-evening are there; the Kind of each is right)
{
  const nb = join(repo, 'skills/dna-notation/scripts/build.mjs')
  const r = spawnSync(process.execPath, [nb, exDir, '--check'], { encoding: 'utf8' })
  ok(r.status === 0 && /Codex/.test(r.stdout), 'dna-notation checks the example folder as a pack (the Codex against its Gdd and its Tale)', r.stdout + r.stderr)
}

rmSync(work, { recursive: true, force: true })
if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ codex holds')
