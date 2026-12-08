// Spec 2026-10-28 (Ponte): the recipe — what a model writes and the notebook draws. Numbers are literals or
// expressions (text) over params and vars. Brought from the ponte-desenho prototype; receita.md is its authoring guide.
// Spec 2026-10-29 (evoluir o desenho), front 2: props, repeat, when, switches, move, link and counter.
// Spec 2026-10-30 (chalk-talk, onda 1): place, row, column, grid, axis and timeline — positions said in relation to
// what is already drawn, so a recipe needs fewer coordinates worked out by hand.
// Spec 2026-10-30 (chalk-talk, onda 2): balloon, brace, note, table, bars, eleven props and a person's mood.
import { WORDS } from './expr'
import { hasFace, isPropName, MOODS, PROP_ALIASES, PROP_NAMES, propKey, type Mood } from './props'

export type Num = number | string;
export type Point = [Num, Num];

export interface Style {
  color?: string;
  width?: number;
  /** 0 = ruler, 1 = steady hand, 2+ = scribble */
  roughness?: number;
  bowing?: number;
  fill?: string;
  fillStyle?: 'hachure' | 'solid' | 'zigzag' | 'cross-hatch' | 'dots';
  dashed?: boolean;
  opacity?: number;
}

interface BaseStep {
  id?: string;
  chapter?: string;
  style?: Style;
  /** The narration shown (and later spoken) when the step starts. */
  say?: string;
  /** Pace of the beat this step starts: 1000–1600 ms, or 0 for at once. */
  duration?: number;
  /** Spec 2026-10-29 (editar no papel): moved on the paper — added to its place after the expressions are worked out. */
  nudge?: [number, number];
  /** Onda 1: the step's box set beside an earlier `id` instead of at its own coordinates (then `at`/`center` may go). */
  place?: Place;
}

export type Side = 'below' | 'above' | 'left' | 'right';
export type Align = 'center' | 'start' | 'end';

export interface Place {
  to: string;
  side: Side;
  /** Room between the two boxes, 24 by default. */
  gap?: number;
  /** Along the side: centred on `to`, or lined up with its start (left/top) or end (right/bottom). */
  align?: Align;
}

export type Step =
  | (BaseStep & { type: 'card'; at: Point; w: Num; h: Num; title: string; lines?: string[] })
  | (BaseStep & { type: 'line'; from: Point; to: Point })
  | (BaseStep & { type: 'arrow'; from: Point; to: Point })
  | (BaseStep & { type: 'polyline'; points: Point[] })
  | (BaseStep & { type: 'polygon'; points: Point[] })
  | (BaseStep & { type: 'curve'; points: Point[] })
  | (BaseStep & { type: 'circle'; center: Point; r: Num })
  | (BaseStep & { type: 'ellipse'; center: Point; rx: Num; ry: Num })
  | (BaseStep & {
      type: 'plot';
      /** An expression of `var` (x by default). E.g. "1000*(1+r)^x" */
      fn: string;
      var?: string;
      domain: [Num, Num];
      range: [Num, Num];
      box: { x: Num; y: Num; w: Num; h: Num };
      samples?: number;
    })
  | (BaseStep & {
      type: 'text';
      at: Point;
      /** Takes {expr} and {expr:digits}. */
      text: string;
      size?: number;
      font?: 'hand' | 'body';
      anchor?: 'start' | 'middle' | 'end';
      rotate?: number;
    })
  | (BaseStep & { type: 'highlight'; from: Point; to: Point; thickness?: number })
  /** Onda 3: with `ask`, the explainer stops on a question until the person asks for the rest. */
  | (BaseStep & { type: 'pause'; ms: number; ask?: string })
  /** A thing from the closed library (drawing/props.ts); `at` is its bottom centre, `size` its box (80 by default). */
  | (BaseStep & { type: 'prop'; /** a PropName, or an old Portuguese alias of one */ name: string; at: Point; size?: Num; label?: string; flip?: boolean; /** onda 2: a face on a person */ mood?: Mood })
  /** The step drawn `times` times (up to 50); `i` (0 to n-1) is a value in its expressions. Inside, an `id` becomes `id-i`. */
  | (BaseStep & { type: 'repeat'; times: Num; step: Step })
  /** The steps drawn only when the condition is true (non-zero). */
  | (BaseStep & { type: 'when'; if: Num; steps: Step[] })
  /** The element with the `id` `target` goes to `to`: its anchor (`at`, `center`, `from` or first point) lands there. */
  | (BaseStep & { type: 'move'; target: string; to: Point; along?: 'line' | 'curve'; ms?: number })
  /** Animação (spec 2026-11-01): the element `target` (by id) starts moving in place — `effect` one of MOTIONS — from
   * this step on, until an `animate … stop`; only a prop's drawing moves, not its label. */
  | (BaseStep & { type: 'animate'; target: string; effect: Motion | 'stop'; speed?: 'slow' | 'fast' })
  /** Lottie (spec 2026-11-01): a ready-made animation — `src` names one of the recipe's `lotties` — in a square of
   * `size` (120) centred at `at`. Without its data (a block in Markdown) the engine draws where it would play. */
  | (BaseStep & { type: 'lottie'; src: string; at: Point; size?: Num; loop?: boolean })
  /** An arrow from the edge of one element to the edge of another, both by `id`. */
  | (BaseStep & { type: 'link'; from: string; to: string; label?: string })
  /** A number that counts from 0 to `value` while its beat is drawn; `format` shows it as `{v}` (e.g. "R$ {v:0}"). */
  | (BaseStep & { type: 'counter'; at: Point; value: Num; format?: string; size?: number; anchor?: 'start' | 'middle' | 'end' })
  /** Onda 1: the steps inside side by side (row), one under the other (column) or in `columns` (grid), measured, from the top-left corner `at`; their own coordinates are not used. */
  | (BaseStep & { type: 'row' | 'column'; at: Point; gap?: number; align?: Align; steps: Step[] })
  | (BaseStep & { type: 'grid'; at: Point; columns: number; gap?: number; steps: Step[] })
  /** Onda B: the steps inside in a line from the top-left corner `at`, spread over the paper (`gap` "auto") or `gap`
   * apart, each joined to the next by an arrow; `forward` and `back` add a long arrow each way under the line (beside
   * it, going `down`), with that label; `wrap` goes on in more lines; `size` is the size of the props that have none. */
  | (BaseStep & { type: 'chain'; at: Point; steps: Step[]; gap?: number | 'auto'; direction?: 'right' | 'down'; wrap?: boolean; forward?: string; back?: string; size?: Num })
  /** Onda 1: a line with an arrowhead, marks along `domain` and their numbers (in the recipe's locale). */
  | (BaseStep & { type: 'axis'; from: Point; to: Point; domain: [Num, Num]; ticks?: number | number[]; label?: string; format?: string })
  /** Onda 1: a line of time over `domain`; each mark at its place, `label` above and `text` under it. */
  | (BaseStep & { type: 'timeline'; from: Point; to: Point; domain: [Num, Num]; marks: { at: Num; label?: string; text?: string }[] })
  /** Onda 2: what the element `to` says (speech) or thinks (thought), in a bubble on its `side` (above by default), the text wrapped to `width`. */
  | (BaseStep & { type: 'balloon'; to: string; text: string; side?: Side; kind?: 'speech' | 'thought'; width?: number; size?: number })
  /** Onda 2: a curly brace from `from` to `to`, bulging under (or left of) the line — the other way with `flip` — with a label outside it. */
  | (BaseStep & { type: 'brace'; from: Point; to: Point; label?: string; flip?: boolean })
  /** Onda 2: a handwritten note at `at` with a curved arrow to the element `to` (by id) or to the point `point`. */
  | (BaseStep & { type: 'note'; at: Point; text: string; to?: string; point?: Point; size?: number })
  /** Onda 2: a table from its top-left corner; the first row is the header unless `header` is false. Cells take {expr}. */
  | (BaseStep & { type: 'table'; at: Point; rows: string[][]; header?: boolean; size?: number })
  /** Onda 2: bars of `values` in `box`, up to `max` (the largest value by default), each value above its bar and its label under. */
  | (BaseStep & { type: 'bars'; box: { x: Num; y: Num; w: Num; h: Num }; values: Num[]; labels?: string[]; max?: Num; format?: string });

export type StepType = Step['type'];

/** Animação (spec 2026-11-01): the motions a drawn element can keep in place. */
export const MOTIONS = ['spin', 'drive', 'steam', 'talk', 'pulse', 'float'] as const;
export type Motion = (typeof MOTIONS)[number];

export interface Param {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

/** A yes/no the person toggles beside the values; in expressions it is 1 (on) or 0 (off). */
export interface Switch {
  label: string;
  on: boolean;
}

/** back-of-napkin (spec 2026-11-01): what a drawing is for. An explainer (the default) is visual-explainer's; the others
 * are visual-pitch's, each with its arc of chapters. DNA 2.2.0: `lesson`, the explainer's name before, is still read. */
export const KINDS = ['explainer', 'pitch', 'arch', 'decision', 'data', 'timeline', 'story'] as const;
export type Kind = (typeof KINDS)[number];
const OLD_KINDS: Record<string, Kind> = { lesson: 'explainer' };

export interface Scene {
  id: string;
  /** What the drawing is for (explainer when absent). */
  kind?: Kind;
  /** Where the numbers come from (expected in a `data` drawing). */
  source?: string;
  title: string;
  width: number;
  height: number;
  background?: 'dots' | 'grid' | 'plain';
  category?: string;
  /** Spec 2026-10-30 (chalk-talk): the language of the texts (BCP 47, e.g. "en-US"); numbers in texts follow it. pt-BR when absent. */
  locale?: string;
  learning?: { goal: string; question: string; answer: string; caveat: string };
  /** Onda 3: drawn on paper (the default) or in chalk on a board. */
  theme?: 'paper' | 'chalkboard' | 'business';
  /** Onda 3: the knowledge check at the end — 2 to 4 options, exactly one right, each with why. DNA 2.2.0: `quiz` before,
   * still read (validateScene moves it here). */
  knowledge_check?: { question: string; options: { text: string; right: boolean; why: string }[] };
  params?: Record<string, Param>;
  /** Derived values, computed in order. E.g. { "c": "sqrt(a^2+b^2)" } */
  vars?: Record<string, Num>;
  switches?: Record<string, Switch>;
  /** Onda B: the recipe's own figures (`define`), used by name as props; shapes on a 0–100 grid, y down, the figure
   * standing at (50, 100). */
  defs?: Record<string, FigureDef>;
  /** Lottie: the animations the `lottie` steps play, by name (the build puts them here). */
  lotties?: Record<string, unknown>;
  /** Credits the explainer shows (the animations of a pack under CC BY, for one). */
  credits?: string[];
  steps: Step[];
}

/** Onda B: one shape of a figure made in the recipe, on a 0–100 grid (whole numbers, y down). */
export type FigureShape =
  | { kind: 'polygon' | 'polyline' | 'curve'; points: [number, number][]; fill?: string }
  | { kind: 'circle'; c: [number, number]; r: number; fill?: string };
export interface FigureDef { shapes: FigureShape[] }
export const MAX_DEFS = 8;
export const MAX_LOTTIES = 6;
export const MAX_LOTTIE_CHARS = 200_000;
export const MAX_LOTTIES_CHARS = 600_000;
export const MAX_DEF_SHAPES = 24;

/** The controls' values the reviewer draws: the defaults, each switch flipped, then each control alone at its ends (at
 * most 9). Here since back-of-napkin 0.1.0 (bars scale over them); review.ts still exports it. */
export function combinations(scene: Scene): Record<string, number>[] {
  const params = Object.entries(scene.params ?? {});
  const base = defaultValues(scene);
  const out = [base];
  for (const k of Object.keys(scene.switches ?? {})) if (out.length < 9) out.push({ ...base, [k]: base[k] ? 0 : 1 });
  for (const [k, p] of params) {
    for (const v of [p.min, p.max]) if (v !== p.value && out.length < 9) out.push({ ...base, [k]: v });
  }
  return out;
}

/** The values a notebook starts with: each param's value and each switch as 1 or 0 (what `render` takes as `values`). */
export function defaultValues(scene: Scene): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [k, p] of Object.entries(scene.params ?? {})) values[k] = p.value;
  for (const [k, s] of Object.entries(scene.switches ?? {})) values[k] = s.on ? 1 : 0;
  return values;
}

const STEP_TYPES: StepType[] = [
  'card', 'line', 'arrow', 'polyline', 'polygon', 'curve', 'circle', 'ellipse', 'plot', 'text', 'highlight', 'pause',
  'prop', 'repeat', 'when', 'move', 'link', 'counter', 'row', 'column', 'grid', 'axis', 'timeline', 'balloon', 'brace', 'note',
  'table', 'bars', 'chain', 'animate', 'lottie',
];

/** The steps a `place` (or an arrangement) can put somewhere: they have one point of their own. */
export const PLACEABLE: StepType[] = ['text', 'prop', 'card', 'counter', 'circle', 'ellipse'];
const ARRANGEMENTS = ['row', 'column', 'grid', 'chain'];

const MAX_REPEAT = 50;

function object(value: unknown, name: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name}: expected an object.`);
}

function text(value: unknown, name: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2000) {
    throw new Error(`${name}: expected text of 1 to 2000 characters.`);
  }
}

function finite(value: unknown, name: string, min = -10000, max = 10000): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name}: expected a number between ${min} and ${max}.`);
  }
}

function numeric(value: unknown, name: string) {
  if (typeof value === 'string') {
    text(value, name);
    if (value.length > 300) throw new Error(`${name}: expression too long.`);
  } else finite(value, name);
}

function point(value: unknown, name: string) {
  if (!Array.isArray(value) || value.length !== 2) throw new Error(`${name}: expected [x, y].`);
  value.forEach((v, i) => numeric(v, `${name}[${i}]`));
}

function optionalText(value: unknown, name: string) {
  if (value !== undefined) text(value, name);
}

function choice(value: unknown, choices: readonly string[], name: string) {
  if (value !== undefined && (typeof value !== 'string' || !choices.includes(value))) {
    throw new Error(`${name}: choose one of ${choices.join(', ')}.`);
  }
}

function identifier(key: string) {
  if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(key) || ['__proto__', 'constructor', 'prototype', ...WORDS].includes(key)) {
    throw new Error(`Invalid variable name: "${key}".`);
  }
}

// The ids drawn so far (a move or a link must name one drawn before it); inside a repeat an id `x` becomes `x-0`, `x-1`…
interface Ids { exact: Set<string>; repeated: Set<string>; count: number; /** onda B: the recipe's own figures */ figures: Set<string> }

const known = (ids: Ids, id: string) =>
  id.includes('{') || ids.exact.has(id) || [...ids.repeated].some((r) => id.startsWith(`${r}-`) && /^\d+$/.test(id.slice(r.length + 1)));

type Inside = 'repeat' | 'when' | 'row' | 'column' | 'grid' | 'chain' | null;

// A placed step (or one inside an arrangement) needs no point: the contract fills it with [0, 0], measured and moved
// when drawn.
function pointOrPlaced(step: Record<string, unknown>, key: 'at' | 'center', name: string, placed: boolean) {
  if (placed && step[key] === undefined) step[key] = [0, 0];
  point(step[key], `${name}.${key}`);
}

function validateStep(step: unknown, name: string, ids: Ids, inside: Inside, inRow = false): void {
  object(step, name);
  if (++ids.count > 500) throw new Error(`${name}: a recipe draws at most 500 steps, counting those inside repeat and when.`);
  if (inside) {
    for (const key of ['chapter', 'say', 'duration']) {
      if (step[key] !== undefined) throw new Error(`${name}.${key}: put it on the ${inside} step itself, not on a step inside it.`);
    }
    if (step.type === 'pause') throw new Error(`${name}: a pause cannot go inside ${inside}.`);
    if (step.type === 'repeat' && inside === 'repeat') throw new Error(`${name}: a repeat cannot go inside another repeat.`);
    if (ARRANGEMENTS.includes(inside) && step.place !== undefined) throw new Error(`${name}.place: the ${inside} places the steps inside it.`);
  }
  if (!STEP_TYPES.includes(step.type as StepType)) throw new Error(`${name}: unknown type "${step.type}".`);
  for (const key of ['id', 'say', 'chapter']) optionalText(step[key], `${name}.${key}`);
  if (step.duration !== undefined) finite(step.duration, `${name}.duration`, 0, 30000);
  if (step.nudge !== undefined) {
    if (['pause', 'move', 'link', 'animate'].includes(step.type as string)) throw new Error(`${name}.nudge: a ${step.type} has no place of its own to move.`);
    if (!Array.isArray(step.nudge) || step.nudge.length !== 2) throw new Error(`${name}.nudge: use [dx, dy].`);
    step.nudge.forEach((v, k) => finite(v, `${name}.nudge[${k}]`, -900, 900));
  }
  // inRow: a repeat's step whose repeat sits in an arrangement, placed like the arrangement's own steps.
  const arranged = (inside !== null && ARRANGEMENTS.includes(inside)) || inRow;
  if (step.place !== undefined) {
    if (!PLACEABLE.includes(step.type as StepType)) throw new Error(`${name}.place: only ${PLACEABLE.join(', ')} can be placed.`);
    object(step.place, `${name}.place`);
    text(step.place.to, `${name}.place.to`);
    if (!known(ids, String(step.place.to))) throw new Error(`${name}.place.to: no earlier step has the id "${step.place.to}".`);
    if (!['below', 'above', 'left', 'right'].includes(step.place.side as string)) throw new Error(`${name}.place.side: choose one of below, above, left, right.`);
    if (step.place.gap !== undefined) finite(step.place.gap, `${name}.place.gap`, -200, 400);
    choice(step.place.align, ['center', 'start', 'end'], `${name}.place.align`);
  }
  const placed = arranged || step.place !== undefined;
  if (step.style !== undefined) {
    object(step.style, `${name}.style`);
    for (const key of ['color', 'fill']) {
      const color = step.style[key];
      if (color !== undefined && (typeof color !== 'string' || !/^(#[\da-f]{3,8}|[a-z]+)$/i.test(color))) {
        throw new Error(`${name}.style.${key}: use a hex colour or a colour name, no URLs.`);
      }
    }
    for (const key of ['width', 'roughness', 'bowing']) {
      if (step.style[key] !== undefined) finite(step.style[key], `${name}.style.${key}`, 0, 20);
    }
    if (step.style.opacity !== undefined) finite(step.style.opacity, `${name}.style.opacity`, 0, 1);
    if (step.style.dashed !== undefined && typeof step.style.dashed !== 'boolean') throw new Error(`${name}: dashed must be a boolean.`);
    choice(step.style.fillStyle, ['hachure', 'solid', 'zigzag', 'cross-hatch', 'dots'], `${name}.style.fillStyle`);
  }
  switch (step.type) {
    case 'line': case 'arrow': case 'highlight':
      point(step.from, `${name}.from`);
      point(step.to, `${name}.to`);
      if (step.thickness !== undefined) finite(step.thickness, `${name}.thickness`, 1, 200);
      break;
    case 'polyline': case 'polygon': case 'curve':
      if (!Array.isArray(step.points) || step.points.length < (step.type === 'polygon' ? 3 : 2) || step.points.length > 500) {
        throw new Error(`${name}: points needs ${step.type === 'polygon' ? 3 : 2} to 500 points.`);
      }
      step.points.forEach((p, j) => point(p, `${name}.points[${j}]`));
      break;
    case 'circle': case 'ellipse':
      pointOrPlaced(step, 'center', name, placed);
      for (const key of step.type === 'circle' ? ['r'] : ['rx', 'ry']) {
        numeric(step[key], `${name}.${key}`);
        if (typeof step[key] === 'number') finite(step[key], `${name}.${key}`, 0);
      }
      break;
    case 'text':
      pointOrPlaced(step, 'at', name, placed);
      text(step.text, `${name}.text`);
      if (step.size !== undefined) finite(step.size, `${name}.size`, 1, 200);
      if (step.rotate !== undefined) finite(step.rotate, `${name}.rotate`, -360, 360);
      choice(step.font, ['hand', 'body'], `${name}.font`);
      choice(step.anchor, ['start', 'middle', 'end'], `${name}.anchor`);
      break;
    case 'card':
      pointOrPlaced(step, 'at', name, placed);
      numeric(step.w, `${name}.w`);
      numeric(step.h, `${name}.h`);
      for (const key of ['w', 'h']) if (typeof step[key] === 'number') finite(step[key], `${name}.${key}`, 40);
      text(step.title, `${name}.title`);
      if (step.lines !== undefined) {
        if (!Array.isArray(step.lines) || step.lines.length > 6) throw new Error(`${name}: at most 6 lines per card.`);
        step.lines.forEach((line, j) => text(line, `${name}.lines[${j}]`));
      }
      // the title and each line need their room (the renderer's measure): said here, before anything is drawn
      if (typeof step.h === 'number') {
        const need = 70 + (Array.isArray(step.lines) ? step.lines.length : 0) * 28;
        if (step.h < need) throw new Error(`${name}: a card with ${Array.isArray(step.lines) ? step.lines.length : 0} line(s) under the title needs h of at least ${need} (it is ${step.h}).`);
      }
      break;
    case 'plot':
      text(step.fn, `${name}.fn`);
      if (step.var !== undefined) {
        text(step.var, `${name}.var`);
        identifier(String(step.var));
      }
      point(step.domain, `${name}.domain`);
      point(step.range, `${name}.range`);
      object(step.box, `${name}.box`);
      for (const key of ['x', 'y', 'w', 'h']) numeric(step.box[key], `${name}.box.${key}`);
      if (step.samples !== undefined) {
        finite(step.samples, `${name}.samples`, 2, 1000);
        if (!Number.isInteger(step.samples)) throw new Error(`${name}: samples must be an integer.`);
      }
      break;
    case 'pause':
      finite(step.ms, `${name}.ms`, 0, 30000);
      optionalText(step.ask, `${name}.ask`);
      break;
    case 'prop':
      if (!isPropName(step.name) && !ids.figures.has(String(step.name))) {
        const own = ids.figures.size ? `, or one the recipe defines (${[...ids.figures].join(', ')})` : '';
        throw new Error(`${name}.name: unknown prop "${String(step.name)}"; use one of ${PROP_NAMES.join(', ')}${own}.`);
      }
      pointOrPlaced(step, 'at', name, placed);
      if (step.size !== undefined) {
        numeric(step.size, `${name}.size`);
        if (typeof step.size === 'number') finite(step.size, `${name}.size`, 10, 1000);
      }
      optionalText(step.label, `${name}.label`);
      if (step.flip !== undefined && typeof step.flip !== 'boolean') throw new Error(`${name}.flip: expected true or false.`);
      if (step.mood !== undefined) {
        if (!hasFace(step.name)) throw new Error(`${name}.mood: only a person (person, person-pointing, person-sitting) has a face.`);
        choice(step.mood, MOODS, `${name}.mood`);
      }
      break;
    case 'repeat':
      numeric(step.times, `${name}.times`);
      if (typeof step.times === 'number') {
        finite(step.times, `${name}.times`, 0, MAX_REPEAT);
        if (!Number.isInteger(step.times)) throw new Error(`${name}.times: expected a whole number.`);
      }
      validateStep(step.step, `${name}.step`, ids, 'repeat', arranged);
      break;
    case 'when':
      numeric(step.if, `${name}.if`);
      if (!Array.isArray(step.steps) || step.steps.length === 0 || step.steps.length > 50) {
        throw new Error(`${name}.steps: expected 1 to 50 steps.`);
      }
      step.steps.forEach((inner, j) => validateStep(inner, `${name}.steps[${j}]`, ids, inside ?? 'when'));
      break;
    case 'move':
      text(step.target, `${name}.target`);
      if (!known(ids, String(step.target))) throw new Error(`${name}.target: no earlier step has the id "${step.target}".`);
      point(step.to, `${name}.to`);
      choice(step.along, ['line', 'curve'], `${name}.along`);
      if (step.ms !== undefined) finite(step.ms, `${name}.ms`, 200, 5000);
      break;
    case 'lottie':
      text(step.src, `${name}.src`);
      point(step.at, `${name}.at`);
      if (step.size !== undefined) {
        numeric(step.size, `${name}.size`);
        if (typeof step.size === 'number') finite(step.size, `${name}.size`, 24, 1000);
      }
      if (step.loop !== undefined && typeof step.loop !== 'boolean') throw new Error(`${name}.loop: expected true or false.`);
      break;
    case 'animate':
      text(step.target, `${name}.target`);
      if (!known(ids, String(step.target))) throw new Error(`${name}.target: no earlier step has the id "${step.target}".`);
      choice(step.effect, [...MOTIONS, 'stop'], `${name}.effect`);
      if (step.effect === undefined) throw new Error(`${name}.effect: choose one of ${[...MOTIONS, 'stop'].join(', ')}.`);
      choice(step.speed, ['slow', 'fast'], `${name}.speed`);
      break;
    case 'link':
      for (const key of ['from', 'to']) {
        text(step[key], `${name}.${key}`);
        if (!known(ids, String(step[key]))) throw new Error(`${name}.${key}: no earlier step has the id "${step[key]}".`);
      }
      optionalText(step.label, `${name}.label`);
      break;
    case 'counter':
      pointOrPlaced(step, 'at', name, placed);
      numeric(step.value, `${name}.value`);
      if (step.format !== undefined) {
        text(step.format, `${name}.format`);
        if (!String(step.format).includes('{v')) throw new Error(`${name}.format: show the number as {v}, e.g. "R$ {v:0}".`);
      }
      if (step.size !== undefined) finite(step.size, `${name}.size`, 1, 200);
      choice(step.anchor, ['start', 'middle', 'end'], `${name}.anchor`);
      break;
    case 'row': case 'column': case 'grid':
      if (arranged) throw new Error(`${name}: a ${step.type} cannot go inside another ${inside}.`);
      pointOrPlaced(step, 'at', name, false);
      if (step.gap !== undefined) finite(step.gap, `${name}.gap`, 0, 400);
      if (step.type === 'grid') {
        finite(step.columns, `${name}.columns`, 1, 12);
        if (!Number.isInteger(step.columns)) throw new Error(`${name}.columns: expected a whole number.`);
      } else choice(step.align, ['center', 'start', 'end'], `${name}.align`);
      if (!Array.isArray(step.steps) || step.steps.length === 0 || step.steps.length > 50) {
        throw new Error(`${name}.steps: expected 1 to 50 steps.`);
      }
      step.steps.forEach((inner, j) => {
        object(inner, `${name}.steps[${j}]`);
        const kind = inner.type === 'repeat' ? (inner.step as Record<string, unknown> | undefined)?.type : inner.type;
        if (!PLACEABLE.includes(kind as StepType)) throw new Error(`${name}.steps[${j}]: a ${step.type} holds only ${PLACEABLE.join(', ')} (or a repeat of one).`);
        validateStep(inner, `${name}.steps[${j}]`, ids, step.type as Inside);
      });
      break;
    case 'chain':
      if (arranged) throw new Error(`${name}: a chain cannot go inside a ${inside}.`);
      pointOrPlaced(step, 'at', name, false);
      if (step.gap !== undefined && step.gap !== 'auto') finite(step.gap, `${name}.gap`, 0, 400);
      choice(step.direction, ['right', 'down'], `${name}.direction`);
      if (step.wrap !== undefined && typeof step.wrap !== 'boolean') throw new Error(`${name}.wrap: expected true or false.`);
      optionalText(step.forward, `${name}.forward`);
      optionalText(step.back, `${name}.back`);
      if (step.size !== undefined) {
        numeric(step.size, `${name}.size`);
        if (typeof step.size === 'number') finite(step.size, `${name}.size`, 10, 1000);
      }
      if (!Array.isArray(step.steps) || step.steps.length < 2 || step.steps.length > 12) {
        throw new Error(`${name}.steps: a chain joins 2 to 12 pieces.`);
      }
      step.steps.forEach((inner, j) => {
        object(inner, `${name}.steps[${j}]`);
        if (!PLACEABLE.includes(inner.type as StepType)) throw new Error(`${name}.steps[${j}]: a chain holds only ${PLACEABLE.join(', ')}.`);
        validateStep(inner, `${name}.steps[${j}]`, ids, 'chain');
      });
      break;
    case 'axis': case 'timeline':
      point(step.from, `${name}.from`);
      point(step.to, `${name}.to`);
      point(step.domain, `${name}.domain`);
      if (step.type === 'axis') {
        if (step.ticks !== undefined) {
          if (Array.isArray(step.ticks)) {
            if (step.ticks.length > 30) throw new Error(`${name}.ticks: at most 30 marks.`);
            step.ticks.forEach((v, j) => finite(v, `${name}.ticks[${j}]`));
          } else {
            finite(step.ticks, `${name}.ticks`, 0, 30);
            if (!Number.isInteger(step.ticks)) throw new Error(`${name}.ticks: expected a whole number.`);
          }
        }
        optionalText(step.label, `${name}.label`);
        if (step.format !== undefined) {
          text(step.format, `${name}.format`);
          if (!String(step.format).includes('{v')) throw new Error(`${name}.format: show the number as {v}, e.g. "{v} km".`);
        }
      } else {
        if (!Array.isArray(step.marks) || step.marks.length === 0 || step.marks.length > 20) throw new Error(`${name}.marks: expected 1 to 20 marks.`);
        step.marks.forEach((m, j) => {
          object(m, `${name}.marks[${j}]`);
          numeric(m.at, `${name}.marks[${j}].at`);
          optionalText(m.label, `${name}.marks[${j}].label`);
          optionalText(m.text, `${name}.marks[${j}].text`);
        });
      }
      break;
    case 'balloon':
      text(step.to, `${name}.to`);
      if (!known(ids, String(step.to))) throw new Error(`${name}.to: no earlier step has the id "${step.to}".`);
      text(step.text, `${name}.text`);
      if (String(step.text).length > 300) throw new Error(`${name}.text: keep a balloon under 300 characters.`);
      choice(step.side, ['below', 'above', 'left', 'right'], `${name}.side`);
      choice(step.kind, ['speech', 'thought'], `${name}.kind`);
      if (step.width !== undefined) finite(step.width, `${name}.width`, 80, 600);
      if (step.size !== undefined) finite(step.size, `${name}.size`, 12, 60);
      break;
    case 'brace':
      point(step.from, `${name}.from`);
      point(step.to, `${name}.to`);
      optionalText(step.label, `${name}.label`);
      if (step.flip !== undefined && typeof step.flip !== 'boolean') throw new Error(`${name}.flip: expected true or false.`);
      break;
    case 'note':
      point(step.at, `${name}.at`);
      text(step.text, `${name}.text`);
      if ((step.to === undefined) === (step.point === undefined)) throw new Error(`${name}: a note points either to an element (to) or to a point (point).`);
      if (step.to !== undefined) {
        text(step.to, `${name}.to`);
        if (!known(ids, String(step.to))) throw new Error(`${name}.to: no earlier step has the id "${step.to}".`);
      } else point(step.point, `${name}.point`);
      if (step.size !== undefined) finite(step.size, `${name}.size`, 12, 60);
      break;
    case 'table':
      point(step.at, `${name}.at`);
      if (!Array.isArray(step.rows) || step.rows.length === 0 || step.rows.length > 12) throw new Error(`${name}.rows: expected 1 to 12 rows.`);
      step.rows.forEach((row, r) => {
        if (!Array.isArray(row) || row.length === 0 || row.length > 6) throw new Error(`${name}.rows[${r}]: expected 1 to 6 cells.`);
        row.forEach((cell, c) => {
          if (typeof cell !== 'string' || cell.length > 120) throw new Error(`${name}.rows[${r}][${c}]: expected text of up to 120 characters.`);
        });
      });
      if (step.header !== undefined && typeof step.header !== 'boolean') throw new Error(`${name}.header: expected true or false.`);
      if (step.size !== undefined) finite(step.size, `${name}.size`, 12, 40);
      break;
    case 'bars':
      object(step.box, `${name}.box`);
      for (const key of ['x', 'y', 'w', 'h']) numeric(step.box[key], `${name}.box.${key}`);
      if (!Array.isArray(step.values) || step.values.length === 0 || step.values.length > 12) throw new Error(`${name}.values: expected 1 to 12 values.`);
      step.values.forEach((v, j) => numeric(v, `${name}.values[${j}]`));
      if (step.labels !== undefined) {
        if (!Array.isArray(step.labels) || step.labels.length > step.values.length) throw new Error(`${name}.labels: at most one label per value.`);
        step.labels.forEach((l, j) => text(l, `${name}.labels[${j}]`));
      }
      if (step.max !== undefined) numeric(step.max, `${name}.max`);
      if (step.format !== undefined) {
        text(step.format, `${name}.format`);
        if (!String(step.format).includes('{v')) throw new Error(`${name}.format: show the number as {v}, e.g. "{v}%".`);
      }
      break;
  }

  if (typeof step.id === 'string') (inside === 'repeat' ? ids.repeated : ids.exact).add(step.id);
}

/** Onda B: a figure the recipe defines — its name free (not a prop, an alias nor a step), up to MAX_DEF_SHAPES
 * polygons, polylines, curves and circles on the 0–100 grid, whole numbers. Shapes are all it can hold, so a figure
 * cannot use another. */
function validateFigure(key: string, def: unknown) {
  const name = `defs.${key}`;
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(key)) throw new Error(`${name}: a figure's name is 2 to 31 lowercase letters, digits or -, starting with a letter.`);
  if (propKey(key) || Object.hasOwn(PROP_ALIASES, key) || STEP_TYPES.includes(key as StepType) || ['define', 'title', 'param', 'switch', 'var'].includes(key)) {
    throw new Error(`${name}: "${key}" is already a prop or a step; choose another name.`);
  }
  object(def, name);
  if (!Array.isArray(def.shapes) || def.shapes.length === 0 || def.shapes.length > MAX_DEF_SHAPES) {
    throw new Error(`${name}.shapes: expected 1 to ${MAX_DEF_SHAPES} shapes.`);
  }
  const grid = (v: unknown, at: string) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) throw new Error(`${at}: expected a whole number from 0 to 100 (the figure's grid, y down; it stands at 50,100).`);
  };
  def.shapes.forEach((shape, j) => {
    const at = `${name}.shapes[${j}]`;
    object(shape, at);
    if (shape.fill !== undefined && (typeof shape.fill !== 'string' || !/^(#[0-9a-fA-F]{3,8}|[a-z]{3,20})$/.test(shape.fill))) throw new Error(`${at}.fill: a colour, as hex or a plain name.`);
    if (shape.kind === 'circle') {
      if (!Array.isArray(shape.c) || shape.c.length !== 2) throw new Error(`${at}.c: expected [x, y].`);
      shape.c.forEach((v, k) => grid(v, `${at}.c[${k}]`));
      grid(shape.r, `${at}.r`);
      return;
    }
    if (!['polygon', 'polyline', 'curve'].includes(shape.kind as string)) throw new Error(`${at}.kind: choose one of polygon, polyline, curve, circle.`);
    const least = shape.kind === 'polygon' ? 3 : 2;
    if (!Array.isArray(shape.points) || shape.points.length < least || shape.points.length > 40) throw new Error(`${at}.points: a ${shape.kind} takes ${least} to 40 points.`);
    shape.points.forEach((p, k) => {
      if (!Array.isArray(p) || p.length !== 2) throw new Error(`${at}.points[${k}]: expected [x, y].`);
      p.forEach((v, n) => grid(v, `${at}.points[${k}][${n}]`));
    });
  });
}

/** Lottie: an animation the recipe carries — Lottie JSON (v, fr, ip, op, w, h, layers), at most MAX_LOTTIE_CHARS, with
 * no expression (code inside the animation: an `x` key holding text) and no image from outside (an asset whose `p`
 * is not a data: URL). */
function validateLottie(key: string, data: unknown) {
  const name = `lottie "${key}"`;
  object(data, name);
  const size = JSON.stringify(data).length;
  if (size > MAX_LOTTIE_CHARS) throw new Error(`${name}: ${Math.round(size / 1000)} KB; an animation can have at most ${MAX_LOTTIE_CHARS / 1000} KB.`);
  for (const k of ['fr', 'ip', 'op', 'w', 'h']) finite(data[k], `${name}.${k}`, 0, 100000);
  if (typeof data.v !== 'string' || !Array.isArray(data.layers)) throw new Error(`${name}: not a Lottie animation (it needs v and layers).`);
  const walk = (v: unknown, at: string): void => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${at}[${i}]`));
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === 'x' && typeof x === 'string') throw new Error(`${name}: the animation has an expression (code inside it, at ${at}); only animations without expressions play.`);
      walk(x, `${at}.${k}`);
    }
  };
  walk(data.layers, 'layers');
  for (const a of Array.isArray(data.assets) ? data.assets : []) {
    const p = (a as Record<string, unknown>)?.p;
    if (typeof p === 'string' && p && !p.startsWith('data:') && !(Array.isArray((a as Record<string, unknown>).layers))) {
      throw new Error(`${name}: an image from outside the animation ("${p.slice(0, 40)}"); only images inside it (data:) are kept.`);
    }
  }
  return size;
}

/** Checks the contract before a recipe reaches the SVG engine. */
export function validateScene(data: unknown): Scene {
  object(data, 'The recipe');
  // a copy: the names before (kind lesson, quiz) are moved to today's on it, never on the caller's recipe
  const s: Record<string, unknown> & typeof data = { ...data };
  finite(s.width, 'width', 100, 4000);
  finite(s.height, 'height', 100, 4000);
  for (const key of ['id', 'title', 'category']) optionalText(s[key], key);
  if (s.locale !== undefined) {
    const ok = typeof s.locale === 'string' && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(s.locale) && Intl.NumberFormat.supportedLocalesOf([s.locale]).length > 0;
    if (!ok) throw new Error('locale: expected a language tag such as "en-US" or "pt-BR".');
  }
  choice(s.background, ['dots', 'grid', 'plain'], 'background');
  if (typeof s.kind === 'string' && s.kind in OLD_KINDS) s.kind = OLD_KINDS[s.kind];
  choice(s.kind, KINDS, 'kind');
  optionalText(s.source, 'source');
  if (s.quiz !== undefined) {
    if (s.knowledge_check !== undefined) throw new Error('quiz: the name before knowledge_check; write only knowledge_check.');
    s.knowledge_check = s.quiz;
    delete s.quiz;
  }
  if (s.knowledge_check !== undefined && s.kind !== undefined && s.kind !== 'explainer') throw new Error(`knowledge_check: only an explainer has a knowledge check (this drawing is a ${s.kind}).`);
  choice(s.theme, ['paper', 'chalkboard', 'business'], 'theme');
  if (s.knowledge_check !== undefined) {
    object(s.knowledge_check, 'knowledge_check');
    text(s.knowledge_check.question, 'knowledge_check.question');
    if (!Array.isArray(s.knowledge_check.options) || s.knowledge_check.options.length < 2 || s.knowledge_check.options.length > 4) throw new Error('knowledge_check.options: expected 2 to 4 options.');
    s.knowledge_check.options.forEach((o, j) => {
      object(o, `knowledge_check.options[${j}]`);
      text(o.text, `knowledge_check.options[${j}].text`);
      text(o.why, `knowledge_check.options[${j}].why`);
      if (typeof o.right !== 'boolean') throw new Error(`knowledge_check.options[${j}].right: expected true or false.`);
    });
    if (s.knowledge_check.options.filter((o) => (o as { right?: unknown }).right === true).length !== 1) throw new Error('knowledge_check.options: exactly one option is right.');
  }
  if (s.learning !== undefined) {
    object(s.learning, 'learning');
    for (const key of ['goal', 'question', 'answer', 'caveat']) text(s.learning[key], `learning.${key}`);
  }
  if (s.params !== undefined) {
    object(s.params, 'params');
    for (const [key, p] of Object.entries(s.params)) {
      identifier(key);
      object(p, `params.${key}`);
      text(p.label, `params.${key}.label`);
      finite(p.min, `${key}.min`);
      finite(p.max, `${key}.max`);
      finite(p.step, `${key}.step`, 0.000001);
      finite(p.value, `${key}.value`, p.min, p.max);
      if (p.max <= p.min) throw new Error(`${key}: max must be greater than min.`);
    }
  }
  if (s.vars !== undefined) {
    object(s.vars, 'vars');
    for (const [key, value] of Object.entries(s.vars)) {
      identifier(key);
      numeric(value, `vars.${key}`);
    }
  }
  if (s.switches !== undefined) {
    object(s.switches, 'switches');
    const entries = Object.entries(s.switches);
    if (entries.length > 8) throw new Error('switches: at most 8.');
    for (const [key, sw] of entries) {
      identifier(key);
      if (Object.hasOwn((s.params ?? {}) as object, key) || Object.hasOwn((s.vars ?? {}) as object, key)) {
        throw new Error(`switches.${key}: the name is already a param or a var.`);
      }
      object(sw, `switches.${key}`);
      text(sw.label, `switches.${key}.label`);
      if (typeof sw.on !== 'boolean') throw new Error(`switches.${key}.on: expected true or false.`);
    }
  }
  if (!Array.isArray(s.steps) || s.steps.length === 0 || s.steps.length > 250) {
    throw new Error('A recipe needs 1 to 250 steps.');
  }
  const figures = new Set<string>();
  if (s.defs !== undefined) {
    object(s.defs, 'defs');
    const entries = Object.entries(s.defs);
    if (entries.length > MAX_DEFS) throw new Error(`defs: at most ${MAX_DEFS} figures.`);
    for (const [key, def] of entries) {
      validateFigure(key, def);
      figures.add(key);
    }
  }
  if (s.lotties !== undefined) {
    object(s.lotties, 'lotties');
    const entries = Object.entries(s.lotties);
    if (entries.length > MAX_LOTTIES) throw new Error(`lotties: at most ${MAX_LOTTIES} animations.`);
    const total = entries.reduce((sum, [key, data]) => sum + validateLottie(key, data), 0);
    if (total > MAX_LOTTIES_CHARS) throw new Error(`lotties: ${Math.round(total / 1000)} KB in all; at most ${MAX_LOTTIES_CHARS / 1000} KB.`);
  }
  if (s.credits !== undefined) {
    if (!Array.isArray(s.credits) || s.credits.length > 5) throw new Error('credits: at most 5 lines.');
    s.credits.forEach((c, j) => text(c, `credits[${j}]`));
  }
  const ids: Ids = { exact: new Set(), repeated: new Set(), count: 0, figures };
  s.steps.forEach((step, i) => validateStep(step, `Step ${i + 1}`, ids, null));
  return {
    ...s,
    id: s.id ?? 'pasted',
    title: s.title ?? '',
    background: s.background ?? 'dots',
  } as Scene;
}

/** The chapters of a recipe; steps before the first `chapter` form one called `first` (a screen text, from i18n). */
export function chaptersFor(scene: Scene, first = 'Start'): { title: string; start: number; end: number }[] {
  const starts = scene.steps.flatMap((step, start) => step.chapter ? [{ title: step.chapter, start }] : []);
  if (!starts.length || starts[0].start !== 0) starts.unshift({ title: first, start: 0 });
  return starts.map((chapter, i) => ({ ...chapter, end: (starts[i + 1]?.start ?? scene.steps.length) - 1 }));
}
