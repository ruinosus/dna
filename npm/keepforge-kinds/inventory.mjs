// The inventory of what each game has, in DNA — one language to search across the factory's games:
//   Game     — one per game: its repository, state, the squad that owns it, the base it is built on, its data folders
//   Mechanic — one per mechanic or set of data: where it lives in the game's repository, which DNA Kind says it and
//              how much (coverage), what that Kind cannot say yet (gaps), what it exports, who owns it
// In a pack: a Mechanic's game is a Game of the pack, its Kind is a Kind DNA knows (or marked `proposed`), and, given
// the game's root, every file in `where` is there.
import { list, obj, str } from './schema.mjs'

const NAME = { type: 'string', pattern: '^[a-z0-9-]+$', description: 'a metadata.name' }
export const AREAS = ['fishing', 'recipe', 'construction', 'gathering', 'combat', 'economy', 'progression', 'npc', 'quest', 'interface', 'weather', 'map', 'save', 'flags', 'monetization', 'text', 'sound', 'art']
export const COVERAGE = ['none', 'partial', 'complete']

const Game = {
  schema: obj(['title', 'repo', 'state', 'squad'], {
    title: str,
    repo: { ...str, description: 'owner/name, or a URL' },
    private: { type: 'boolean' },
    state: { type: 'string', enum: ['active', 'paused', 'prototype'] },
    squad: str,
    base: { ...str, description: 'what it is built on (a kit, a template)' },
    data: list(str, { minItems: 1, description: 'the folders of the repository that hold its data' }),
  }),
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut"><code>${esc(s.repo)}</code>${s.private ? ' · 🔒' : ''} · ${esc(s.state)} · ${esc(s.squad)}${s.base ? ` · ${esc(s.base)}` : ''}</div>${s.data ? `<div>${s.data.map((d) => `<span class="dna-chip">${esc(d)}</span>`).join(' ')}</div>` : ''}`,
}

/** The marks of a Mechanic, as words: what search and the matrix page show and find. */
export const tags = (s) => [s.via && `via ${s.via}`, s.source && s.source !== 'game' && `source ${s.source}`, s.readOnly && 'readOnly', s.status, s.hardcoded && 'hardcoded', s.generated && 'generated', s.doNotCover && 'doNotCover', s.documentOnly && 'documentOnly', s.volume].filter(Boolean)

const Mechanic = {
  // `kind` is required unless the mechanic is never to be covered (doNotCover) or is code (documentOnly): a rule, below
  schema: obj(['title', 'game', 'area', 'summary', 'where', 'coverage'], {
    title: str,
    game: NAME,
    area: { type: 'string', enum: AREAS },
    summary: { ...str, description: 'two lines at most' },
    where: list({ type: 'string', pattern: '^(?!/)(?!.*\\.\\.)[^\\s]+$', description: 'a path from the root of the game repository' }, { minItems: 1 }),
    entries: { type: 'integer', minimum: 0, description: 'how many entries (rows, items) it has' },
    fields: list(str, { minItems: 1 }),
    kind: { type: 'string', pattern: '^[A-Z][A-Za-z]+$', description: 'the DNA Kind that says it' },
    proposed: { type: 'boolean', description: 'the Kind does not exist yet: it is proposed' },
    coverage: { type: 'string', enum: COVERAGE },
    gaps: list(str),
    exports: str,
    owner: str,
    sharedWith: list(NAME, { description: 'the other games (Game names) that share it' }),
    source: { type: 'string', enum: ['game', 'base', 'tool'], description: 'whose data it is: the game, the base it is built on, or a tool' },
    readOnly: { type: 'boolean', description: 'the game cannot change it (a read-only base: a change is a patch, the game reads a mirror)' },
    status: { type: 'string', enum: ['proposed', 'approved'], description: 'its numbers are a proposal or approved' },
    hardcoded: { type: 'boolean', description: 'constants in code, outside the data: to move to data first' },
    volume: { ...str, description: 'its size in words: "126 flags", "~770 keys per language", "11k lines"' },
    generated: { type: 'boolean', description: 'made by a tool (art, a converter): DNA would only read it, or become its source' },
    doNotCover: obj(['reason'], { reason: str }),
    documentOnly: { type: 'boolean', description: 'code or behaviour (a camera, a screen, an AI): documented here, never data' },
    via: { type: 'string', enum: ['table', 'import'], description: 'said by a Table, or by the Kind the importer wrote from the game\'s Config' },
    roundTrip: { type: 'string', enum: ['passed', 'failed'], description: 'the importer\'s round trip: DNA → the game\'s format → the same data' },
    extensions: list(obj(['kind', 'fields'], { kind: { type: 'string', pattern: '^[A-Z][A-Za-z]+$' }, fields: list(str, { minItems: 1 }) }), { description: 'the fields an existing Kind needs to say it' }),
  }),
  rules(s) {
    const e = []
    if ((s.summary || '').split('\n').filter((l) => l.trim()).length > 2 || (s.summary || '').length > 240) e.push({ path: ['spec', 'summary'], msg: 'summary: two lines at most (240 characters)' })
    if (s.roundTrip && !s.via) e.push({ path: ['spec', 'roundTrip'], msg: 'roundTrip is the importer\'s: say via: import (or table)' })
    if (s.via && s.coverage === 'complete' && s.roundTrip !== 'passed') e.push({ path: ['spec', 'coverage'], msg: `via ${s.via}: complete once the round trip passed (roundTrip: passed)` })
    if (s.via === 'table' && s.kind && s.kind !== 'Table') e.push({ path: ['spec', 'kind'], msg: `via table: kind is Table, not ${s.kind}` })
    if (s.coverage === 'complete' && (s.gaps || []).length) e.push({ path: ['spec', 'gaps'], msg: 'coverage complete with gaps: one of them is wrong' })
    if (s.coverage !== 'complete' && s.coverage !== 'none' && !(s.gaps || []).length) e.push({ path: ['spec', 'coverage'], msg: 'coverage partial: say what the Kind does not say (gaps)' })
    if (s.proposed && s.coverage === 'complete') e.push({ path: ['spec', 'proposed'], msg: 'a proposed Kind does not exist yet: the coverage cannot be complete' })
    if (!s.kind && !s.doNotCover && !s.documentOnly) e.push({ path: ['spec'], msg: '`kind` is missing: the DNA Kind that says it (or doNotCover: {reason}, or documentOnly: true for code)' })
    if (s.documentOnly && s.coverage !== 'none') e.push({ path: ['spec', 'coverage'], msg: 'documentOnly: code is documented, not covered: coverage none' })
    if (s.doNotCover && s.coverage !== 'none') e.push({ path: ['spec', 'coverage'], msg: 'doNotCover: a mechanic never to be covered has coverage none' })
    if (s.doNotCover && (s.extensions || []).length) e.push({ path: ['spec', 'extensions'], msg: 'doNotCover with extensions: one of them is wrong' })
    if (s.readOnly && s.source === 'game') e.push({ path: ['spec', 'readOnly'], msg: 'readOnly with source game: the game owns its data; read-only is a base\'s or a tool\'s' })
    if ((s.sharedWith || []).includes(s.game)) e.push({ path: ['spec', 'sharedWith'], msg: `sharedWith names its own game ${s.game}` })
    return e
  },
  refs: (s) => [{ path: ['spec', 'game'], kind: 'Game', id: s.game }],
  // two games may each have their `fish`: a Mechanic's name is unique inside its game
  key: (s, name) => `${s.game}/${name}`,
  packRules(s, find, known, docsOf) {
    const e = []
    ;(s.extensions || []).forEach((x, i) => { if (!known.includes(x.kind)) e.push({ path: ['spec', 'extensions', i, 'kind'], msg: `extensions: ${x.kind} is no Kind DNA knows (an extension is for an existing Kind; a new one is kind + proposed)` }) })
    if (s.kind && !s.proposed && !s.via && !known.includes(s.kind)) e.push({ path: ['spec', 'kind'], msg: `kind ${s.kind}: DNA knows no such Kind (${known.filter((k) => k !== 'Pack').join(', ')}); mark it proposed: true if it is a new one` })
    // the games it is shared with: checked when the pack holds the factory (more than one game), not a squad's one folder
    const games = docsOf('Game').map((d) => d.metadata.name)
    if (games.length > 1) (s.sharedWith || []).forEach((g, i) => { if (!games.includes(g)) e.push({ path: ['spec', 'sharedWith', i], msg: `${JSON.stringify(g)}: no Game has this name in the pack (${games.join(', ')})` }) })
    return e
  },
  // the files of `where`, from the root of the game (checked when that root is given)
  paths: (s) => s.where.map((file, i) => ({ path: ['spec', 'where', i], root: s.game, file })),
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${esc(s.game)} · ${esc(s.area)} · <b>${esc(s.kind ?? '—')}</b>${s.proposed ? ' (proposed)' : ''} · <span class="dna-cov dna-cov-${esc(s.coverage)}">${esc(s.coverage)}</span>${tags(s).map((t) => ` · ${esc(t)}`).join('')}</div><p>${esc(s.summary)}</p>${s.doNotCover ? `<p class="dna-mut">Not to be covered: ${esc(s.doNotCover.reason)}</p>` : ''}`
    + `<div>${s.where.map((o) => `<code class="dna-chip">${esc(o)}</code>`).join(' ')}</div>${s.gaps?.length ? `<h4 class="dna-h">Gaps</h4><ul>${s.gaps.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`
    + `${s.extensions?.length ? `<h4 class="dna-h">Extensions</h4><ul>${s.extensions.map((x) => `<li><b>${esc(x.kind)}</b>: ${esc(x.fields.join(', '))}</li>`).join('')}</ul>` : ''}`,
}

// ---- the old (Portuguese) names, rewritten by dna migrate-names ----------------------------------------------------
const AREA_WAS = { pesca: 'fishing', receita: 'recipe', construcao: 'construction', coleta: 'gathering', combate: 'combat', economia: 'economy', progressao: 'progression', clima: 'weather', mapa: 'map', monetizacao: 'monetization', texto: 'text', som: 'sound', arte: 'art' }
export const KIND_WAS = { Mesa: 'Roundtable', Fluxo: 'Flow', Pesca: 'Fishing', Jogo: 'Game', Mecanica: 'Mechanic', Tabela: 'Table' }
export const migrate = {
  Jogo(doc, h) {
    const spec = h.at(doc.contents, 'spec')
    h.mapValue(h.at(spec, 'state'), { ativo: 'active', pausado: 'paused', prototipo: 'prototype' })
  },
  Mecanica(doc, h) {
    const spec = h.at(doc.contents, 'spec')
    h.renameKeys(spec, { jogo: 'game', resumo: 'summary', onde: 'where', entradas: 'entries', campos: 'fields', proposto: 'proposed', cobertura: 'coverage', lacunas: 'gaps', exporta: 'exports', dono: 'owner', compartilhada: 'sharedWith', fonte: 'source', somenteLeitura: 'readOnly', gerado: 'generated', naoCobrir: 'doNotCover', somenteDocumentar: 'documentOnly', extensoes: 'extensions' })
    h.mapValue(h.at(spec, 'area'), AREA_WAS)
    h.mapValue(h.at(spec, 'coverage'), { nenhuma: 'none', parcial: 'partial', completa: 'complete' })
    h.mapValue(h.at(spec, 'source'), { jogo: 'game', ferramenta: 'tool' })
    h.mapValue(h.at(spec, 'status'), { proposta: 'proposed', aprovado: 'approved' })
    h.mapValue(h.at(spec, 'kind'), KIND_WAS)
    h.renameKeys(h.at(spec, 'doNotCover'), { motivo: 'reason' })
    h.each(h.at(spec, 'extensions'), (x) => { h.renameKeys(x, { campos: 'fields' }); h.mapValue(h.at(x, 'kind'), KIND_WAS) })
  },
}

export default { Game, Mechanic }
