// WorkItem — one piece of work with a state: a ticket, a backlog item, a story, a task, a bug. Where an issue tracker is
// the source of truth it stays so; a WorkItem holds what the tracker does not check: the fields a state needs, the rules
// between them, and, in a pack, its links to the other items (a `blocks` loop, a `dup` of nothing) and the way its status
// moved (history). File: <name>.workitem.dna.yaml
const str = { type: 'string', minLength: 1 }
const list = (items, more) => ({ type: 'array', items, ...more })
const obj = (required, properties, more) => ({ type: 'object', additionalProperties: false, required, properties, ...more })
const int = (minimum, maximum, more) => ({ type: 'integer', minimum, maximum, ...more })

const STATUS = ['new', 'ready', 'doing', 'blocked', 'done', 'dropped']
// where a status may go next
const NEXT = { new: ['ready', 'blocked', 'dropped'], ready: ['doing', 'blocked', 'dropped'], doing: ['done', 'blocked', 'ready', 'dropped'], blocked: ['ready', 'doing', 'dropped'], done: ['doing'], dropped: ['new'] }
const NAME = /^[a-z0-9-]+$/ // a link to another WorkItem of the pack, by its metadata.name; anything else (a URL, #123) is outside

export const WorkItem = {
  schema: obj(['title', 'type', 'status', 'from'], {
    title: { ...str, description: 'one line: what is wanted, or what broke' },
    type: { type: 'string', enum: ['ticket', 'story', 'task', 'bug'] },
    status: { type: 'string', enum: STATUS },
    from: { ...str, description: 'who asked: a team, the owner, a person' },
    owner: { type: 'string', description: 'who does it' },
    target: { type: 'string', description: 'what it is about: a component, a command, a page' },
    happened: { type: 'string', description: 'what happened: the command or tool, the first line of the error' },
    workaround: { type: 'string', description: 'what worked instead' },
    proposal: { type: 'string', description: 'the proposed change' },
    evidence: list(str, { description: 'links, paths or the error line that show it' }),
    acceptance: list(obj(['text', 'met'], { text: str, met: { type: 'boolean' } }), { description: 'checkable criteria, each met or not' }),
    links: list(obj(['rel', 'to'], { rel: { type: 'string', enum: ['blocks', 'blockedBy', 'dup', 'relates'] }, to: { ...str, description: 'another WorkItem by its metadata.name, or a link outside (a URL, #123)' } })),
    history: list(obj(['status', 'when'], { status: { type: 'string', enum: STATUS }, when: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}' }, by: { type: 'string' }, note: { type: 'string' } }), { minItems: 1, description: 'how its status moved, oldest first: the last one is its status' }),
    severity: int(1, 3, { description: '1 stops work, 2 slows it, 3 is a nuisance' }),
    value: int(1, 5),
    effort: int(1, 5),
  }),
  rules(s) {
    const e = []
    if (s.type === 'ticket' && !(s.evidence || []).length) e.push({ path: ['spec', 'evidence'], msg: 'a ticket needs evidence (a link, a path or the error line)' })
    if (s.type === 'bug' && !s.happened) e.push({ path: ['spec', 'happened'], msg: 'a bug says what happened' })
    const a = s.acceptance || []
    if (['ready', 'doing', 'done'].includes(s.status) && !a.length) e.push({ path: ['spec', 'acceptance'], msg: `${s.status}: give at least one acceptance criterion` })
    if (s.status === 'done') a.forEach((c, i) => { if (!c.met) e.push({ path: ['spec', 'acceptance', i, 'met'], msg: 'done, but this criterion is not met' }) })
    if (s.status === 'blocked' && !(s.links || []).some((l) => l.rel === 'blockedBy') && !s.happened) e.push({ path: ['spec', 'links'], msg: 'blocked: say by what (a blockedBy link, or in happened)' })
    ;(s.links || []).forEach((l, i) => { if (l.rel === 'dup' && !['dropped', 'done'].includes(s.status)) e.push({ path: ['spec', 'links', i], msg: `a duplicate of ${l.to}: its status is dropped (or done), not ${s.status}` }) })
    // the history: each move allowed, the dates going forward, and its last status the item's
    const h = s.history || []
    h.forEach((x, i) => {
      if (!i) return
      const was = h[i - 1]
      if (!NEXT[was.status].includes(x.status)) e.push({ path: ['spec', 'history', i, 'status'], msg: `${was.status} → ${x.status} is not a move (from ${was.status}: ${NEXT[was.status].join(', ')})` })
      if (x.when < was.when) e.push({ path: ['spec', 'history', i, 'when'], msg: `${x.when} is before ${was.when}` })
    })
    if (h.length && h.at(-1).status !== s.status) e.push({ path: ['spec', 'history', h.length - 1, 'status'], msg: `the history ends at ${h.at(-1).status}, but the status is ${s.status}` })
    return e
  },
  // a link to another item of the pack is one that exists
  refs: (s) => (s.links || []).flatMap((l, i) => (NAME.test(l.to) ? [{ path: ['spec', 'links', i, 'to'], kind: 'WorkItem', id: l.to }] : [])),
  // a `blocks` loop, across the pack's items (A blocks B, B blocks A…): refused on the link that closes it
  packRules(s, find, known, docsOf) {
    const docs = docsOf('WorkItem')
    const self = docs.find((d) => d.spec === s)?.metadata.name
    if (!self) return []
    const edges = new Map(docs.map((d) => [d.metadata.name, new Set()]))
    for (const d of docs) for (const l of d.spec.links || []) {
      if (!NAME.test(l.to) || !edges.has(l.to)) continue
      if (l.rel === 'blocks') edges.get(d.metadata.name).add(l.to)
      if (l.rel === 'blockedBy') edges.get(l.to).add(d.metadata.name)
    }
    const reaches = (from, to, seen = new Set()) => [...(edges.get(from) || [])].some((n) => n === to || (!seen.has(n) && seen.add(n) && reaches(n, to, seen)))
    return (s.links || []).flatMap((l, i) => {
      const [a, b] = l.rel === 'blocks' ? [self, l.to] : l.rel === 'blockedBy' ? [l.to, self] : []
      return a && edges.has(b) && reaches(b, a) ? [{ path: ['spec', 'links', i, 'to'], msg: `${a} blocks ${b}, and ${b} already blocks ${a} (a loop)` }] : []
    })
  },
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${esc(s.type)} · ${esc(s.status)} · from ${esc(s.from)}${s.owner ? ` · ${esc(s.owner)}` : ''}${s.severity ? ` · severity ${s.severity}` : ''}</div>`
    + `${s.happened ? `<p><b>Happened:</b> ${esc(s.happened)}</p>` : ''}${s.proposal ? `<p><b>Proposal:</b> ${esc(s.proposal)}</p>` : ''}`
    + `${(s.acceptance || []).length ? `<ul class="dna-steps">${s.acceptance.map((c) => `<li>${c.met ? '☑' : '☐'} ${esc(c.text)}</li>`).join('')}</ul>` : ''}`
    + `${(s.links || []).length ? `<div class="dna-mut">${s.links.map((l) => `${esc(l.rel)} ${esc(l.to)}`).join(' · ')}</div>` : ''}`
    + `${(s.history || []).length ? `<div class="dna-mut">${s.history.map((x) => `${esc(x.when)} ${esc(x.status)}`).join(' → ')}</div>` : ''}`,
}
