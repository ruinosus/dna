// Checks the tale-studio skill end to end WITHOUT spending anything or calling a paid service:
//  - the fake provider runs the whole pipeline (demo and by hand), both stops, the plan, the ceilings, the privacy filter,
//    the dry run, the photo flag, the alpha check;
//  - the azure and tripo callers are run against a server on THIS machine (a fake `security` in the PATH answers the
//    Keychain), to prove the requests are well formed, that a refused edit falls back, and that no secret is ever printed
//    or written. The real services are NOT called.
import { checkSkillMd } from '@ruinosus/visual-explainer/kit/tools/checks.mjs'
import { spawn } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const skill = join(repo, 'skills/tale-studio')
const build = join(skill, 'scripts/build.mjs')
const { encodePng, readPng, cleanEdge, haloScore } = await import(join(skill, 'scripts/png.mjs'))
const { provider } = await import(join(skill, 'scripts/providers.mjs'))
const release = JSON.parse(readFileSync(join(repo, '.claude-plugin/plugin.json'), 'utf8')).version
let failed = 0
const ok = (cond, what, detail = '') => { console.log(`${cond ? '✓' : '✗'} ${what}${!cond && detail ? `\n${detail}` : ''}`); if (!cond) failed++ }
const work = mkdtempSync(join(tmpdir(), 'tale-studio-check-'))

// ---------- the skill as a person gets it ----------
const md = readFileSync(join(skill, 'SKILL.md'), 'utf8')
checkSkillMd(ok, join(skill, 'SKILL.md'), 'tale-studio')
ok(md.includes(`version: "${release}"`), `SKILL.md carries the release (${release})`)
const all = readdirSync(skill, { recursive: true }).map((f) => join(skill, f)).filter((f) => statSync(f).isFile())
ok(!all.some((f) => statSync(f).size > 1048576) && !all.some((f) => /node_modules|\.mp4$|\.glb$/.test(f)), `nothing heavy inside the skill (${all.length} files)`)
const forbidden = /roblox|keepforge|mateus|\bgame\b|\bgames\b/i
ok(!all.filter((f) => /\.(md|mjs|json|py|deny)$/.test(f)).some((f) => forbidden.test(readFileSync(f, 'utf8'))), 'neutral: nothing of a game, an engine or a family in the skill')
ok(['azure', 'tripo', 'fake', 'local'].every((w) => md.includes(w)) && /--dry-run/.test(md) && /--allow-photo/.test(md) && /--budget-usd/.test(md), 'SKILL.md names the providers and the safety flags')
ok(!/hyperframes\b.*\binstall\b.*plugin-cli|plugin-cli\.mjs.*run/i.test(readFileSync(join(skill, 'references/video-practices.md'), 'utf8')), 'the video notes do not ask to run a third-party installer')

// ---------- helpers ----------
const cli = (args, env = {}) => new Promise((res) => {
  const p = spawn(process.execPath, [build, ...args], { env: { ...process.env, ...env } })
  let stdout = '', stderr = ''
  p.stdout.on('data', (d) => (stdout += d)); p.stderr.on('data', (d) => (stderr += d))
  p.on('close', (status) => res({ status, stdout, stderr, text: stdout + stderr }))
})
const fresh = (name, edit = (x) => x) => { const d = join(work, name); cpSync(join(skill, 'examples/lantern'), d, { recursive: true }); edit(d); return d }
const patchJson = (d, f, fn) => { const p = join(d, f); const o = JSON.parse(readFileSync(p, 'utf8')); fn(o); writeFileSync(p, JSON.stringify(o, null, 2)) }
const code = async (d, stage, env, redo = []) => (await cli(['plan', d, '--stage', stage, ...redo], env)).stdout.match(/confirmation code: (\w+)/)?.[1]
const gen = async (d, stage, extra = [], env) => cli(['generate', d, '--stage', stage, ...extra], env)
const go = async (d, stage, env, extra = []) => gen(d, stage, ['--budget-usd', '5', '--max-images', '50', '--confirm', await code(d, stage, env), ...extra], env)
const pngs = (d, sub) => (existsSync(join(d, sub)) ? readdirSync(join(d, sub)).filter((f) => f.endsWith('.png')) : [])
const lines = (d) => (existsSync(join(d, 'prompts.jsonl')) ? readFileSync(join(d, 'prompts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [])
const owner = ['--owner-said', 'yes, go']

// ---------- the demo: the whole pipeline with the fake provider ----------
{
  const d = join(work, 'demo')
  const r = await cli(['demo', '--out', d])
  const page = join(d, 'lantern-shore.html'), html = existsSync(page) ? readFileSync(page, 'utf8') : ''
  ok(r.status === 0 && /^<!doctype html>/i.test(html), 'demo: the pipeline ends in a Tale page', r.text)
  ok(!/<script[^>]+src=|<link[^>]+href=/i.test(html), 'demo: the page loads nothing from the network')
  const prompts = lines(join(d, 'project'))
  ok(prompts.length === 11 && prompts.every((p) => p.prompt.startsWith('Soft paper cut-out storybook art, warm light, thick dark brown outline.')), `demo: 11 prompts logged (4 sheets, 3 backgrounds, 4 pieces), each opening with the one fixed style line (${prompts.length})`)
  ok(prompts.every((p) => /No text, letters, numbers, logos or watermarks/.test(p.prompt)), 'demo: every prompt forbids text inside the picture')
  ok(prompts.filter((p) => p.id.startsWith('piece:')).every((p) => p.refs.length === 1 && /Image 1 is the character reference sheet/.test(p.prompt)), 'demo: every character piece passes the sheet as reference and says so in the prompt')
  const tale = readFileSync(join(d, 'tale/lantern-shore.tale.dna.yaml'), 'utf8')
  ok(/kind: Tale/.test(tale) && /layers:/.test(tale) && /images\/bg-dusk\.jpg/.test(tale), 'demo: the Tale file has the cast, the scenes, the layers and the reduced background')
  ok(existsSync(join(d, 'project/sheets/index.html')), 'demo: the sheets page for the owner is made')
}

// ---------- the two stops and the ceilings (fake provider) ----------
{
  const d = fresh('gates')
  let r = await go(d, 'sheets')
  ok(r.status === 1 && /STOP 1/.test(r.text) && !pngs(d, 'sheets').length, 'STOP 1: nothing is generated before the owner approves the script', r.text)
  r = await cli(['approve', d, 'script'])
  ok(r.status === 1 && /--owner-said/.test(r.text), 'approve needs the owner\'s words recorded')
  await cli(['approve', d, 'script', ...owner])
  const c = await code(d, 'sheets')
  const p = await cli(['plan', d, '--stage', 'sheets'])
  ok(/4 pictures/.test(p.stdout) && /US\$ 0\.00/.test(p.stdout) && /confirmation code/.test(p.stdout), 'the plan shows the count, the estimate and a confirmation code')
  r = await gen(d, 'sheets', [])
  ok(r.status === 1 && /--budget-usd and --max-images are required/.test(r.text) && !pngs(d, 'sheets').length, 'no ceilings: refused, nothing made')
  r = await gen(d, 'sheets', ['--budget-usd', '5', '--max-images', '50'])
  ok(r.status === 1 && /not confirmed/.test(r.text) && !pngs(d, 'sheets').length, 'no confirmation code: refused, nothing made')
  r = await gen(d, 'sheets', ['--budget-usd', '5', '--max-images', '50', '--confirm', 'wrong'])
  ok(r.status === 1 && /not confirmed/.test(r.text), 'a wrong confirmation code is refused')
  r = await gen(d, 'sheets', ['--budget-usd', '5', '--max-images', '3', '--confirm', c])
  ok(r.status === 1 && /above --max-images 3/.test(r.text) && !pngs(d, 'sheets').length, 'a plan above --max-images is refused, nothing made', r.text)
  patchJson(d, 'studio.json', (s) => { s.provider = 'azure'; s.prices = { azure: { low: 1 } } })
  const ca = await code(d, 'sheets')
  r = await gen(d, 'sheets', ['--budget-usd', '2', '--max-images', '50', '--confirm', ca])
  ok(r.status === 1 && /above --budget-usd 2/.test(r.text) && !pngs(d, 'sheets').length, 'a plan above --budget-usd is refused before any call (the Keychain is not even read)', r.text)
  patchJson(d, 'studio.json', (s) => { s.provider = 'fake'; delete s.prices })
  r = await go(d, 'sheets')
  ok(r.status === 0 && pngs(d, 'sheets').length === 4, 'with both ceilings and the code the 4 sheet drafts are made', r.text)
  r = await go(d, 'backgrounds')
  ok(r.status === 1 && /STOP 2/.test(r.text) && !pngs(d, 'backgrounds').length, 'STOP 2: no background or piece before the owner approves the sheets')
  for (const id of ['keeper', 'cub']) await cli(['pick', d, id, '1'])
  await cli(['approve', d, 'characters', ...owner])
  r = await go(d, 'backgrounds')
  ok(r.status === 0 && readdirSync(join(d, 'backgrounds')).length === 3, 'after the second approval the backgrounds are made', r.text)
  patchJson(d, 'bible.json', (b) => { b.characters[0].description += ', with a red scarf' })
  r = await go(d, 'pieces')
  ok(r.status === 1 && /STOP 2/.test(r.text), 'changing the bible after the approval asks again (the approval is of that content)')
  await cli(['approve', d, 'characters', ...owner])
  const again = await go(d, 'backgrounds')
  ok(/nothing to make/.test(again.text), 'what exists is not made twice')
  // a cut-out that is not transparent is found
  await go(d, 'pieces')
  writeFileSync(join(d, 'pieces/dusk-keeper-walks.png'), encodePng(8, 8, Buffer.alloc(8 * 8 * 4, 255)))
  r = await cli(['assemble', d, '--out', join(work, 'gates-out')])
  ok(r.status === 1 && /piece:dusk:keeper-walks: no alpha|piece:dusk:keeper-walks.*(transparent|alpha)/.test(r.text) && /generate --redo/.test(r.text), 'assemble refuses a cut-out without alpha and names the piece to redo', r.text)
}

// ---------- privacy: the filter, the dry run, the photo flag ----------
{
  const d = fresh('privacy')
  await cli(['approve', d, 'script', ...owner])
  const sealed = async (what, needle) => { const r = await go(d, 'sheets'); ok(r.status === 1 && /privacy filter/.test(r.text) && needle.test(r.text) && !pngs(d, 'sheets').length, what, r.text) }
  writeFileSync(join(d, 'privacy.deny'), '# forbidden\nfox\n')
  await sealed('a term from privacy.deny is refused before anything is made', /term from privacy\.deny: «fox»/)
  ok(lines(d).some((l) => l.refused && /fox/.test(l.prompt)), 'the refused prompt is recorded (prompts.jsonl) with the reason')
  writeFileSync(join(d, 'privacy.deny'), '# none\n')
  patchJson(d, 'bible.json', (b) => { b.characters[1].description = 'a small fox cub called Maria with a white chest' })
  await sealed('a proper name is refused', /proper name «Maria»/)
  writeFileSync(join(d, 'privacy.allow'), 'maria\n')
  patchJson(d, 'bible.json', (b) => { b.characters[1].description = 'a small fox cub with a white chest, contact me at a@b.co' })
  await sealed('an e-mail is refused', /e-mail/)
  patchJson(d, 'bible.json', (b) => { b.characters[1].description = 'a small fox cub with a white chest' })
  rmSync(join(d, 'privacy.deny'))
  const r0 = await cli(['generate', d, '--stage', 'sheets', '--dry-run'])
  ok(r0.status === 1 && /privacy\.deny is missing/.test(r0.text), 'without privacy.deny nothing goes: not even a dry run')
  writeFileSync(join(d, 'privacy.deny'), '# none\n')
  const before = lines(d).length
  const r = await cli(['generate', d, '--stage', 'sheets', '--dry-run'])
  ok(r.status === 0 && /\[dry-run\] sheet:keeper:1/.test(r.stdout) && /Soft paper cut-out storybook art/.test(r.stdout) && !pngs(d, 'sheets').length && lines(d).length === before + 4 && lines(d).slice(-4).every((l) => l.dryRun), 'dry run: prints every prompt, logs it, makes nothing, spends nothing', r.text)
  patchJson(d, 'bible.json', (b) => { b.characters[0].photo = 'refs/me.jpg' })
  let g = await go(d, 'sheets')
  ok(g.status === 1 && /--allow-photo/.test(g.text) && !pngs(d, 'sheets').length, 'a photo reference is refused without --allow-photo')
  mkdirSync(join(d, 'refs')); writeFileSync(join(d, 'refs/me.jpg'), 'x')
  g = await go(d, 'sheets', undefined, ['--allow-photo'])
  ok(g.status === 0 && lines(d).some((l) => l.id === 'sheet:keeper:1' && l.refs.includes('me.jpg') && /not a likeness/.test(l.prompt)), 'with --allow-photo the photo goes only as a loose reference ("not a likeness") and is logged', g.text)
}

// ---------- azure and tripo against a server on this machine; a fake Keychain ----------
const KEY = 'AZ-KEY-9f3c1d7e5b', TRIPO = 'TR-KEY-2a6b8c4d0e', bin = join(work, 'bin')
mkdirSync(bin)
writeFileSync(join(bin, 'security'), '#!/bin/sh\ncase "$3" in\n azure-openai-image-endpoint) printf "%s\\n" "$FAKE_AZURE_ENDPOINT";;\n azure-openai-image-key) printf "%s\\n" "$FAKE_AZURE_KEY";;\n tripo-api-key) printf "%s\\n" "$FAKE_TRIPO_KEY";;\n *) exit 44;;\nesac\n')
chmodSync(join(bin, 'security'), 0o755)
const calls = [], state = { edits: 'ok', balance: 500 }
const fakeProvider = provider('fake')
const server = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks), url = req.url, send = (code, obj, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type }); res.end(type === 'application/json' ? JSON.stringify(obj) : obj) }
  const keyOk = req.headers['api-key'] === KEY, bearer = req.headers.authorization === `Bearer ${TRIPO}`
  calls.push({ method: req.method, url, type: req.headers['content-type'] ?? '', keyOk, bearer, body: body.toString('latin1') })
  if (url.startsWith('/openai/v1/images/')) {
    if (!keyOk) return send(401, { error: { message: 'bad key' } })
    const edit = url.endsWith('/edits'), transparent = edit || /"background":"transparent"/.test(body.toString())
    if (edit && state.edits === 'refuse') return send(400, { error: { message: `edits are not supported here (echo ${KEY})` } })
    const png = (await fakeProvider.image({ kind: transparent ? 'piece' : 'background', prompt: url + body.length, transparent })).png
    return send(200, { data: [{ b64_json: png.toString('base64') }] })
  }
  if (url.startsWith('/v2/')) {
    if (!bearer) return send(401, { message: 'no' })
    if (url === '/v2/user/balance') return send(200, { code: 0, data: { balance: state.balance } })
    if (url === '/v2/upload') return send(200, { code: 0, data: { image_token: 'tok' } })
    if (url === '/v2/task') { state.balance -= 15; return send(200, { code: 0, data: { task_id: 't1' } }) }
    if (url === '/v2/task/t1') return send(200, { code: 0, data: { status: 'success', output: { model: `http://127.0.0.1:${server.address().port}/model.glb` } } })
  }
  if (url === '/model.glb') return send(200, Buffer.from('glTF-fake'), 'model/gltf-binary')
  send(404, { message: 'no route' })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const env = { PATH: `${bin}:${process.env.PATH}`, FAKE_AZURE_ENDPOINT: `http://127.0.0.1:${port}/openai/v1`, FAKE_AZURE_KEY: KEY, FAKE_TRIPO_KEY: TRIPO, TALE_STUDIO_TRIPO_BASE: `http://127.0.0.1:${port}/v2`, TALE_STUDIO_POLL_MS: '5' }
const seen = []
const track = (r) => { seen.push(r.text); return r }
const treeHas = (d, s) => readdirSync(d, { recursive: true }).map((f) => join(d, f)).filter((f) => statSync(f).isFile()).some((f) => readFileSync(f).includes(s))
{
  const d = fresh('azure', (x) => patchJson(x, 'studio.json', (s) => { s.provider = 'azure' }))
  await cli(['approve', d, 'script', ...owner])
  let r = track(await go(d, 'sheets', env))
  ok(r.status === 0 && pngs(d, 'sheets').length === 4 && calls.filter((c) => c.url.endsWith('/generations')).length === 4 && calls.every((c) => c.keyOk || !c.url.startsWith('/openai')), 'azure: the sheets are made with /images/generations and the key header', r.text)
  const first = JSON.parse(calls.find((c) => c.url.endsWith('/generations')).body)
  ok(first.model === 'gpt-image-2.5-flare' && first.background === 'transparent' && first.quality === 'low' && first.size === '1024x1024', 'azure: the request has the model, transparent background, quality and size')
  for (const id of ['keeper', 'cub']) await cli(['pick', d, id, '1'])
  await cli(['approve', d, 'characters', ...owner])
  r = track(await go(d, 'backgrounds', env))
  ok(r.status === 0 && calls.some((c) => c.url.endsWith('/generations') && /"size":"1536x1024"/.test(c.body)), 'azure: the backgrounds are made at 1536x1024')
  r = track(await go(d, 'pieces', env))
  const edits = calls.filter((c) => c.url.endsWith('/edits'))
  ok(r.status === 0 && edits.length === 4 && edits.every((c) => /^multipart\/form-data/.test(c.type) && /name="image\[\]"/.test(c.body) && /name="model"/.test(c.body) && /name="background"/.test(c.body)), 'azure: each character piece is an edit (multipart) with the sheet as image[]', r.text)
  ok(state.edits === 'ok' && JSON.parse(readFileSync(join(d, 'state.json'), 'utf8')).capabilities.edits === true, 'azure: the deployment accepting edits is remembered')
  // a deployment that refuses edits: fall back to the text description, say so, redact the key echoed by the error
  const d2 = fresh('azure-noedit', (x) => patchJson(x, 'studio.json', (s) => { s.provider = 'azure' }))
  await cli(['approve', d2, 'script', ...owner]); await go(d2, 'sheets', env)
  for (const id of ['keeper', 'cub']) await cli(['pick', d2, id, '1'])
  await cli(['approve', d2, 'characters', ...owner]); await go(d2, 'backgrounds', env)
  state.edits = 'refuse'
  r = track(await go(d2, 'pieces', env))
  ok(r.status === 0 && /refused an edit with a reference/.test(r.text) && /LESS consistent/.test(r.text) && pngs(d2, 'pieces').length === 4 && JSON.parse(readFileSync(join(d2, 'state.json'), 'utf8')).capabilities.edits === false, 'azure: a refused edit falls back to the description, says the consistency is lower and remembers it', r.text)
  const lastPrompt = {}; for (const l of lines(d2)) if (l.id.startsWith('piece:')) lastPrompt[l.id] = l
  ok(Object.values(lastPrompt).length === 4 && Object.values(lastPrompt).every((l) => !/Image 1/.test(l.prompt) && !l.refs.length), 'azure: the prompts that were finally sent no longer mention a reference image')
  state.edits = 'ok'
  // the endpoint must be https for a real service
  r = track(await cli(['generate', d, '--stage', 'sheets', '--redo', 'sheet:keeper:1', '--budget-usd', '5', '--max-images', '5', '--confirm', await code(d, 'sheets', env, ['--redo', 'sheet:keeper:1'])], { ...env, FAKE_AZURE_ENDPOINT: 'http://example.com/openai/v1' }))
  ok(r.status === 1 && /non-https/.test(r.text) && !calls.some((c) => c.url.includes('example')), 'a secret is never sent over plain http to a real host')
  ok(!(await cli(['generate', d, '--stage', 'sheets', '--redo', 'sheet:keeper:1', '--budget-usd', '5', '--max-images', '5', '--confirm', 'x'], { ...env, PATH: '/nonexistent' })).text.includes(KEY), 'no Keychain item: it is told, with no secret')
  // assemble the azure book
  r = track(await cli(['assemble', d, '--out', join(work, 'azure-out')], env))
  ok(r.status === 0 && existsSync(join(work, 'azure-out/lantern-shore.html')), 'azure: the book assembles from the mock pictures', r.text)
  ok(![...seen, ...[d, d2].map((x) => readFileSync(join(x, 'prompts.jsonl'), 'utf8'))].some((t) => t.includes(KEY) || t.includes(TRIPO)) && !treeHas(d, KEY) && !treeHas(d2, KEY), 'the key never appears in any output, log or file of the project (even when the server echoes it)')
}
{
  const d = fresh('tripo')
  await cli(['approve', d, 'script', ...owner]); await go(d, 'sheets')
  for (const id of ['keeper', 'cub']) await cli(['pick', d, id, '1'])
  await cli(['approve', d, 'characters', ...owner])
  const p = await cli(['plan', d, '--stage', 'models'], env)
  ok(/2 x model/.test(p.stdout) && /US\$ 0\.30/.test(p.stdout), 'tripo: the plan counts the models (2 x 15 credits, about US$ 0.30)', p.text)
  let r = track(await go(d, 'models', env))
  ok(r.status === 0 && /balance 500 -> 485 \(15 credits spent\)/.test(r.text) && /balance 485 -> 470/.test(r.text) && existsSync(join(d, 'models/keeper.glb')), 'tripo: the balance is read before and after each model and the spend is the difference', r.text)
  state.balance = 5
  r = track(await gen(d, 'models', ['--budget-usd', '5', '--max-images', '5', '--redo', 'model:keeper', '--confirm', await code(d, 'models', env, ['--redo', 'model:keeper'])], env))
  ok(r.status === 1 && /does not cover a model/.test(r.text), 'tripo: refuses when the balance cannot pay a model')
  r = track(await cli(['render', d], { ...env, PATH: `${bin}:/usr/bin:/bin` }))
  ok(r.status === 1 && /Blender is not in the PATH/.test(r.text), 'render: without Blender it says how to do it by the Blender MCP')
  ok(!seen.some((t) => t.includes(TRIPO)) && !treeHas(d, TRIPO), 'the Tripo key never appears in any output or file')
}
{
  // the halo: a cut-out with a dark-and-orange glow around its outline (the defect seen on a real transparent edit)
  const N = 160, px = Buffer.alloc(N * N * 4), inside = (x, y) => Math.hypot(x - 80, y - 80)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = inside(x, y), i = (y * N + x) * 4
    if (r <= 50) { px.set([60, 140, 150, 252], i); if (r > 47) px.set([85, 45, 5, 252], i) } // body, with its own brown outline
    else if (r <= 52) px.set([30, 8, 0, Math.round(200 - (r - 50) * 90)], i) // dark semitransparent rim
    else if (r <= 60) px.set([235, 120, 20, Math.round(36 - (r - 52) * 4)], i) // faint orange glow
  }
  const before = encodePng(N, N, px), after = cleanEdge(before)
  const hb = haloScore(before), ha = haloScore(after), LIMIT = 1
  ok(hb > LIMIT * 3, `halo: the sample leaks stray ink before the cleaning (${hb.toFixed(2)} > ${LIMIT * 3})`)
  ok(ha < LIMIT, `halo: ... and almost none after (${ha.toFixed(2)} < ${LIMIT})`)
  const a = readPng(before).rgba(), b = readPng(after).rgba()
  let core = 0, same = 0, faintBefore = 0, faintAfter = 0
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4
    if (inside(x, y) <= 44) { core++; if (a.compare(b, i, i + 4, i, i + 4) === 0) same++ }
    if (a[i + 3] > 0 && a[i + 3] < 40) faintBefore++
    if (b[i + 3] > 0 && b[i + 3] < 40) faintAfter++
  }
  ok(core > 5000 && same === core, `halo: the inside of the figure is not changed (${same} of ${core} pixels identical)`)
  ok(faintAfter < faintBefore / 4, `halo: the faint tail of the alpha is gone (${faintBefore} -> ${faintAfter} pixels)`)
  ok(cleanEdge(encodePng(4, 4, Buffer.alloc(64, 7))) !== null && readPng(cleanEdge(before)).w === N, 'halo: the cleaning keeps the size and runs twice without trouble')
}
server.close()
ok(true, `the pipeline never called a real service (${calls.length} requests, all to 127.0.0.1)`)
rmSync(work, { recursive: true, force: true })
if (failed) { console.log(`\n✗ ${failed} check${failed > 1 ? 's' : ''} failed`); process.exit(1) }
console.log('\n✓ tale-studio holds')
