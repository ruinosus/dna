// A game's Luau module as data, and two data compared field by field. lune (Luau outside Roblox) runs the module and
// gives its value back as JSON, so a type cast, a comment or the order of the keys never counts: only the data.
// LUNE=<path>, else rokit's copy, else `lune` on PATH.
//
// A module runs where it lives: every .luau of its repository is copied once to a temporary tree, each with a header
// (Roblox's data types as locals, a stub for the engine, a require that only takes a path), so `require("./Balance")`
// and `require("../Logic/X")` resolve. What is not data comes out with where it was: code (a function) and the engine
// (game:GetService…, workspace) are left out of the value and listed.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'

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
// one line, so a module's line numbers move by one: the types, the engine's stub (any field or call gives the stub
// back; the encoder knows it by its metatable), and a require that gives the stub for an Instance path (script.X)
const HEADER = `local __rbx = require("@lune/roblox"); local ${RBX.join(', ')} = ${RBX.map((n) => `__rbx.${n}`).join(', ')}; `
  + 'local __dna_stub; __dna_stub = setmetatable({}, { __dna_engine = true, __index = function() return __dna_stub end, __call = function() return __dna_stub end }); '
  + 'local game, workspace, script, Instance, task, plugin = __dna_stub, __dna_stub, __dna_stub, __dna_stub, __dna_stub, __dna_stub; '
  + 'local __dna_require = require; local require = function(p) if type(p) ~= "string" then return __dna_stub end return __dna_require(p) end\n'
const DUMP = `local serde = require("@lune/serde")
local process = require("@lune/process")
local CODE, ENGINE = {}, {}
-- Roblox keeps these in float32: 90/255*255 comes back 90.0000022, and a colour written back drifts in the fifth
-- decimal. Four decimals for a position or a size, three for a colour's 0-255, is all a game's data holds.
local function r(x) return math.round(x * 1e4) / 1e4 end
local function rs(t) for i, x in t do t[i] = r(x) end return t end
local function rgb(c) return { math.round(c.R * 255e3) / 1e3, math.round(c.G * 255e3) / 1e3, math.round(c.B * 255e3) / 1e3 } end
local function enc(v, path)
	local t = typeof(v)
	-- JSON has no infinity: math.huge travels as a marker, and comes back as Infinity (YAML's .inf)
	if t == "number" then return if v == math.huge then "__dna_inf__" elseif v == -math.huge then "__dna_-inf__" elseif v ~= v then "__dna_nan__" else v end
	if t == "string" or t == "boolean" then return v end
	if t == "table" then
		local mt = getmetatable(v)
		if type(mt) == "table" and rawget(mt, "__dna_engine") then table.insert(ENGINE, path) return nil end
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
	-- a sequence made from what came from the engine has no keypoints: not data
	if (t == "ColorSequence" or t == "NumberSequence") and #v.Keypoints == 0 then table.insert(ENGINE, path) return nil end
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
	if t == "function" then table.insert(CODE, path) return nil end
	error("DNA: a value of type " .. t .. " at " .. path)
end
local value = enc(require(process.args[1]), "")
print(serde.encode("json", { value = value, code = CODE, engine = ENGINE }))
`

// the module's repository: the nearest folder up with .git or a Rojo project (else the module's own folder)
function rootOf(file) {
  const home = homedir()
  for (let d = dirname(resolve(file)); d !== dirname(d) && d !== home; d = dirname(d)) if (existsSync(join(d, '.git')) || existsSync(join(d, 'default.project.json'))) return d
  return dirname(resolve(file))
}
const SKIP = new Set(['node_modules', 'dist', 'build', 'out'])
const trees = new Map()
// the module files of a folder (or one file), with the header, at `to`
function copyModules(from, to) {
  let st
  try { st = statSync(from) } catch { return }
  if (st.isFile()) {
    if (/\.luau?$/.test(from) && st.size < 4e6) { mkdirSync(dirname(to), { recursive: true }); writeFileSync(to.replace(/(\.luau?)?$/, '.luau'), HEADER + readFileSync(from, 'utf8')) }
    return
  }
  for (const f of readdirSync(from)) {
    if (f.startsWith('.') || SKIP.has(f)) continue
    const p = join(from, f)
    try { st = statSync(p) } catch { continue }
    if (st.isDirectory()) copyModules(p, join(to, f))
    else if (/\.luau?$/.test(f) && st.size < 4e6) { mkdirSync(to, { recursive: true }); writeFileSync(join(to, f.replace(/\.lua$/, '.luau')), HEADER + readFileSync(p, 'utf8')) }
  }
}
// a repository's modules in a temporary tree, once per repository. With a Rojo project, the tree is the game's own
// (ReplicatedStorage/MarSemFim/…, ReplicatedStorage/Common/…): a require by path follows the game's tree, not the
// folders. Without one, the folders as they are. -> { dir, map: [[folder on disk, place in the tree]] }
function treeOf(root) {
  if (trees.has(root)) return trees.get(root)
  const dir = mkdtempSync(join(tmpdir(), 'dna-lune-')), map = []
  let project
  try { project = JSON.parse(readFileSync(join(root, 'default.project.json'), 'utf8')) } catch {}
  if (project?.tree) {
    const walk = (node, at) => {
      if (node.$path) map.push([resolve(root, node.$path), at])
      for (const [k, v] of Object.entries(node)) if (!k.startsWith('$') && v && typeof v === 'object') walk(v, [...at, k])
    }
    walk(project.tree, [])
    for (const [from, at] of map) copyModules(from, join(dir, 'tree', ...at))
  } else {
    map.push([root, []])
    copyModules(root, join(dir, 'tree'))
  }
  writeFileSync(join(dir, 'dump.luau'), DUMP)
  const t = { dir, map: map.sort((a, b) => b[0].length - a[0].length) }
  trees.set(root, t)
  return t
}

/** A .json read, or a .luau module run by lune where it lives: { value, code: [paths], engine: [paths] }. Throws with
 * lune's reason (no lune, a syntax error, a require it cannot resolve). */
export function readModule(file) {
  if (file.endsWith('.json')) return { value: JSON.parse(readFileSync(file, 'utf8')), code: [], engine: [] }
  const bin = lune()
  if (!bin) throw new Error('no lune to run the Luau: install it with rokit (rokit add lune-org/lune), or set LUNE=<path>')
  const root = rootOf(file), { dir, map } = treeOf(root)
  // where the module sits in the tree: under the deepest mapped folder that holds it
  const abs = resolve(file), hit = map.find(([from]) => abs === from || abs.startsWith(from + '/'))
  if (!hit) throw new Error(`lune could not read ${file}: the game's Rojo project (default.project.json) does not place it in the game`)
  const place = [...hit[1], ...relative(hit[0], abs).split(/[\\/]/).filter(Boolean)].join('/')
  const target = `./tree/${place.replace(/(\/init)?\.luau?$/, '')}`
  // Luau has one empty table: an empty list of paths comes back as {}
  const list = (x) => (Array.isArray(x) ? x : Object.values(x ?? {}))
  try {
    const special = { __dna_inf__: Infinity, '__dna_-inf__': -Infinity, __dna_nan__: NaN }
    const r = JSON.parse(execFileSync(bin, ['run', join(dir, 'dump.luau'), target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }), (k, v) => (typeof v === 'string' && v in special ? special[v] : v))
    return { value: r.value, code: list(r.code), engine: list(r.engine) }
  } catch (e) {
    const text = String(e.stderr || e.message).replace(/\x1b\[[0-9;]*m/g, '')
    const why = text.split('\n').find((l) => /DNA:|require|attempt|expected|error/i.test(l) && !/__mlua_require|Stack/.test(l)) ?? text.split('\n')[0]
    throw new Error(`lune could not read ${file}: ${why.replace(/^.*?(DNA: )/, '').replace(new RegExp(`${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/tree/`, 'g'), '').replace(/:(\d+):/, (_, n) => `:${Number(n) - 1}:`).trim()}`)
  }
}

/** A module's value alone (what is not data left out). */
export const readData = (file) => readModule(file).value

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
    if (x === y || (typeof x === "number" && Math.abs(x - y) < 1e-9) || (Number.isNaN(x) && Number.isNaN(y))) same++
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
