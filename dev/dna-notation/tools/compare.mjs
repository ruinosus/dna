// Compares what the DNA exported with a game's real module, field by field: are they the same data?
//
//   node dev/dna-notation/tools/compare.mjs <exported .luau | .json> <the game's .luau>
//
// Each .luau is run by lune (src/lune.mjs) and read back as JSON, so a type cast, a comment or the order of the keys
// never counts: only the data. Lists of rows with an `id` are matched by id. Prints each difference with its path
// (exit 1), or that they hold the same data (exit 0); exit 2 when lune cannot read one of them.
import { diff, diffText, readData } from '../src/lune.mjs'

const [mine, theirs] = process.argv.slice(2)
if (!mine || !theirs) { console.error('usage: node compare.mjs <exported .luau | .json> <the game\'s .luau>'); process.exit(1) }
let a, b
try { a = readData(mine); b = readData(theirs) } catch (e) { console.error(`✗ ${e.message}`); process.exit(2) }
const r = diff(a, b)
console.log(diffText(r))
process.exit(r.diffs.length ? 1 : 0)
