// Tale — a tale told in scenes: a cast, and scenes with a background, layers, characters, lines and music. It becomes a
// page you flip through and a video (skills/tale). A Tale is NOT a user story (Jira, Azure DevOps): it is a narrated
// tale. Same family as an illustrated book: `style` and `cast` have the shape other picture Kinds use.
// File: <name>.tale.dna.yaml
const str = { type: 'string', minLength: 1 }
const list = (items, more) => ({ type: 'array', items, ...more })
const obj = (required, properties, more) => ({ type: 'object', additionalProperties: false, required, properties, ...more })
const unit = { type: 'number', minimum: 0, maximum: 1 }
const at = obj(['x', 'y'], { x: unit, y: unit })
const ANIMATE = ['none', 'bob', 'sway', 'rise', 'pulse']

export const Tale = {
  schema: obj(['title', 'pitch', 'cast', 'scenes'], {
    title: { ...str, description: 'a name' },
    pitch: { ...str, description: 'the tale in one sentence' },
    style: obj([], {
      look: { type: 'string', description: 'the art direction in one sentence' },
      palette: list({ type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }, { minItems: 2, maxItems: 8, description: '2 to 8 hex colors' }),
      avoid: list(str),
    }),
    cast: list(obj(['id', 'name', 'image'], {
      id: str, name: str,
      image: { ...str, description: 'a picture of who it is (a file next to the tale)' },
      look: { type: 'string', description: 'how to draw it' },
      voice: { type: 'string', description: 'how it sounds' },
    }), { minItems: 1 }),
    scenes: list(obj(['id', 'title', 'background', 'alt', 'duration'], {
      id: str, title: str,
      background: { ...str, description: 'the image under everything (a file)' },
      alt: { ...str, description: 'the scene for a screen reader' },
      duration: { type: 'number', exclusiveMinimum: 0, description: 'seconds' },
      transition: { type: 'string', enum: ['turn', 'fade', 'slide'], description: 'how this scene comes in' },
      layers: list(obj(['image', 'at'], { image: str, at, size: { type: 'number', exclusiveMinimum: 0, maximum: 1, description: 'width as a fraction of the scene' }, animate: { type: 'string', enum: ANIMATE }, delay: { type: 'number', minimum: 0 } })),
      characters: list(obj(['cast', 'at'], { cast: { ...str, description: 'a cast id' }, at, size: { type: 'number', exclusiveMinimum: 0, maximum: 1 }, animate: { type: 'string', enum: ANIMATE }, enter: { type: 'string', enum: ['none', 'left', 'right', 'bottom', 'top', 'fade'] } })),
      lines: list(obj(['text', 'by'], { text: str, by: { ...str, description: 'a cast id, or narrator' }, at: { type: 'number', minimum: 0, description: 'the second it appears, inside the duration' }, voice: { type: 'string', description: 'an audio file' } })),
      music: { type: 'string', description: 'an audio file for the scene' },
      next: { type: 'string', description: 'the id of the scene that follows when it is not the next in the list' },
    }), { minItems: 2 }),
  }),
  rules(s) {
    const e = []
    const dup = (items, path, what) => {
      const seen = new Set()
      items.forEach((x, i) => { if (seen.has(x.id)) e.push({ path: [...path, i, 'id'], msg: `${what} id twice: ${x.id}` }); seen.add(x.id) })
    }
    const cast = s.cast || [], scenes = s.scenes || []
    dup(cast, ['spec', 'cast'], 'cast')
    dup(scenes, ['spec', 'scenes'], 'scene')
    const who = new Set(cast.map((c) => c.id)), sceneIds = new Set(scenes.map((x) => x.id))
    scenes.forEach((x, i) => {
      ;(x.characters || []).forEach((c, k) => { if (!who.has(c.cast)) e.push({ path: ['spec', 'scenes', i, 'characters', k, 'cast'], msg: `"${c.cast}" is not in the cast` }) })
      ;(x.lines || []).forEach((l, k) => {
        if (l.by !== 'narrator' && !who.has(l.by)) e.push({ path: ['spec', 'scenes', i, 'lines', k, 'by'], msg: `"${l.by}" is not in the cast (or narrator)` })
        if (l.at !== undefined && typeof x.duration === 'number' && l.at >= x.duration) e.push({ path: ['spec', 'scenes', i, 'lines', k, 'at'], msg: `at ${l.at} is not inside the scene's duration (${x.duration})` })
      })
      if (x.next !== undefined && !sceneIds.has(x.next)) e.push({ path: ['spec', 'scenes', i, 'next'], msg: `"${x.next}" is not a scene of this tale` })
    })
    return e
  },
  draw: (s, doc, esc) => `<div class="dna-title">${esc(s.title)}</div><div class="dna-mut">${esc(s.pitch)}</div>`
    + `<div class="dna-mut">${(s.cast || []).map((c) => esc(c.name)).join(' · ')}</div>`
    + `<ol class="dna-steps">${(s.scenes || []).map((x) => `<li><b>${esc(x.title)}</b> · ${x.duration} s${(x.lines || []).length ? ` · ${x.lines.length} lines` : ''}</li>`).join('')}</ol>`,
}
