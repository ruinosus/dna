// Method — how to make a thing with a tool, written so another team can do it again without asking: the tool and its
// model, what must exist before, the parameters, the prompt that worked and the ones that failed, the steps, what it
// costs and its cap, where the key lives (its name, never its value), the license and who confirmed it, the traps,
// how to check the result, who tested it and where, and what the package does not carry. Every method sent as prose
// lost one of these. File: <name>.method.dna.yaml. (Named Method, not Recipe: a team's or a game's own Recipe — crafting — keeps its name.). (No key or token in it: the core refuses one in any file.)
const str = { type: 'string', minLength: 1 }
const list = (items, more) => ({ type: 'array', items, ...more })
const obj = (required, properties, more) => ({ type: 'object', additionalProperties: false, required, properties, ...more })
const num = (more) => ({ type: 'number', ...more })

export const Method = {
  schema: obj(['title', 'tool', 'makes', 'steps', 'cost', 'key', 'license', 'testedBy', 'version'], {
    title: { ...str, description: 'a name, not a sentence' },
    makes: { ...str, description: 'what comes out: a sound, an image, a report, a model, data…' },
    tool: obj(['service', 'model'], {
      service: { ...str, description: 'who is called: a service, a program, a library' },
      model: { ...str, description: 'the model or the version, as the service names it' },
      route: { type: 'string', description: 'when a service is reached through another' },
    }),
    needs: list(str, { description: 'what must exist before: an account, a plan, a key\'s permission, a program, a system' }),
    params: { type: 'object', additionalProperties: { type: ['string', 'number', 'boolean'] }, description: 'the knobs, and the values that worked' },
    promptTemplate: { type: 'string', description: 'the prompt, with {placeholders}' },
    prompts: obj([], {
      worked: list(obj(['text', 'result'], { text: str, result: str })),
      failed: list(obj(['text', 'why'], { text: str, why: str })),
    }),
    inputs: list(str),
    outputs: list(obj(['what', 'format'], { what: str, format: str, name: { type: 'string', description: 'how the files are named' } })),
    steps: list(str, { minItems: 1, description: 'in order; one action each' }),
    script: obj(['file'], { file: str, language: { type: 'string' }, included: { type: 'boolean', description: 'whether the file travels with the method (false: it is only named)' } }),
    cost: obj(['perItem', 'currency', 'cap'], {
      perItem: num({ minimum: 0 }),
      currency: { ...str, description: 'usd, eur, brl, credits… or free' },
      cap: obj(['items'], { items: { type: 'integer', minimum: 1, description: 'the most items one run may make' }, total: num({ minimum: 0, description: 'the most one run may spend, in the currency' }) }),
      note: { type: 'string' },
    }),
    key: obj(['where', 'name'], {
      where: { type: 'string', enum: ['keychain', 'env', 'secret-store', 'none'] },
      name: { ...str, description: 'the name of the Keychain item, the variable or the stored secret: NEVER its value' },
      permissions: { type: 'string', description: 'what the key must be allowed to do' },
    }),
    license: obj(['scope', 'confirmedBy'], {
      scope: { type: 'string', enum: ['own', 'cc0', 'commercial-ok', 'personal-only', 'unknown'] },
      confirmedBy: { ...str, description: 'who said so, and where (a page, a plan, a person); "to confirm" is allowed' },
      note: { type: 'string' },
    }),
    pitfalls: list(obj(['what', 'fix'], { what: str, fix: str })),
    verify: list(str, { description: 'how to know it worked' }),
    platforms: list({ type: 'string', enum: ['mac', 'windows', 'linux', 'web'] }, { minItems: 1, uniqueItems: true, description: 'where it was run' }),
    notIncluded: list(str, { description: 'what the sender knows the method does not carry' }),
    testedBy: obj(['who', 'when'], { who: str, when: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, where: { type: 'string' } }),
    version: { type: 'string', pattern: '^\\d+\\.\\d+(\\.\\d+)?$' },
  }),
  rules(s) {
    const e = []
    const free = s.cost?.currency === 'free'
    if (s.cost && free && s.cost.perItem > 0) e.push({ path: ['spec', 'cost', 'currency'], msg: 'perItem is above 0 but the currency is free' })
    if (s.cost && !free && s.cost.cap && s.cost.cap.total == null) e.push({ path: ['spec', 'cost', 'cap', 'total'], msg: 'a method that costs money needs a total cap, not only a count' })
    if (s.key?.where === 'none' && /\b(key|token)\b/i.test(JSON.stringify(s.needs || []))) e.push({ path: ['spec', 'key', 'where'], msg: 'needs speaks of a key, but key.where is none' })
    if (s.script?.included === false && !(s.notIncluded || []).some((x) => x.includes(s.script.file))) e.push({ path: ['spec', 'notIncluded'], msg: `the script ${s.script.file} does not travel: say so in notIncluded` })
    if (s.license?.scope === 'unknown' && !/confirm/i.test(s.license.confirmedBy)) e.push({ path: ['spec', 'license', 'confirmedBy'], msg: 'scope unknown: say who will confirm it ("to confirm by …")' })
    return e
  },
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${esc(s.makes)} · ${esc(s.tool.service)} ${esc(s.tool.model)}${s.tool.route ? ` (via ${esc(s.tool.route)})` : ''} · v${esc(s.version)}</div>`
    + `<div>${s.cost.currency === 'free' ? 'free' : `${esc(s.cost.perItem)} ${esc(s.cost.currency)} per item, at most ${esc(s.cost.cap.items)} items${s.cost.cap.total != null ? ` and ${esc(s.cost.cap.total)} ${esc(s.cost.currency)}` : ''}`} · key: ${esc(s.key.where)} «${esc(s.key.name)}» · license ${esc(s.license.scope)} (${esc(s.license.confirmedBy)})</div>`
    + `<ol class="dna-steps">${s.steps.map((x, i) => `<li><b>${i + 1}</b><span>${esc(x)}</span></li>`).join('')}</ol>`
    + (s.pitfalls?.length ? `<h4 class="dna-h">Pitfalls</h4><ul>${s.pitfalls.map((p) => `<li>${esc(p.what)}: ${esc(p.fix)}</li>`).join('')}</ul>` : '')
    + (s.notIncluded?.length ? `<div class="dna-mut">not included: ${s.notIncluded.map(esc).join('; ')}</div>` : '')
    + `<div class="dna-mut">tested by ${esc(s.testedBy.who)} on ${esc(s.testedBy.when)}${s.platforms ? ` · ${s.platforms.map(esc).join(', ')}` : ''}</div>`,
  // presented one step at a time
  present: { items: (s) => s.steps, selector: '.dna-steps li', say: (x, i) => `${i + 1}. ${x}` },
}
