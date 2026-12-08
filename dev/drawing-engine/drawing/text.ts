// Spec 2026-10-30 (chalk-talk em texto): the recipe as lines of text — what a ```chalk-talk block in Markdown holds and
// what a person (or a model) writes instead of JSON. parseChalk turns the text into the same recipe the contract checks;
// printChalk turns a recipe back into text. One line is one step; `# chapter` and `> narration` belong to the step that
// follows; indented lines are the steps inside a row, column, grid, when, timeline, table or knowledge_check; `json {…}` holds any
// step as JSON, so nothing is ever without a way to be written. Pure, no dependency.

type Obj = Record<string, unknown>

export class ChalkTextError extends Error {
  line: number
  constructor(line: number, message: string) {
    super(`line ${line}: ${message}`)
    this.line = line
  }
}

// ---------- reading a line ----------

interface Line { no: number; indent: number; tokens: string[]; children: Line[] }

/** Splits on spaces outside quotes; a token keeps its quotes ("a b",3 is one token). */
function tokenize(text: string, no: number): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\' && quoted && i + 1 < text.length) {
      cur += c + text[++i]
      continue
    }
    if (c === '"') quoted = !quoted
    if (/\s/.test(c) && !quoted) {
      if (cur) out.push(cur)
      cur = ''
    } else cur += c
  }
  if (quoted) throw new ChalkTextError(no, 'a quote is not closed.')
  if (cur) out.push(cur)
  return out
}

/** The lines as a tree: a line's children are the more indented lines right after it. */
function treeOf(text: string): Line[] {
  const root: Line = { no: 0, indent: -1, tokens: [], children: [] }
  const stack: Line[] = [root]
  text.split(/\r?\n/).forEach((raw, i) => {
    const no = i + 1
    if (!raw.trim() || raw.trim().startsWith('//')) return
    const indent = raw.length - raw.trimStart().length
    const body = raw.trim()
    // `#`, `>` and `json` keep the rest of the line as it is.
    const tokens = body.startsWith('#') ? ['#', body.slice(1).trim()]
      : body.startsWith('>') ? ['>', body.slice(1).trim()]
        : body.startsWith('json ') ? ['json', body.slice(5).trim()]
          : body.startsWith('|') ? ['|', body]
            : tokenize(body, no)
    const line: Line = { no, indent, tokens, children: [] }
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop()
    stack[stack.length - 1].children.push(line)
    stack.push(line)
  })
  return root.children
}

const isQuoted = (t: string) => t.length >= 2 && t.startsWith('"') && t.endsWith('"')
const unquote = (t: string) => (isQuoted(t) ? t.slice(1, -1).replace(/\\(.)/g, '$1') : t)
const NUMBER = /^-?\d+(\.\d+)?$/

/** A number, or an expression (quoted, or a bare name such as n). */
function value(t: string, no: number): number | string {
  if (NUMBER.test(t)) return Number(t)
  if (isQuoted(t)) return unquote(t)
  if (/^[A-Za-z_][A-Za-z_0-9]*$/.test(t)) return t
  throw new ChalkTextError(no, `expected a number or an expression in quotes, got ${t}.`)
}

/** Splits on commas outside quotes. */
function parts(t: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (const c of t) {
    if (c === '"') quoted = !quoted
    if (c === ',' && !quoted) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out
}

function point(t: string | undefined, no: number): [number | string, number | string] {
  const p = t ? parts(t) : []
  if (p.length !== 2) throw new ChalkTextError(no, `expected a point x,y, got ${t ?? 'nothing'}.`)
  return [value(p[0], no), value(p[1], no)]
}

function range(t: string | undefined, no: number): [number | string, number | string] {
  const m = t?.match(/^(.+?)\.\.(.+)$/)
  if (!m) throw new ChalkTextError(no, `expected a range a..b, got ${t ?? 'nothing'}.`)
  return [value(m[1], no), value(m[2], no)]
}

// ---------- the words ----------

const STEP_WORDS = new Set([
  'text', 'card', 'line', 'arrow', 'highlight', 'polyline', 'polygon', 'curve', 'circle', 'ellipse', 'plot', 'pause', 'row',
  'column', 'grid', 'repeat', 'when', 'move', 'counter', 'axis', 'timeline', 'brace', 'note', 'table', 'bars', 'json', 'chain',
  'animate', 'lottie',
])
const SIDES: Record<string, string> = { 'right-of': 'right', 'left-of': 'left', above: 'above', below: 'below' }
const STYLE = ['color', 'fill', 'roughness', 'bowing', 'fillStyle', 'opacity']
// Keys that may also be written with a space instead of `=` (gap 16, size 44).
const SPACED = new Set(['gap', 'size', 'r', 'rx', 'ry', 'w', 'h', 'columns', 'ms', 'thickness'])
const FLAGS = new Set(['dashed', 'flip', 'noheader', 'wrap'])

/** The `key=value` (or `key value`) words and flags after a step's own words, into the step and its style. */
function attrs(tokens: string[], step: Obj, no: number) {
  const style: Obj = {}
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    let key: string
    let raw: string | undefined
    if (FLAGS.has(t)) {
      if (t === 'dashed') style.dashed = true
      else if (t === 'flip') step.flip = true
      else if (t === 'wrap') step.wrap = true
      else step.header = false
      continue
    }
    const eq = t.indexOf('=')
    if (eq > 0 && !isQuoted(t)) [key, raw] = [t.slice(0, eq), t.slice(eq + 1)]
    else if (SPACED.has(t) && i + 1 < tokens.length) [key, raw] = [t, tokens[++i]]
    else throw new ChalkTextError(no, `did not understand «${t}».`)
    if (key === 'stroke') style.width = Number(raw)
    else if (STYLE.includes(key)) style[key] = NUMBER.test(raw) ? Number(raw) : unquote(raw)
    else if (key === 'nudge') step.nudge = point(raw, no).map(Number)
    else if (key === 'ticks') step.ticks = raw.includes(',') ? parts(raw).map(Number) : Number(raw)
    else if (key === 'labels') step.labels = parts(raw).map(unquote)
    else if (key === 'id' || key === 'anchor' || key === 'font' || key === 'mood' || key === 'along' || key === 'side' || key === 'kind' || key === 'var' || key === 'align' || key === 'label' || key === 'format' || key === 'fn' || key === 'forward' || key === 'back' || key === 'direction') step[key] = unquote(raw)
    else step[key] = value(raw, no)
  }
  if (Object.keys(style).length) step.style = style
  return step
}

/** Reads a placement — `at x,y` or `right-of id` (also left-of, above, below) — from the front of `tokens`. */
function placement(tokens: string[], step: Obj, key: 'at' | 'center', no: number): string[] {
  const [w, arg] = tokens
  if (w === 'at') {
    step[key] = point(arg, no)
    return tokens.slice(2)
  }
  if (w in SIDES) {
    if (!arg || isQuoted(arg)) throw new ChalkTextError(no, `${w} needs the id of an earlier step.`)
    step.place = { to: arg, side: SIDES[w] }
    let rest = tokens.slice(2)
    if (rest[0] === 'gap' || rest[0]?.startsWith('gap=')) {
      const g = rest[0] === 'gap' ? rest[1] : rest[0].slice(4)
      ;(step.place as Obj).gap = Number(g)
      rest = rest.slice(rest[0] === 'gap' ? 2 : 1)
    }
    const align = rest.findIndex((t) => t.startsWith('align='))
    if (align >= 0) {
      ;(step.place as Obj).align = rest[align].slice(6)
      rest = rest.filter((_, i) => i !== align)
    }
    return rest
  }
  return tokens
}

// ---------- the steps ----------

function step(line: Line, props: ReadonlySet<string>): Obj {
  const { no, tokens } = line
  const [w, ...rest] = tokens
  const kids = () => line.children.map((c) => step(c, props))
  const quoted = (t: string | undefined, what: string) => {
    if (!t || !isQuoted(t)) throw new ChalkTextError(no, `${w} needs ${what} in quotes.`)
    return unquote(t)
  }
  const fromTo = (type: string) => {
    if (rest[1] !== '->') throw new ChalkTextError(no, `write ${type} x,y -> x,y.`)
    return { type, from: point(rest[0], no), to: point(rest[2], no) }
  }

  if (w === 'json') {
    try {
      return JSON.parse(rest[0]) as Obj
    } catch {
      throw new ChalkTextError(no, 'the JSON on this line is not valid.')
    }
  }
  // a -> b "label": an arrow between two named steps
  if (rest[0] === '->' && !STEP_WORDS.has(w) && !props.has(w)) {
    const s: Obj = { type: 'link', from: w, to: rest[1] }
    let more = rest.slice(2)
    if (more[0] && isQuoted(more[0])) [s.label, more] = [unquote(more[0]), more.slice(1)]
    return attrs(more, s, no)
  }
  // ana says "…" / ana thinks "…": a balloon
  if (rest[0] === 'says' || rest[0] === 'thinks') {
    const s: Obj = { type: 'balloon', to: w, text: quoted(rest[1], 'what is said'), ...(rest[0] === 'thinks' ? { kind: 'thought' } : {}) }
    return attrs(rest.slice(2), s, no)
  }
  if (props.has(w)) {
    const s: Obj = { type: 'prop', name: w }
    let more = rest
    const word = more[0]
    if (word && !isQuoted(word) && !word.includes('=') && word !== 'at' && !(word in SIDES) && !SPACED.has(word) && !FLAGS.has(word)) [s.id, more] = [word, more.slice(1)]
    more = placement(more, s, 'at', no)
    if (more[0] && isQuoted(more[0])) [s.label, more] = [unquote(more[0]), more.slice(1)]
    return attrs(more, s, no)
  }
  switch (w) {
    case 'text': {
      const s: Obj = { type: 'text', text: quoted(rest[0], 'its text') }
      return attrs(placement(rest.slice(1), s, 'at', no), s, no)
    }
    case 'card': {
      const s: Obj = { type: 'card' }
      let more = placement(rest, s, 'at', no)
      const texts = more.filter(isQuoted).map(unquote)
      more = more.filter((t) => !isQuoted(t))
      if (!texts.length) throw new ChalkTextError(no, 'a card needs a title in quotes.')
      ;[s.title] = texts
      if (texts.length > 1) s.lines = texts.slice(1)
      return attrs(more, s, no)
    }
    case 'line': case 'arrow': case 'highlight':
      return attrs(rest.slice(3), fromTo(w), no)
    case 'brace': {
      const s: Obj = fromTo('brace')
      let more = rest.slice(3)
      if (more[0] && isQuoted(more[0])) [s.label, more] = [unquote(more[0]), more.slice(1)]
      return attrs(more, s, no)
    }
    case 'polyline': case 'polygon': case 'curve': {
      const pts = rest.filter((t) => /,/.test(t) && !t.includes('='))
      return attrs(rest.slice(pts.length), { type: w, points: pts.map((p) => point(p, no)) }, no)
    }
    case 'circle': case 'ellipse': {
      const s: Obj = { type: w }
      return attrs(placement(rest, s, 'center', no), s, no)
    }
    case 'plot': {
      const s: Obj = { type: 'plot', fn: quoted(rest[0], 'the formula') }
      const more: string[] = []
      for (let i = 1; i < rest.length; i++) {
        if (rest[i] === 'domain') s.domain = range(rest[++i], no)
        else if (rest[i] === 'range') s.range = range(rest[++i], no)
        else if (rest[i] === 'box') {
          const b = parts(rest[++i] ?? '')
          if (b.length !== 4) throw new ChalkTextError(no, 'write box x,y,w,h.')
          const [x, y, bw, bh] = b.map((v) => value(v, no))
          s.box = { x, y, w: bw, h: bh }
        } else more.push(rest[i])
      }
      return attrs(more, s, no)
    }
    case 'pause': {
      const s: Obj = { type: 'pause', ms: 600 }
      let more = rest
      if (more[0] && NUMBER.test(more[0])) [s.ms, more] = [Number(more[0]), more.slice(1)]
      if (more[0] === 'ask') [s.ask, more] = [quoted(more[1], 'the question'), more.slice(2)]
      return attrs(more, s, no)
    }
    case 'row': case 'column': case 'grid': case 'chain': {
      const s: Obj = { type: w }
      const more = placement(rest, s, 'at', no)
      attrs(more, s, no)
      s.steps = kids()
      return s
    }
    case 'repeat': {
      const head = rest[0]?.replace(/:$/, '')
      if (!head) throw new ChalkTextError(no, 'write repeat n: <step>.')
      const s: Obj = { type: 'repeat', times: value(head, no) }
      const inline = rest.slice(1)
      if (inline.length) s.step = step({ ...line, tokens: inline, children: [] }, props)
      else if (line.children.length === 1) [s.step] = kids()
      else throw new ChalkTextError(no, 'a repeat holds one step: on the same line after «:», or one line under it.')
      return s
    }
    case 'when': {
      const cond = rest[0]?.replace(/:$/, '')
      if (!cond) throw new ChalkTextError(no, 'write when <condition>:.')
      const inline = rest.slice(1)
      return { type: 'when', if: value(cond, no), steps: inline.length ? [step({ ...line, tokens: inline, children: [] }, props)] : kids() }
    }
    case 'lottie': {
      // lottie <name or ./file.json> [id] at x,y [size=120] [loop=false]
      if (!rest[0]) throw new ChalkTextError(no, 'write lottie <name> at x,y, or lottie ./file.json at x,y.')
      const s: Obj = { type: 'lottie', src: rest[0] }
      let more = rest.slice(1)
      if (more[0] && more[0] !== 'at' && !more[0].includes('=')) [s.id, more] = [more[0], more.slice(1)]
      more = placement(more, s, 'at', no)
      for (const t of more) {
        const [k, v] = t.split('=')
        if (k === 'loop' && (v === 'true' || v === 'false')) s.loop = v === 'true'
        else if (k === 'size' && v) s.size = value(v, no)
        else throw new ChalkTextError(no, `did not understand «${t}» (a lottie takes size=… and loop=false).`)
      }
      return s
    }
    case 'animate': {
      // animate <id> spin|drive|steam|talk|pulse|float|stop [speed=slow|fast]
      if (!rest[0] || !rest[1] || rest[1].includes('=')) throw new ChalkTextError(no, 'write animate <id> spin|drive|steam|talk|pulse|float, or animate <id> stop.')
      const s: Obj = { type: 'animate', target: rest[0], effect: rest[1] }
      for (const t of rest.slice(2)) {
        const [k, v] = t.split('=')
        if (k === 'speed' && v) s.speed = v
        else throw new ChalkTextError(no, `did not understand «${t}» (an animate takes speed=slow or speed=fast).`)
      }
      return s
    }
    case 'move': {
      if (rest[1] !== 'to') throw new ChalkTextError(no, 'write move <id> to x,y.')
      return attrs(rest.slice(3), { type: 'move', target: rest[0], to: point(rest[2], no) }, no)
    }
    case 'counter': {
      const s: Obj = { type: 'counter' }
      let more = placement(rest, s, 'at', no)
      s.value = value(more[0] ?? '', no)
      more = more.slice(1)
      if (more[0] && isQuoted(more[0])) [s.format, more] = [unquote(more[0]), more.slice(1)]
      return attrs(more, s, no)
    }
    case 'axis': case 'timeline': {
      const s: Obj = fromTo(w)
      let more = rest.slice(3)
      if (more[0] !== 'domain') throw new ChalkTextError(no, `write ${w} x,y -> x,y domain a..b.`)
      s.domain = range(more[1], no)
      more = more.slice(2)
      if (w === 'timeline') {
        s.marks = line.children.map((c) => {
          const [m, at, label, text] = c.tokens
          if (m !== 'mark') throw new ChalkTextError(c.no, 'under a timeline, write mark <when> "label" "text".')
          return { at: value(at ?? '', c.no), ...(label ? { label: unquote(label) } : {}), ...(text ? { text: unquote(text) } : {}) }
        })
      }
      return attrs(more, s, no)
    }
    case 'note': {
      const s: Obj = { type: 'note' }
      let more = placement(rest, s, 'at', no)
      s.text = quoted(more[0], 'its text')
      if (more[1] !== '->') throw new ChalkTextError(no, 'write note at x,y "text" -> <id or x,y>.')
      const target = more[2] ?? ''
      if (/,/.test(target)) s.point = point(target, no)
      else s.to = target
      more = more.slice(3)
      return attrs(more, s, no)
    }
    case 'table': {
      const s: Obj = { type: 'table' }
      attrs(placement(rest, s, 'at', no), s, no)
      s.rows = line.children.map((c) => {
        if (c.tokens[0] !== '|') throw new ChalkTextError(c.no, 'under a table, write rows as | a | b |.')
        return c.tokens[1].replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())
      })
      return s
    }
    case 'bars': {
      const s: Obj = { type: 'bars' }
      const more: string[] = []
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === 'box') {
          const b = parts(rest[++i] ?? '')
          if (b.length !== 4) throw new ChalkTextError(no, 'write box x,y,w,h.')
          const [x, y, bw, bh] = b.map((v) => value(v, no))
          s.box = { x, y, w: bw, h: bh }
        } else if (rest[i] === 'values') s.values = parts(rest[++i] ?? '').map((v) => value(v, no))
        else if (rest[i] === 'labels') s.labels = parts(rest[++i] ?? '').map(unquote)
        else more.push(rest[i])
      }
      return attrs(more, s, no)
    }
  }
  throw new ChalkTextError(no, `«${w}» is not a step, a prop or an id followed by -> / says.`)
}

/** Onda B: `a -> b "label" -> c "label" [attrs]` — a link per arrow, each label (optional) after its end; the words
 * after the last end go on every link. */
function links(line: Line): Obj[] {
  const { no, tokens } = line
  const out: Obj[] = []
  let from = tokens[0]
  let i = 1
  while (tokens[i] === '->') {
    const to = tokens[i + 1]
    if (!to || isQuoted(to)) throw new ChalkTextError(no, 'write a -> b "label" -> c "label".')
    const s: Obj = { type: 'link', from, to }
    i += 2
    if (tokens[i] && isQuoted(tokens[i])) s.label = unquote(tokens[i++])
    out.push(s)
    from = to
  }
  const more = tokens.slice(i)
  return out.map((s) => attrs([...more], s, no))
}

/** Onda B: one shape of a `define`, on the figure's grid: whole numbers from 0 to 100, y down, standing at 50,100. */
function figureShape(line: Line): Obj {
  const { no, tokens } = line
  const [kind, ...rest] = tokens
  const grid = (t: string | undefined) => {
    const m = t?.match(/^(\d{1,3}),(\d{1,3})$/)
    if (!m || Number(m[1]) > 100 || Number(m[2]) > 100) throw new ChalkTextError(no, `on a figure's grid a point is two whole numbers from 0 to 100, like 24,48 (got ${t ?? 'nothing'}).`)
    return [Number(m[1]), Number(m[2])]
  }
  const shape: Obj = { kind }
  let more = rest
  if (kind === 'circle') {
    if (more[0] === 'at') more = more.slice(1)
    shape.c = grid(more[0])
    more = more.slice(1)
  } else if (kind === 'polygon' || kind === 'polyline' || kind === 'curve') {
    const pts = more.filter((t) => t.includes(',') && !t.includes('='))
    shape.points = pts.map(grid)
    more = more.slice(pts.length)
  } else throw new ChalkTextError(no, `a figure is made of polygon, polyline, curve and circle lines, not «${kind}».`)
  for (const t of more) {
    const [k, v] = t.split('=')
    if (k === 'fill' && v) shape.fill = unquote(v)
    else if (k === 'r' && v && /^\d{1,3}$/.test(v)) shape.r = Number(v)
    else throw new ChalkTextError(no, `did not understand «${t}» in a figure (only fill=… and, on a circle, r=…).`)
  }
  return shape
}

// ---------- the recipe ----------

/** The recipe a ```chalk-talk text describes (not yet checked: give it to validateScene). `props` are the prop names. */
export function parseChalk(text: string, props: Iterable<string>): Obj {
  const names = new Set(props)
  const scene: Obj = { id: 'explainer', title: '', width: 900, height: 560 }
  const steps: Obj[] = []
  let chapter: string | undefined
  let say: string | undefined
  for (const line of treeOf(text)) {
    const { no, tokens } = line
    const [w, ...rest] = tokens
    const one = (what: string) => {
      if (!rest[0]) throw new ChalkTextError(no, `${w} needs ${what}.`)
      return unquote(rest.join(' '))
    }
    // A line that goes on with ->, says or thinks is a step, whatever its first word (an id may be called title).
    const header = !['->', 'says', 'thinks'].includes(rest[0])
    switch (header ? w : '') {
      case '#': chapter = rest[0]; continue
      case '>': say = rest[0]; continue
      case 'title': scene.title = one('a title'); continue
      case 'id': scene.id = one('an id'); continue
      case 'category': scene.category = one('a category'); continue
      case 'theme': scene.theme = one('paper, chalkboard or business'); continue
      case 'locale': scene.locale = one('a language tag'); continue
      case 'kind': scene.kind = one('what the drawing is for'); continue
      case 'source': scene.source = one('where the numbers come from'); continue
      case 'background': scene.background = one('dots, grid or plain'); continue
      case 'size': {
        const m = rest[0]?.match(/^(\d+)x(\d+)$/)
        if (!m) throw new ChalkTextError(no, 'write size 900x560.')
        ;[scene.width, scene.height] = [Number(m[1]), Number(m[2])]
        continue
      }
      case 'param': {
        // param n "label" 1..8 [step=1] = 3
        const [name, label, span, ...more] = rest
        const [min, max] = range(span, no).map(Number)
        const p: Obj = { label: unquote(label ?? ''), min, max, step: 1, value: min }
        for (let i = 0; i < more.length; i++) {
          if (more[i].startsWith('step=')) p.step = Number(more[i].slice(5))
          else if (more[i] === '=') p.value = Number(more[++i])
          else throw new ChalkTextError(no, `did not understand «${more[i]}».`)
        }
        scene.params = { ...(scene.params as Obj), [name]: p }
        continue
      }
      case 'switch': {
        const [name, label, on] = rest
        scene.switches = { ...(scene.switches as Obj), [name]: { label: unquote(label ?? ''), on: on === 'on' } }
        continue
      }
      case 'var': {
        if (rest[1] !== '=') throw new ChalkTextError(no, 'write var name = value.')
        scene.vars = { ...(scene.vars as Obj), [rest[0]]: value(rest[2] ?? '', no) }
        continue
      }
      case 'learning': {
        const [part, t] = rest
        if (!['goal', 'question', 'answer', 'caveat'].includes(part)) throw new ChalkTextError(no, 'write learning goal|question|answer|caveat "…".')
        scene.learning = { ...(scene.learning as Obj), [part]: unquote(t ?? '') }
        continue
      }
      case 'define': {
        // define <name> + indented shapes on the figure's 0–100 grid; from here on the name is a prop
        const name = rest[0]
        if (!name) throw new ChalkTextError(no, 'write define <name> and its shapes under it.')
        scene.defs = { ...(scene.defs as Obj), [name]: { shapes: line.children.map(figureShape) } }
        names.add(name)
        continue
      }
      case 'quiz': // DNA 2.2.0: the name before, still read
      case 'knowledge_check': {
        scene.knowledge_check = {
          question: unquote(rest[0] ?? ''),
          options: line.children.map((c) => {
            const [mark, ...words] = c.tokens
            if (mark !== '*' && mark !== '-') throw new ChalkTextError(c.no, 'under a knowledge_check, write * right option -- why, or - wrong option -- why.')
            const body = words.map(unquote).join(' ')
            const [t, why = ''] = body.split(/\s+--\s+/)
            return { text: t.trim(), right: mark === '*', why: why.trim() }
          }),
        }
        continue
      }
    }
    // a -> b "label" -> c "label": one link per arrow, each label right after its arrow's end
    const made = rest[0] === '->' && rest.indexOf('->', 1) > 0 ? links(line) : [step(line, names)]
    const [s] = made
    if (chapter !== undefined) [s.chapter, chapter] = [chapter, undefined]
    if (say !== undefined) [s.say, say] = [say, undefined]
    steps.push(...made)
  }
  scene.steps = steps
  return scene
}

// ---------- the text of a recipe ----------

const q = (s: unknown) => `"${String(s).replace(/(["\\])/g, '\\$1')}"`
const num = (v: unknown) => (typeof v === 'number' ? String(v) : /^[A-Za-z_][A-Za-z_0-9]*$/.test(String(v)) && !NUMBER.test(String(v)) ? String(v) : q(v))
const pt = (p: unknown) => (p as unknown[]).map(num).join(',')

/** The style and the common fields as `key=value` words; null when one cannot be written that way. */
function printAttrs(s: Obj, skip: string[]): string[] | null {
  const out: string[] = []
  for (const [k, v] of Object.entries(s)) {
    if (skip.includes(k) || ['type', 'chapter', 'say'].includes(k)) continue
    if (k === 'style') {
      for (const [sk, sv] of Object.entries(v as Obj)) {
        if (sk === 'dashed') {
          if (sv === true) out.push('dashed')
        } else if (sk === 'width') out.push(`stroke=${sv}`)
        else if (STYLE.includes(sk)) out.push(`${sk}=${typeof sv === 'number' ? sv : q(sv)}`)
        else return null
      }
    } else if (k === 'nudge') out.push(`nudge=${(v as number[]).join(',')}`)
    else if (k === 'flip' || k === 'wrap') {
      if (v === true) out.push(k)
    } else if (typeof v === 'number' || typeof v === 'string') out.push(`${k}=${typeof v === 'number' ? v : num(v)}`)
    else return null
  }
  return out
}

function place(s: Obj, key: 'at' | 'center'): string {
  const p = s.place as Obj | undefined
  if (!p) return `at ${pt(s[key])}`
  return [`${Object.keys(SIDES).find((w) => SIDES[w] === p.side)} ${p.to}`, p.gap !== undefined ? `gap ${p.gap}` : '', p.align ? `align=${p.align}` : ''].filter(Boolean).join(' ')
}

function printStep(s: Obj, props: ReadonlySet<string>, indent: string): string[] {
  const json = () => [`${indent}json ${JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'chapter' && k !== 'say')))}`]
  const line = (head: string, skip: string[]) => {
    const a = printAttrs(s, skip)
    return a ? [`${indent}${[head, ...a].join(' ')}`] : json()
  }
  // A placed step's at/center is [0, 0], filled by the contract: not written.
  const placedSkip = s.place ? ['at', 'center', 'place'] : ['at', 'center']
  switch (s.type) {
    case 'prop':
      if (!props.has(String(s.name)) || (s.id && !/^[A-Za-z_][\w-]*$/.test(String(s.id)))) return json()
      return line([s.name, s.id ?? '', place(s, 'at'), s.label !== undefined ? q(s.label) : ''].filter(Boolean).join(' '), ['name', 'id', 'label', ...placedSkip])
    case 'text':
      return line(`text ${q(s.text)} ${place(s, 'at')}`, ['text', ...placedSkip])
    case 'circle': case 'ellipse':
      return line(`${s.type} ${place(s, 'center')}`, placedSkip)
    case 'line': case 'arrow': case 'highlight':
      return line(`${s.type} ${pt(s.from)} -> ${pt(s.to)}`, ['from', 'to'])
    case 'polyline': case 'polygon': case 'curve':
      return line(`${s.type} ${(s.points as unknown[]).map(pt).join(' ')}`, ['points'])
    case 'link':
      return line(`${s.from} -> ${s.to}${s.label !== undefined ? ` ${q(s.label)}` : ''}`, ['from', 'to', 'label'])
    case 'lottie':
      return [`${indent}lottie ${s.src}${s.id ? ` ${s.id}` : ''} at ${pt(s.at)}${s.size !== undefined ? ` size=${num(s.size)}` : ''}${s.loop === false ? ' loop=false' : ''}`]
    case 'animate':
      return [`${indent}animate ${s.target} ${s.effect}${s.speed ? ` speed=${s.speed}` : ''}`]
    case 'balloon':
      return line(`${s.to} ${s.kind === 'thought' ? 'thinks' : 'says'} ${q(s.text)}`, ['to', 'text', 'kind'])
    case 'counter':
      return line(`counter ${place(s, 'at')} ${num(s.value)}${s.format !== undefined ? ` ${q(s.format)}` : ''}`, ['value', 'format', ...placedSkip])
    case 'plot': {
      const b = s.box as Obj
      const r = (v: unknown) => (v as unknown[]).map(num).join('..')
      return line(`plot ${q(s.fn)} domain ${r(s.domain)} range ${r(s.range)} box ${[b.x, b.y, b.w, b.h].map(num).join(',')}`, ['fn', 'domain', 'range', 'box'])
    }
    case 'pause':
      return line(`pause ${s.ms}${s.ask !== undefined ? ` ask ${q(s.ask)}` : ''}`, ['ms', 'ask'])
    case 'repeat': {
      const inner = printStep(s.step as Obj, props, '')
      if (inner.length !== 1 || (s.step as Obj).chapter || (s.step as Obj).say) return json()
      const head = printAttrs(s, ['times', 'step'])
      return head && !head.length ? [`${indent}repeat ${num(s.times)}: ${inner[0]}`] : json()
    }
    case 'row': case 'column': case 'grid': case 'chain': {
      const head = line(`${s.type} ${place(s, 'at')}`, ['steps', ...placedSkip])
      if (head[0].trimStart().startsWith('json')) return head
      return [...head, ...(s.steps as Obj[]).flatMap((c) => printStep(c, props, `${indent}  `))]
    }
    case 'when': {
      const head = printAttrs(s, ['if', 'steps'])
      if (!head || head.length) return json()
      return [`${indent}when ${num(s.if)}:`, ...(s.steps as Obj[]).flatMap((c) => printStep(c, props, `${indent}  `))]
    }
    default:
      return json()
  }
}

/** The recipe as ```chalk-talk text; parseChalk of it gives the same recipe back. */
export function printChalk(scene: Obj, props: Iterable<string>): string {
  const names = new Set(props)
  for (const name of Object.keys((scene.defs ?? {}) as Obj)) names.add(name)
  const out: string[] = []
  if (scene.id !== undefined) out.push(`id ${scene.id}`)
  if (scene.title !== undefined) out.push(`title ${scene.title}`)
  for (const k of ['kind', 'category', 'theme', 'locale', 'background']) if (scene[k] !== undefined) out.push(`${k} ${scene[k]}`)
  if (scene.source !== undefined) out.push(`source ${q(scene.source)}`)
  if (scene.width !== 900 || scene.height !== 560) out.push(`size ${scene.width}x${scene.height}`)
  for (const [k, p] of Object.entries((scene.params ?? {}) as Record<string, Obj>)) {
    out.push(`param ${k} ${q(p.label)} ${p.min}..${p.max}${p.step !== 1 ? ` step=${p.step}` : ''} = ${p.value}`)
  }
  for (const [k, sw] of Object.entries((scene.switches ?? {}) as Record<string, Obj>)) out.push(`switch ${k} ${q(sw.label)} ${sw.on ? 'on' : 'off'}`)
  for (const [k, v] of Object.entries((scene.vars ?? {}) as Obj)) out.push(`var ${k} = ${num(v)}`)
  for (const [k, v] of Object.entries((scene.learning ?? {}) as Obj)) out.push(`learning ${k} ${q(v)}`)
  for (const [name, def] of Object.entries((scene.defs ?? {}) as Record<string, { shapes: Obj[] }>)) {
    out.push('', `define ${name}`)
    for (const sh of def.shapes) {
      const fill = sh.fill !== undefined ? ` fill=${sh.fill}` : ''
      out.push(sh.kind === 'circle' ? `  circle at ${(sh.c as number[]).join(',')} r=${sh.r}${fill}` : `  ${sh.kind} ${(sh.points as number[][]).map((p) => p.join(',')).join(' ')}${fill}`)
    }
  }
  for (const s of (scene.steps ?? []) as Obj[]) {
    // A blank line before each new idea (a chapter or a narration) keeps the text readable.
    if (s.chapter !== undefined || s.say !== undefined) out.push('')
    if (s.chapter !== undefined) out.push(`# ${s.chapter}`)
    if (s.say !== undefined) out.push(`> ${s.say}`)
    out.push(...printStep(s, names, ''))
  }
  const check = scene.knowledge_check as { question: string; options: { text: string; right: boolean; why: string }[] } | undefined
  if (check) {
    out.push('', `knowledge_check ${q(check.question)}`)
    for (const o of check.options) out.push(`  ${o.right ? '*' : '-'} ${o.text} -- ${o.why}`)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n'
}
