// A game's Luau module as data, and two data compared field by field. lune (Luau outside Roblox) runs the module and
// gives its value back as JSON, so a type cast, a comment or the order of the keys never counts: only the data.
// LUNE=<path>, else rokit's copy, else `lune` on PATH. A module that requires another is out of reach.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

export function lune() {
  if (process.env.LUNE) return process.env.LUNE
  // rokit's own copy first: the `lune` on PATH may be rokit's shim, which runs only inside a project that lists it
  const store = join(homedir(), '.rokit/tool-storage/lune-org/lune')
  if (existsSync(store)) { const v = readdirSync(store).sort().pop(); if (v && existsSync(join(store, v, 'lune'))) return join(store, v, 'lune') }
  try { return execFileSync('which', ['lune'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null } catch { return null }
}

// Roblox's data types, given to the module as locals (lune's @lune/roblox has them), and how each is written as data:
// {"$Color3": [r, g, b]} (0-255), {"$Enum": "Material.Plastic"}… — export.mjs writes them back as Color3.fromRGB(…)
const RBX = ['Color3', 'Vector3', 'Vector2', 'UDim', 'UDim2', 'CFrame', 'NumberRange', 'NumberSequence', 'ColorSequence', 'BrickColor', 'Enum', 'Rect', 'NumberSequenceKeypoint', 'ColorSequenceKeypoint']
const HEADER = `local __rbx = require("@lune/roblox")\nlocal ${RBX.join(', ')} = ${RBX.map((n) => `__rbx.${n}`).join(', ')}\n`
const DUMP = `local serde = require("@lune/serde")
-- Roblox keeps these in float32: 90/255*255 comes back 90.0000022. Five decimals is all a game's data holds.
local function r(x) return math.round(x * 1e5) / 1e5 end
local function rs(t) for i, x in t do t[i] = r(x) end return t end
local function rgb(c) return rs({ c.R * 255, c.G * 255, c.B * 255 }) end
local function enc(v, path)
	local t = typeof(v)
	if t == "number" or t == "string" or t == "boolean" then return v end
	if t == "table" then
		local n, count = #v, 0
		for _ in v do count += 1 end
		local out = {}
		if count == n then
			for i = 1, n do out[i] = enc(v[i], path .. "[" .. i .. "]") end
			return out
		end
		for k, x in v do
			local key = if typeof(k) == "string" then k elseif typeof(k) == "number" then "#" .. tostring(k) else error("DNA: a key of type " .. typeof(k) .. " at " .. path)
			out[key] = enc(x, path .. "." .. key)
		end
		return out
	end
	if t == "Color3" then return { ["$Color3"] = rgb(v) } end
	if t == "Vector3" then return { ["$Vector3"] = rs({ v.X, v.Y, v.Z }) } end
	if t == "Vector2" then return { ["$Vector2"] = rs({ v.X, v.Y }) } end
	if t == "UDim" then return { ["$UDim"] = rs({ v.Scale, v.Offset }) } end
	if t == "UDim2" then return { ["$UDim2"] = rs({ v.X.Scale, v.X.Offset, v.Y.Scale, v.Y.Offset }) } end
	if t == "NumberRange" then return { ["$NumberRange"] = rs({ v.Min, v.Max }) } end
	if t == "Rect" then return { ["$Rect"] = rs({ v.Min.X, v.Min.Y, v.Max.X, v.Max.Y }) } end
	if t == "EnumItem" then return { ["$Enum"] = (tostring(v):gsub("^Enum%.", "")) } end
	if t == "BrickColor" then return { ["$BrickColor"] = v.Name } end
	if t == "CFrame" then return { ["$CFrame"] = rs({ v:GetComponents() }) } end
	if t == "ColorSequence" then
		local ks = {}
		for i, k in v.Keypoints do local c = rgb(k.Value); ks[i] = { r(k.Time), c[1], c[2], c[3] } end
		return { ["$ColorSequence"] = ks }
	end
	if t == "NumberSequence" then
		local ks = {}
		for i, k in v.Keypoints do ks[i] = rs({ k.Time, k.Value, k.Envelope }) end
		return { ["$NumberSequence"] = ks }
	end
	if t == "function" then error("DNA: code (a function) at " .. path .. ": not plain data") end
	error("DNA: a value of type " .. t .. " at " .. path)
end
print(serde.encode("json", enc(require("./target"), "")))
`

/** A .json read, or a .luau module run by lune: its value. Throws with lune's reason (no lune, a require, code in the data). */
export function readData(file) {
  if (file.endsWith('.json')) return JSON.parse(readFileSync(file, 'utf8'))
  const bin = lune()
  if (!bin) throw new Error('no lune to run the Luau: install it with rokit (rokit add lune-org/lune), or set LUNE=<path>')
  const dir = mkdtempSync(join(tmpdir(), 'dna-lune-'))
  // the module, with Roblox's data types as locals before it (a --!strict first line stays a comment)
  writeFileSync(join(dir, 'target.luau'), HEADER + readFileSync(file, 'utf8'))
  writeFileSync(join(dir, 'dump.luau'), DUMP)
  try { return JSON.parse(execFileSync(bin, ['run', join(dir, 'dump.luau')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })) } catch (e) {
    const text = String(e.stderr || e.message).replace(/\x1b\[[0-9;]*m/g, '')
    if (/GetService|attempt to index nil with '(Players|Workspace|ReplicatedStorage)'/.test(text)) throw new Error(`lune could not read ${file}: it uses the engine (game:GetService…): not plain data`)
    const why = text.split('\n').find((l) => /DNA:|require|attempt|expected|error/i.test(l) && !/__mlua_require|Stack/.test(l)) ?? text.split('\n')[0]
    throw new Error(`lune could not read ${file}: ${why.replace(/^.*?(DNA: )/, '').replace(/^\S*target:(\d+):/, (m, n) => `line ${Number(n) - 2}:`).trim()}`)
  }
}

/** Two values, field by field: { same, diffs: [{ path, dna, game, note? }] }. Lists of rows with an `id` are matched by id. */
export function diff(a, b) {
  const diffs = []
  let same = 0
  const kind = (v) => (Array.isArray(v) ? 'list' : v === null ? 'nil' : typeof v)
  const empty = (v) => (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)
  function walk(x, y, path) {
    if (empty(x) && empty(y)) { same++; return } // Luau has one empty table: {} and [] are the same
    if (kind(x) !== kind(y)) return diffs.push({ path, dna: x, game: y })
    if (Array.isArray(x)) {
      const byId = x.every((r) => r && typeof r === 'object' && 'id' in r) && y.every((r) => r && typeof r === 'object' && 'id' in r)
      if (byId) {
        for (const id of [...new Set([...x.map((r) => r.id), ...y.map((r) => r.id)])]) walk(x.find((r) => r.id === id), y.find((r) => r.id === id), `${path}[${id}]`)
        if (x.map((r) => r.id).join() !== y.filter((r) => x.some((s) => s.id === r.id)).map((r) => r.id).join()) diffs.push({ path, note: `the order differs: DNA ${x.map((r) => r.id).join(', ')} · game ${y.map((r) => r.id).join(', ')}` })
        return
      }
      for (let i = 0; i < Math.max(x.length, y.length); i++) walk(x[i], y[i], `${path}[${i + 1}]`)
      return
    }
    if (x && typeof x === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], path ? `${path}.${k}` : k); return }
    if (x === undefined || y === undefined) return diffs.push({ path, dna: x, game: y })
    if (typeof x === 'number' ? Math.abs(x - y) < 1e-9 : x === y) same++
    else diffs.push({ path, dna: x, game: y })
  }
  walk(a, b, '')
  return { same, diffs }
}

export function diffText({ same, diffs }) {
  const show = (v) => (v === undefined ? '—' : JSON.stringify(v))
  const lines = diffs.map((d) => (d.note ? `✗ ${d.path}: ${d.note}` : d.dna === undefined ? `✗ ${d.path}: only in the game (${show(d.game)})` : d.game === undefined ? `✗ ${d.path}: only in the DNA (${show(d.dna)})` : `✗ ${d.path}: DNA ${show(d.dna)} · game ${show(d.game)}`))
  return [...lines, diffs.length ? `\n${diffs.length} difference${diffs.length > 1 ? 's' : ''}, ${same} values the same` : `✓ the same data: ${same} values, none differs`].join('\n')
}
