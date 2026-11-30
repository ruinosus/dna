// Gdd — a game design document as data: the pitch, its soul, the pillars, the loop, the systems (each with its status
// and the DNA files that hold it) and the open questions, each with a recommendation. In a pack, a system's files are
// checked to be there.
import { ID, ids, list, obj, str, unique } from './schema.mjs'

const FILE = { type: 'string', pattern: '^[A-Z][A-Za-z]+/[a-z0-9_-]+$', description: '<Kind>/<metadata.name>, e.g. Fishing/mar-sem-fim' }
const schema = obj(['title', 'pitch', 'pillars'], {
  title: str,
  pitch: str,
  soul: str,
  pillars: list(str, { minItems: 1 }),
  loop: list(str, { minItems: 2 }),
  systems: list(obj(['id', 'name', 'status'], { id: ID, name: str, status: { type: 'string', enum: ['idea', 'planned', 'building', 'done'] }, files: list(FILE, { minItems: 1 }) })),
  open: list(obj(['question', 'recommended'], { question: str, recommended: str })),
})

const refs = (s) => (s.systems || []).flatMap((sys, i) => (sys.files || []).map((f, j) => ({ path: ['spec', 'systems', i, 'files', j], kind: f.split('/')[0], id: f.split('/')[1] })))
const STATUS = { idea: '💡', planned: '📋', building: '🔨', done: '✅' }
function draw(s, doc, esc) {
  return `<div class="dna-title">${esc(s.title)}</div><p>${esc(s.pitch)}</p>${s.soul ? `<p class="dna-mut">${esc(s.soul)}</p>` : ''}`
    + `<div>${s.pillars.map((p) => `<span class="dna-chip">${esc(p)}</span>`).join(' ')}</div>`
    + (s.loop ? `<h4 class="dna-h">Loop</h4><div class="dna-steps-row">${s.loop.map((x) => `<span class="dna-chip">${esc(x)}</span>`).join(' → ')} ↺</div>` : '')
    + (s.systems ? `<h4 class="dna-h">Systems</h4><ol class="dna-steps">${s.systems.map((x, i) => `<li><b>${i + 1}</b><span>${STATUS[x.status]} <strong>${esc(x.name)}</strong> <span class="dna-mut">${esc(x.status)}${x.files ? ` · ${esc(x.files.join(', '))}` : ''}</span></span></li>`).join('')}</ol>` : '')
    + (s.open ? `<h4 class="dna-h">Open</h4><ul>${s.open.map((o) => `<li>${esc(o.question)} <span class="dna-mut">→ ${esc(o.recommended)}</span></li>`).join('')}</ul>` : '')
}

const present = { items: (s) => s.systems || [], selector: '.dna-steps li', say: (x, i) => `${i + 1}. ${x.name} · ${x.status}${x.files ? ` · ${x.files.join(', ')}` : ''}` }

export default { schema, rules: (s) => unique(s.systems, ['spec', 'systems'], 'system'), refs, draw, present, ids: (s) => ({ systems: ids(s.systems) }) }
