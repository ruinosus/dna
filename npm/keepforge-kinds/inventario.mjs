// The inventory of what each game has, in DNA — one language to search across the factory's games:
//   Jogo     — one per game: its repository, state, the squad that owns it, the base it is built on, its data folders
//   Mecanica — one per mechanic or set of data: where it lives in the game's repository, which DNA Kind says it and
//              how much (coverage), what that Kind cannot say yet (gaps), what it exports, who owns it
// In a pack: a Mecanica's game is a Jogo of the pack, its Kind is a Kind DNA knows (or marked `proposto`), and, given
// the game's root, every file in `onde` is there.
import { list, obj, str } from './schema.mjs'

const NAME = { type: 'string', pattern: '^[a-z0-9-]+$', description: 'a metadata.name' }
export const AREAS = ['pesca', 'receita', 'construcao', 'coleta', 'combate', 'economia', 'progressao', 'npc', 'quest', 'interface', 'clima', 'mapa', 'save', 'flags', 'monetizacao', 'texto', 'som', 'arte']
export const COVERAGE = ['nenhuma', 'parcial', 'completa']

const Jogo = {
  schema: obj(['title', 'repo', 'state', 'squad'], {
    title: str,
    repo: { ...str, description: 'owner/name, or a URL' },
    private: { type: 'boolean' },
    state: { type: 'string', enum: ['ativo', 'pausado', 'prototipo'] },
    squad: str,
    base: { ...str, description: 'what it is built on (a kit, a template)' },
    data: list(str, { minItems: 1, description: 'the folders of the repository that hold its data' }),
  }),
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut"><code>${esc(s.repo)}</code>${s.private ? ' · 🔒' : ''} · ${esc(s.state)} · ${esc(s.squad)}${s.base ? ` · ${esc(s.base)}` : ''}</div>${s.data ? `<div>${s.data.map((d) => `<span class="dna-chip">${esc(d)}</span>`).join(' ')}</div>` : ''}`,
}

/** The flags of a Mecanica, as words: what search and the matrix page show and find. */
export const tags = (s) => [s.fonte && s.fonte !== 'jogo' && `fonte ${s.fonte}`, s.somenteLeitura && 'somenteLeitura', s.status, s.hardcoded && 'hardcoded', s.gerado && 'gerado', s.naoCobrir && 'naoCobrir', s.somenteDocumentar && 'somenteDocumentar', s.volume].filter(Boolean)

const Mecanica = {
  // `kind` is required unless the mechanic is never to be covered (naoCobrir): a rule, below
  schema: obj(['title', 'jogo', 'area', 'resumo', 'onde', 'cobertura'], {
    title: str,
    jogo: NAME,
    area: { type: 'string', enum: AREAS },
    resumo: { ...str, description: 'two lines at most' },
    onde: list({ type: 'string', pattern: '^(?!/)(?!.*\\.\\.)[^\\s]+$', description: 'a path from the root of the game repository' }, { minItems: 1 }),
    entradas: { type: 'integer', minimum: 0, description: 'how many entries (rows, items) it has' },
    campos: list(str, { minItems: 1 }),
    kind: { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'the DNA Kind that says it' },
    proposto: { type: 'boolean', description: 'the Kind does not exist yet: it is proposed' },
    cobertura: { type: 'string', enum: COVERAGE },
    lacunas: list(str),
    exporta: str,
    dono: str,
    compartilhada: list(NAME, { description: 'the other games (Jogo names) that share it' }),
    // 2.10.0, from the squads' first inventories
    fonte: { type: 'string', enum: ['jogo', 'base', 'ferramenta'], description: 'whose data it is: the game, the base it is built on, or a tool' },
    somenteLeitura: { type: 'boolean', description: 'the game cannot change it (a base read-only: a change is a patch, the game reads a mirror)' },
    status: { type: 'string', enum: ['proposta', 'aprovado'], description: 'its numbers are a proposal (p) or approved' },
    hardcoded: { type: 'boolean', description: 'constants in code, outside the data: to move to data first' },
    volume: { ...str, description: 'its size in words: "126 flags", "~770 keys per language", "11k lines"' },
    gerado: { type: 'boolean', description: 'made by a tool (art, a converter): DNA would only read it, or become its source' },
    naoCobrir: obj(['motivo'], { motivo: str }),
    somenteDocumentar: { type: 'boolean', description: 'code or behaviour (a camera, a screen, an AI): documented here, never data' },
    extensoes: list(obj(['kind', 'campos'], { kind: { type: 'string', pattern: '^[A-Z][A-Za-z]+$' }, campos: list(str, { minItems: 1 }) }), { description: 'the fields an existing Kind needs to say it' }),
  }),
  rules(s) {
    const e = []
    if ((s.resumo || '').split('\n').filter((l) => l.trim()).length > 2 || (s.resumo || '').length > 240) e.push({ path: ['spec', 'resumo'], msg: 'resumo: two lines at most (240 characters)' })
    if (s.cobertura === 'completa' && (s.lacunas || []).length) e.push({ path: ['spec', 'lacunas'], msg: 'cobertura completa with lacunas: one of them is wrong' })
    if (s.cobertura !== 'completa' && s.cobertura !== 'nenhuma' && !(s.lacunas || []).length) e.push({ path: ['spec', 'cobertura'], msg: 'cobertura parcial: say what the Kind does not say (lacunas)' })
    if (s.proposto && s.cobertura === 'completa') e.push({ path: ['spec', 'proposto'], msg: 'a proposed Kind does not exist yet: the cobertura cannot be completa' })
    if (!s.kind && !s.naoCobrir && !s.somenteDocumentar) e.push({ path: ['spec'], msg: '`kind` is missing: the DNA Kind that says it (or naoCobrir: {motivo}, or somenteDocumentar: true for code)' })
    if (s.somenteDocumentar && s.cobertura !== 'nenhuma') e.push({ path: ['spec', 'cobertura'], msg: 'somenteDocumentar: code is documented, not covered: cobertura nenhuma' })
    if (s.naoCobrir && s.cobertura !== 'nenhuma') e.push({ path: ['spec', 'cobertura'], msg: 'naoCobrir: a mechanic never to be covered has cobertura nenhuma' })
    if (s.naoCobrir && (s.extensoes || []).length) e.push({ path: ['spec', 'extensoes'], msg: 'naoCobrir with extensoes: one of them is wrong' })
    if (s.somenteLeitura && s.fonte === 'jogo') e.push({ path: ['spec', 'somenteLeitura'], msg: 'somenteLeitura with fonte jogo: the game owns its data; read-only is a base\'s or a tool\'s' })
    if ((s.compartilhada || []).includes(s.jogo)) e.push({ path: ['spec', 'compartilhada'], msg: `compartilhada names its own game ${s.jogo}` })
    return e
  },
  refs: (s) => [{ path: ['spec', 'jogo'], kind: 'Jogo', id: s.jogo }],
  // two games may each have their `peixes`: a Mecanica's name is unique inside its game
  key: (s, name) => `${s.jogo}/${name}`,
  packRules(s, find, known, docsOf) {
    const e = []
    // the Kind is one DNA knows, unless it is proposed
    ;(s.extensoes || []).forEach((x, i) => { if (!known.includes(x.kind)) e.push({ path: ['spec', 'extensoes', i, 'kind'], msg: `extensoes: ${x.kind} is no Kind DNA knows (an extension is for an existing Kind; a new one is kind + proposto)` }) })
    if (s.kind && !s.proposto && !known.includes(s.kind)) e.push({ path: ['spec', 'kind'], msg: `kind ${s.kind}: DNA knows no such Kind (${known.filter((k) => k !== 'Pack').join(', ')}); mark it proposto: true if it is a new one` })
    // the games it is shared with: checked when the pack holds the factory (more than one game), not a squad's one folder
    const games = docsOf('Jogo').map((d) => d.metadata.name)
    if (games.length > 1) (s.compartilhada || []).forEach((g, i) => { if (!games.includes(g)) e.push({ path: ['spec', 'compartilhada', i], msg: `${JSON.stringify(g)}: no Jogo has this name in the pack (${games.join(', ')})` }) })
    return e
  },
  // the files of `onde`, from the root of the game (checked when that root is given)
  paths: (s) => s.onde.map((file, i) => ({ path: ['spec', 'onde', i], root: s.jogo, file })),
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${esc(s.jogo)} · ${esc(s.area)} · <b>${esc(s.kind ?? '—')}</b>${s.proposto ? ' (proposed)' : ''} · <span class="dna-cov dna-cov-${esc(s.cobertura)}">${esc(s.cobertura)}</span>${tags(s).map((t) => ` · ${esc(t)}`).join('')}</div><p>${esc(s.resumo)}</p>${s.naoCobrir ? `<p class="dna-mut">Not to be covered: ${esc(s.naoCobrir.motivo)}</p>` : ''}`
    + `<div>${s.onde.map((o) => `<code class="dna-chip">${esc(o)}</code>`).join(' ')}</div>${s.lacunas?.length ? `<h4 class="dna-h">Gaps</h4><ul>${s.lacunas.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`
    + `${s.extensoes?.length ? `<h4 class="dna-h">Extensions</h4><ul>${s.extensoes.map((x) => `<li><b>${esc(x.kind)}</b>: ${esc(x.campos.join(', '))}</li>`).join('')}</ul>` : ''}`,
}

export default { Jogo, Mecanica }
