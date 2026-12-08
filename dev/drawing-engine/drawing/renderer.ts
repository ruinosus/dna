// Spec 2026-10-28 (Ponte): builds a recipe with Rough.js and reveals each idea as a beat of details drawn together,
// with a pencil following the line. Nothing is video: it is all live SVG. Brought from the ponte-desenho prototype.
// Spec 2026-10-29 (evoluir o desenho), front 2: props, repeat, when, switches, move, link and counter. A step with an
// `id` is remembered (its elements and anchor) so a later move can carry it and a link can point at its edges.

import rough from 'roughjs';
import type { RoughGenerator } from 'roughjs/bin/generator';
import type { Options } from 'roughjs/bin/core';
import { interpolate, num, type Scope } from './expr';
import { combinations, PLACEABLE, type FigureDef, type Point, type Scene, type Side, type Step, type Style } from './recipe';
import { DEFAULT_PROP_SIZE, placeProp, type PropShape } from './props';
import {
  anchorOf, arrangeDeltas, axisValues, chainLayout, chainTurn, clearDelta, countAt, counterText, edgePoint, fitDelta, linkEnds, linkLabel, longestMove, onLine,
  outside, placeDelta, pointAlong, ref, shiftStep, unfold, type Box, type Leaf, type XY,
} from './pieces';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2B2B2B';

// Onda 3 (spec 2026-10-30, chalk-talk): the chalkboard — the palette's inks as chalk on a green board; other colours stay.
const CHALK: Record<string, string> = {
  '#2b2b2b': '#F4F1E8', '#242424': '#F4F1E8', black: '#F4F1E8',
  '#2f5bea': '#A8C1FF', '#1f4e9a': '#A8C1FF', blue: '#A8C1FF',
  '#c8442c': '#FF9F8A', red: '#FF9F8A',
  '#2e8f62': '#93E2AE', '#0e7a0b': '#93E2AE', green: '#93E2AE',
  '#8c8578': '#CFC9BC', '#5e5a52': '#D9D3C6', grey: '#CFC9BC', gray: '#CFC9BC',
  '#ffffff': '#34493D', '#fff': '#34493D', white: '#34493D',
};
// Business (DNA 2.0.0): the drawing for a meeting room — straight strokes, solid fills, a sans-serif face, a white
// page and a sober palette; the inks of the recipes' palette map to it, the yellow marker to a pale blue band.
const BUSINESS: Record<string, string> = {
  '#2b2b2b': '#1F2A37', '#242424': '#1F2A37', black: '#1F2A37',
  '#2f5bea': '#1F4E8C', '#1f4e9a': '#1F4E8C', blue: '#1F4E8C',
  '#c8442c': '#B42318', red: '#B42318',
  '#2e8f62': '#067647', '#0e7a0b': '#067647', green: '#067647',
  '#8c8578': '#667085', '#5e5a52': '#475467', grey: '#667085', gray: '#667085',
  '#ffe45c': '#D6E4F5', yellow: '#D6E4F5', '#ffd25e': '#D6E4F5',
};
export type Theme = 'paper' | 'chalkboard' | 'business';

// Onda 1: the steps that come back inside the paper when they would leave it.
const FITS = ['text', 'card', 'prop', 'counter'];

export const FONTS = {
  hand: "'Caveat', cursive",
  body: "'Shantell Sans', system-ui, sans-serif",
};
// the business theme's one face; its size is the hand's times HAND_SCALE, since Caveat is narrow and IBM Plex Sans is not
export const BUSINESS_FONT = "'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif";
const HAND_SCALE = 0.74;

export interface RenderOptions {
  animate: boolean;
  until?: number;
  onStep?: (index: number) => void;
  /** 1 = normal, 2 = twice as fast */
  speed?: number;
  /** Spec 2026-10-28, step 5: awaited before a beat is drawn, with its narration (the voice starts, then the stroke). */
  beforeBeat?: (say: string | undefined, start: number) => Promise<void>;
  /** 28/10: the steps before this one are drawn at once, the rest animated (the next chapter, told from where it was). */
  from?: number;
  /** Onda 3: paper (the default), chalkboard or business; when absent, the recipe's own `theme`. */
  theme?: Theme;
  /** Spec 2026-10-30 (SVG animado): the whole drawing at once, each reveal timed as a CSS animation on its element, so
   * the SVG draws itself with no script (`animatedSvg` serializes it). */
  css?: boolean;
  /** Animação (spec 2026-11-01): `rest` keeps the animated elements still in their resting pose (the reviewer, the
   * pictures); `run` (the default) lets them move. */
  motion?: 'run' | 'rest';
}

type Reveal =
  | { kind: 'path'; el: SVGPathElement; length: number }
  | { kind: 'text'; clip: SVGRectElement; width: number; x: number; y: number; angle: number; ox: number; oy: number }
  | { kind: 'fade'; el: SVGElement; opacity: number }
  | { kind: 'count'; el: SVGTextElement; format?: string; value: number; scope: Scope; locale?: string }
  | { kind: 'move'; entry: Named; from: XY; to: XY; along: 'line' | 'curve'; ms?: number };

// What a step with an id drew: its elements, the point a move carries, and how far it has moved.
interface Named { els: SVGGraphicsElement[]; anchor: XY; dx: number; dy: number }

class Cancelled extends Error {}

// The pace of every reveal: slow in, slow out (the same curve as CSS's below).
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const EASE = 'cubic-bezier(.45,0,.55,1)';

/** Animação (spec 2026-11-01): the motions an `animate` step starts — each keyframe starts and ends at rest, so a still
 * element (the reviewer, reduced motion) is the one that was drawn. Inside the drawing's own <style>. */
export const MOTION_CSS =
  '[data-anim]{transform-box:fill-box;transform-origin:center}[data-anim=talk]{transform-origin:center bottom}' +
  '@keyframes ct-spin{to{transform:rotate(360deg)}}' +
  '@keyframes ct-drive{0%,100%{transform:translate(0,0)}25%{transform:translate(-5px,-2px) rotate(-1deg)}75%{transform:translate(5px,-2px) rotate(1deg)}}' +
  '@keyframes ct-talk{0%,100%{transform:rotate(0) scaleY(1)}50%{transform:rotate(-2deg) scaleY(1.03)}}' +
  '@keyframes ct-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}' +
  '@keyframes ct-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}' +
  '@keyframes ct-wisp{0%{opacity:0;transform:translateY(6px)}30%{opacity:.9}100%{opacity:0;transform:translateY(-14px)}}' +
  '@media (prefers-reduced-motion:reduce){[data-anim]{animation:none!important}}';
// How long one round of each motion takes (ms), and how it runs.
const MOTION: Record<string, [number, string]> = {
  spin: [3200, 'linear'], drive: [1600, 'ease-in-out'], talk: [900, 'ease-in-out'], pulse: [1400, 'ease-in-out'],
  float: [3000, 'ease-in-out'], wisp: [2100, 'ease-out'],
};

/** Lottie (spec 2026-11-01): the player the page brings (lottie-web, its light build) — the engine does not depend on it.
 * Without one, a `lottie` step is drawn as the place where it plays. */
export interface LottieAnimation { totalFrames: number; goToAndStop(frame: number, isFrame: boolean): void; destroy(): void }
export interface LottiePlayer {
  loadAnimation(o: { container: Element; renderer: 'svg'; loop: boolean; autoplay: boolean; animationData: unknown }): LottieAnimation;
}
let lottiePlayer: LottiePlayer | undefined;
export function setLottiePlayer(player: LottiePlayer | undefined) {
  lottiePlayer = player;
}

/** Spec 2026-10-30 (SVG animado): the keyframes `css: true` names; with reduced motion, the still drawing. */
export const ANIMATION_CSS =
  '@keyframes ct-draw{from{stroke-dasharray:var(--l) var(--l);stroke-dashoffset:var(--l)}to{stroke-dasharray:var(--l) var(--l);stroke-dashoffset:0}}' +
  '@keyframes ct-write{from{transform:scaleX(0)}}' +
  '@keyframes ct-fade{from{opacity:0}}' +
  '@keyframes ct-show{0%,100%{opacity:1}}' +
  '@keyframes ct-wait{0%,100%{opacity:0}}' +
  '@keyframes ct-move{from{transform:translate(var(--fx),var(--fy))}50%{transform:translate(var(--mx),var(--my))}}' +
  '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const center = (b: Box): XY => [b.x + b.w / 2, b.y + b.h / 2];

/** A stable seed per step: moving a control does not make the scribble shake again. */
function seedFor(index: number) {
  return 1000 + index * 97;
}

export function playbackBeats(scene: Scene, until = scene.steps.length - 1) {
  const beats: { start: number; end: number; duration: number }[] = [];
  const last = Math.min(until, scene.steps.length - 1);
  for (let start = 0; start <= last;) {
    const step = scene.steps[start];
    let end = start;
    if (step.type !== 'pause') {
      while (end < last) {
        const next = scene.steps[end + 1];
        if (next.type === 'pause' || next.say || next.chapter) break;
        end++;
      }
    }
    const pace = step.type === 'pause' ? step.ms : step.duration === 0 ? 0 : Math.min(1600, Math.max(1000, step.duration ?? (step.type === 'text' ? 1400 : 1100)));
    beats.push({ start, end, duration: step.type === 'pause' ? pace : Math.max(pace, longestMove(scene.steps.slice(start, end + 1))) });
    start = end + 1;
  }
  return beats;
}

export function buildScope(scene: Scene, values: Record<string, number>): Scope {
  const scope: Scope = {};
  for (const [k, p] of Object.entries(scene.params ?? {})) scope[k] = values[k] ?? p.value;
  for (const [k, sw] of Object.entries(scene.switches ?? {})) scope[k] = (values[k] ?? (sw.on ? 1 : 0)) ? 1 : 0;
  for (const [k, v] of Object.entries(scene.vars ?? {})) scope[k] = num(v, scope);
  return scope;
}

let instances = 0;

export class Renderer {
  // Several notebooks can share a page (two drawings in one conversation): pattern and clip ids carry this prefix.
  private uid = `dw${++instances}`;
  private gen: RoughGenerator = rough.generator();
  private run = 0;
  private speed = 1;
  private layers!: { highlight: SVGGElement; ink: SVGGElement; pencil: SVGGElement };
  private defs!: SVGDefsElement;
  private named = new Map<string, Named>();
  // The recipe's locale while it is drawn: numbers in texts and counters follow it.
  private locale?: string;
  // Onda 1: the paper, and the boxes of the texts drawn so far (a new text moves off them).
  private paper = { w: 0, h: 0 };
  private textBoxes: Box[] = [];
  // Onda 2: the nudge of the leaf being built, for a balloon (it has no point of its own to shift).
  private leafNudge?: XY;
  private theme: Theme = 'paper';
  // Spec 2026-10-30 (SVG animado): a move is timed too, not only placed.
  private css = false;
  // Onda B: the recipe's own figures (`define`), in the props' unit box.
  private figures: Record<string, PropShape[]> = {};
  // Animação: whether animated elements move, when the beat being built starts (css: true), and the steam over each id.
  private motion: 'run' | 'rest' = 'run';
  private beatAt = 0;
  private steam = new Map<string, SVGGElement>();
  // The recipe being drawn (bars with no max scale over all its settings).
  private scene?: Scene;
  // Lottie: the recipe's animations, and the ones playing (destroyed when the drawing is drawn again).
  private lotties: Record<string, unknown> = {};
  private playing: LottieAnimation[] = [];

  private svg: SVGSVGElement;
  private onSay: (text: string) => void;

  constructor(svg: SVGSVGElement, onSay: (text: string) => void = () => {}) {
    this.svg = svg;
    this.onSay = onSay;
  }

  stop() {
    this.run++;
    if (this.layers) this.layers.pencil.style.opacity = '0';
  }

  setSpeed(speed: number) {
    if (!Number.isFinite(speed) || speed <= 0) throw new Error('The speed must be a positive number.');
    this.speed = speed;
  }

  async render(scene: Scene, values: Record<string, number>, opts: RenderOptions): Promise<void> {
    const runId = ++this.run;
    this.setSpeed(opts.speed ?? 1);
    const scope = buildScope(scene, values);
    this.locale = scene.locale;
    this.theme = opts.theme ?? scene.theme ?? 'paper';
    this.css = !!opts.css && !opts.animate;
    this.motion = opts.motion ?? 'run';
    this.scene = scene;
    this.setup(scene);
    let clock = 0;

    try {
      for (const beat of playbackBeats(scene, opts.until)) {
        if (runId !== this.run) throw new Cancelled();
        this.beatAt = clock;
        const reveals: Reveal[] = [];
        let said: string | undefined;
        const animate = opts.animate && beat.start >= (opts.from ?? 0);
        for (let i = beat.start; i <= beat.end; i++) {
          const step = scene.steps[i];
          opts.onStep?.(i);
          if (step.say) this.onSay((said = interpolate(step.say, scope, scene.locale)));
          if (step.type !== 'pause') {
            // Spec 2026-10-28, step 4: what each step drew is marked with it, for the reviewer (drawing/review.ts).
            const made = this.made(() => {
              for (const leaf of unfold(step, scope)) reveals.push(...this.buildLeaf(leaf, i, animate))
            })
            for (const node of made) node.dataset.step = String(i)
          }
        }
        if (this.css) {
          if (scene.steps[beat.start].type !== 'pause') this.schedule(reveals, clock, beat.duration);
          clock += beat.duration;
        }
        if (animate && opts.beforeBeat) {
          await opts.beforeBeat(said, beat.start);
          if (runId !== this.run) throw new Cancelled();
        }
        if (animate) {
          if (scene.steps[beat.start].type === 'pause') {
            this.layers.pencil.style.opacity = '0';
            await this.tween(beat.duration, runId, () => {});
          } else await this.play(reveals, beat.duration, runId);
        }
      }
      if (opts.animate) this.layers.pencil.style.opacity = '0';
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e;
    }
  }

  // ---------- building ----------

  private setup(scene: Scene) {
    this.figures = figureShapes(scene.defs);
    this.steam.clear();
    this.lotties = scene.lotties ?? {};
    for (const a of this.playing) a.destroy();
    this.playing = [];
    const svg = this.svg;
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`);
    svg.style.aspectRatio = `${scene.width} / ${scene.height}`;
    svg.setAttribute('aria-label', scene.title);
    this.defs = el('defs');
    svg.append(this.defs);
    // Animação: the motions' keyframes travel inside the drawing (its SVG download, its pictures), only when used.
    if (JSON.stringify(scene.steps).includes('"type":"animate"')) {
      const style = el('style');
      style.textContent = MOTION_CSS;
      svg.append(style);
    }

    const business = this.theme === 'business';
    // business: a white page; a grid only when the recipe asks for one, and faint
    const bg = business ? (scene.background === 'grid' ? 'grid' : 'plain') : scene.background ?? 'dots';
    const board = this.theme === 'chalkboard';
    if (bg !== 'plain') {
      const pat = el('pattern', { id: `${this.uid}-paper`, width: bg === 'grid' ? 24 : 22, height: bg === 'grid' ? 24 : 22, patternUnits: 'userSpaceOnUse' });
      pat.append(
        bg === 'grid'
          ? el('path', { d: 'M24 0H0V24', fill: 'none', stroke: board ? '#33473B' : business ? '#EEF2F6' : '#DCE5EF', 'stroke-width': 1 })
          : el('circle', { cx: 11, cy: 11, r: 1.2, fill: board ? '#3A5043' : '#D9D2C3' }),
      );
      this.defs.append(pat);
    }
    svg.append(el('rect', { width: scene.width, height: scene.height, fill: board ? '#26372E' : business ? '#FFFFFF' : '#FBF7EE' }));
    if (bg !== 'plain') svg.append(el('rect', { width: scene.width, height: scene.height, fill: `url(#${this.uid}-paper)` }));

    const highlight = el('g');
    const ink = el('g');
    const pencil = this.makePencil();
    svg.append(highlight, ink, pencil);
    this.layers = { highlight, ink, pencil };
    this.named.clear();
    this.paper = { w: scene.width, h: scene.height };
    this.textBoxes = [];
  }

  /** The elements `draw` appended to the two layers. */
  private made(draw: () => void): SVGGraphicsElement[] {
    const layers = [this.layers.ink, this.layers.highlight];
    const before = layers.map((l) => l.childElementCount);
    draw();
    return layers.flatMap((l, k) => [...l.children].slice(before[k]) as SVGGraphicsElement[]);
  }

  private seedOf(index: number, path: number[]) {
    return seedFor(index) + path.reduce((a, p) => a * 31 + p + 1, 0) * 7;
  }

  private buildLeaf(leaf: Leaf, index: number, hidden: boolean): Reveal[] {
    const type = leaf.step.type;
    if (type === 'row' || type === 'column' || type === 'grid') return this.arrange(leaf, index, hidden);
    if (type === 'chain') return this.chain(leaf, index, hidden);
    const key = [index, ...leaf.path].join('_');
    const seed = this.seedOf(index, leaf.path);
    const step = leaf.arranged ? leaf.step : this.settle(leaf, key, seed);
    let reveals: Reveal[] = [];
    this.leafNudge = leaf.nudge;
    const made = this.made(() => { reveals = this.build(step, key, seed, leaf.scope, hidden); });
    this.leafNudge = undefined;
    // The type of the step that drew it (a step inside a repeat or a when), for the reviewer.
    for (const node of made) node.dataset.type ??= step.type;
    if (made.length && (step.type === 'text' || step.type === 'counter')) this.textBoxes.push(this.boxOf(made, 0, 0));
    if (leaf.id && made.length) {
      const anchor = anchorOf(step, leaf.scope) ?? center(this.boxOf(made, 0, 0));
      this.named.set(leaf.id, { els: made, anchor, dx: 0, dy: 0 });
    }
    return reveals;
  }

  /** Onda 1: what a step draws, measured and taken away again (the drawing is not changed). */
  private measure(draw: () => void): Box | null {
    const parents = [this.layers.ink, this.layers.highlight, this.defs];
    const before = parents.map((p) => p.childElementCount);
    draw();
    const added = parents.map((p, k) => [...p.children].slice(before[k]));
    const made = [...added[0], ...added[1]] as SVGGraphicsElement[];
    const box = made.length ? this.boxOf(made, 0, 0) : null;
    added.flat().forEach((n) => n.remove());
    return box;
  }

  /** Onda 1: where a step ends up — beside its `place` target, back inside the paper, off a text already drawn. */
  private settle(leaf: Leaf, key: string, seed: number): Step {
    const step = leaf.step;
    const fits = step.type === 'text' ? !step.rotate : FITS.includes(step.type);
    if (!(step.place && PLACEABLE.includes(step.type)) && !fits) return step;
    const box = this.measure(() => this.build(step, key, seed, leaf.scope, false));
    if (!box) return step;
    let [dx, dy] = [0, 0];
    const target = step.place && this.named.get(ref(step.place.to, leaf.scope));
    if (step.place && target) {
      [dx, dy] = placeDelta(box, this.boxOf(target.els, target.dx, target.dy), step.place.side, step.place.gap, step.place.align);
      dx += leaf.nudge?.[0] ?? 0;
      dy += leaf.nudge?.[1] ?? 0;
    }
    if (fits) {
      const moved = { ...box, x: box.x + dx, y: box.y + dy };
      const [fx, fy] = fitDelta(moved, this.paper.w, this.paper.h);
      dx += fx;
      dy += fy;
      if (step.type === 'text' || step.type === 'counter') dy += clearDelta({ ...moved, x: moved.x + fx, y: moved.y + fy }, this.textBoxes, this.paper.h);
    }
    return dx || dy ? shiftStep(step, dx, dy) : step;
  }

  /** Onda 1: a row, column or grid — each step inside measured, then drawn in its slot from the corner `at`. */
  private arrange(leaf: Leaf, index: number, hidden: boolean): Reveal[] {
    const s = leaf.step as Extract<Step, { type: 'row' | 'column' | 'grid' }>;
    const kids = s.steps.flatMap((inner, k) => unfold(inner, leaf.scope, [...leaf.path, k]));
    const boxes = kids.map((kid) =>
      this.measure(() => this.build(kid.step, [index, ...kid.path].join('_'), this.seedOf(index, kid.path), kid.scope, false)) ?? { x: 0, y: 0, w: 0, h: 0 },
    );
    const deltas = arrangeDeltas(s.type, boxes, this.pt(s.at, leaf.scope), s.gap ?? 24, s.type === 'grid' ? 'center' : s.align ?? 'center', s.type === 'grid' ? s.columns : 1);
    let reveals: Reveal[] = [];
    const made = this.made(() => {
      reveals = kids.flatMap((kid, k) => this.buildLeaf({ ...kid, step: shiftStep(kid.step, ...deltas[k]), arranged: true }, index, hidden));
    });
    if (leaf.id && made.length) {
      const box = this.boxOf(made, 0, 0);
      this.named.set(leaf.id, { els: made, anchor: center(box), dx: 0, dy: 0 });
    }
    return reveals;
  }

  /** Onda B: a chain — each piece measured, set in its line by chainLayout and drawn there (its id kept); then an arrow
   * from each piece to the next (bending into the next line when it wraps) and the long `forward` and `back` arrows,
   * with their labels, under the line (beside it, going down). */
  private chain(leaf: Leaf, index: number, hidden: boolean): Reveal[] {
    const s = leaf.step as Extract<Step, { type: 'chain' }>;
    const sized = s.steps.map((st) => (s.size !== undefined && st.type === 'prop' && st.size === undefined ? { ...st, size: s.size } : st));
    const kids = sized.flatMap((st, k) => unfold(st, leaf.scope, [...leaf.path, k]));
    const boxes = kids.map((kid) =>
      this.measure(() => this.build(kid.step, [index, ...kid.path].join('_'), this.seedOf(index, kid.path), kid.scope, false)) ?? { x: 0, y: 0, w: 0, h: 0 },
    );
    const down = s.direction === 'down';
    const { deltas, lines } = chainLayout(boxes, this.pt(s.at, leaf.scope), this.paper, { gap: s.gap, direction: s.direction, wrap: s.wrap });
    const at = boxes.map((b, k): Box => ({ ...b, x: b.x + deltas[k][0], y: b.y + deltas[k][1] }));
    const o = this.roughOpts(s.style, this.seedOf(index, [...leaf.path, 99]));
    let reveals: Reveal[] = [];
    const made = this.made(() => {
      reveals = kids.flatMap((kid, k) => this.buildLeaf({ ...kid, step: shiftStep(kid.step, ...deltas[k]), arranged: true }, index, hidden));
      const grey = { ...s.style, color: s.style?.color ?? '#8C8578' };
      lines.forEach((line, n) => {
        line.slice(1).forEach((i) => reveals.push(...this.arrow(...linkEnds(at[i - 1], at[i]), { ...o, seed: o.seed! + i }, grey, hidden)));
        const next = lines[n + 1];
        if (!next) return;
        const turn = chainTurn(at[line[line.length - 1]], at[next[0]], down);
        reveals.push(...this.addDrawable(this.gen.linearPath(turn.slice(0, -1), { ...o, seed: o.seed! + 50 + n }), grey, hidden));
        reveals.push(...this.arrow(turn[turn.length - 2], turn[turn.length - 1], { ...o, seed: o.seed! + 60 + n }, grey, hidden));
      });
      // The long arrows: under the whole chain in a row, beside it in a column.
      const all: Box = { x: Math.min(...at.map((b) => b.x)), y: Math.min(...at.map((b) => b.y)), w: 0, h: 0 };
      all.w = Math.max(...at.map((b) => b.x + b.w)) - all.x;
      all.h = Math.max(...at.map((b) => b.y + b.h)) - all.y;
      const long = (label: string, k: number, colour: string, backwards: boolean) => {
        const off = 34 + k * 70;
        const [a, b]: [XY, XY] = down
          ? [[all.x + all.w + off, all.y], [all.x + all.w + off, all.y + all.h]]
          : [[all.x, all.y + all.h + off], [all.x + all.w, all.y + all.h + off]];
        const style = { ...s.style, color: colour, width: 3 };
        reveals.push(...this.arrow(backwards ? b : a, backwards ? a : b, { ...this.roughOpts(style, o.seed! + 80 + k) }, style, hidden));
        const text = down
          ? { type: 'text' as const, at: [a[0] + 14, (a[1] + b[1]) / 2] as Point, text: label, size: 24, anchor: 'start' as const, style: { color: colour } }
          : { type: 'text' as const, at: [(a[0] + b[0]) / 2, a[1] + 32] as Point, text: label, size: 24, anchor: 'middle' as const, style: { color: colour } };
        reveals.push(this.addText(text, `${index}-chain-${k}`, leaf.scope, hidden));
      };
      if (s.forward) long(s.forward, 0, '#2E8F62', false);
      if (s.back) long(s.back, s.forward ? 1 : 0, '#2F5BEA', true);
    });
    if (leaf.id && made.length) {
      const box = this.boxOf(made, 0, 0);
      this.named.set(leaf.id, { els: made, anchor: center(box), dx: 0, dy: 0 });
    }
    return reveals;
  }

  /** Animação (spec 2026-11-01): the element `target` moves in place (a prop's drawing, not its label), or stops. Steam
   * is three wisps over it. In the lesson it starts now; drawn with `css: true`, when its beat starts; at rest (the
   * reviewer, the pictures), it stays in its resting pose. */
  private animate(step: Extract<Step, { type: 'animate' }>, scope: Scope) {
    const id = ref(step.target, scope);
    const entry = this.named.get(id);
    if (!entry) return;
    const parts = entry.els.map((e) => (e.querySelector('[data-body]') as SVGGraphicsElement | null) ?? e);
    this.steam.get(id)?.remove();
    this.steam.delete(id);
    for (const p of parts) {
      delete p.dataset.anim;
      p.style.animation = '';
    }
    if (step.effect === 'stop') return;
    const k = step.speed === 'slow' ? 1.6 : step.speed === 'fast' ? 0.6 : 1;
    const start = (node: SVGElement, motion: string, offset = 0) => {
      const [ms, timing] = MOTION[motion];
      node.dataset.anim = motion;
      node.dataset.animStart = String(performance.now() - offset);
      // at rest a wisp is shown a third of its way up (at its very start it is not seen yet)
      const delay = this.motion === 'rest' ? -(motion === 'wisp' ? ms * k * 0.3 : 0) : this.css ? this.beatAt + offset : -offset;
      node.style.animation = `ct-${motion} ${Math.round(ms * k)}ms ${timing} ${Math.round(delay)}ms infinite`;
      if (this.motion === 'rest') node.style.animationPlayState = 'paused';
    };
    if (step.effect !== 'steam') {
      for (const p of parts) start(p, step.effect);
      return;
    }
    // three wisps over the element's top, each a little later than the one before
    const box = this.boxOf(entry.els, entry.dx, entry.dy);
    const wisps = el('g');
    wisps.dataset.steam = id;
    [-0.18, 0, 0.18].forEach((dx, n) => {
      const x = box.x + box.w * (0.5 + dx);
      const path = el('path', { d: `M${x} ${box.y - 4} q 6 -9 0 -18 q -6 -9 0 -18`, fill: 'none', stroke: '#8C8578', 'stroke-width': 2, 'stroke-linecap': 'round' });
      wisps.append(path);
      start(path, 'wisp', n * 700);
    });
    this.layers.ink.append(wisps);
    this.steam.set(id, wisps);
  }

  /** Lottie: the animation in a square of `size` centred at `at`, inside the drawing's own SVG (so a picture, a GIF or a
   * video catches it). It plays in the lesson; at rest and in the SVG that draws itself with no script, it stays on
   * its middle frame. With no data or no player, a dashed square says where it plays. The reviewer measures the
   * square (data-lottie, its box). */
  private lottie(step: Extract<Step, { type: 'lottie' }>, index: string, scope: Scope, hidden: boolean): Reveal[] {
    const [cx, cy] = this.pt(step.at, scope);
    const size = step.size === undefined ? 120 : num(step.size, scope);
    const [x, y] = [cx - size / 2, cy - size / 2];
    const group = el('g');
    group.dataset.lottie = step.src;
    this.layers.ink.append(group);
    group.append(el('rect', { x, y, width: size, height: size, fill: 'none', stroke: 'none', 'data-box': 1 }));
    const data = this.lotties[step.src];
    if (data && lottiePlayer) {
      const host = el('g');
      group.append(host);
      const anim = lottiePlayer.loadAnimation({
        container: host, renderer: 'svg', loop: step.loop ?? true, autoplay: this.motion === 'run' && !this.css,
        animationData: JSON.parse(JSON.stringify(data)),
      });
      const inner = host.querySelector('svg');
      if (inner) for (const [k, v] of Object.entries({ x, y, width: size, height: size })) inner.setAttribute(k, String(v));
      if (this.motion === 'rest' || this.css) anim.goToAndStop(Math.floor(anim.totalFrames / 2), true);
      this.playing.push(anim);
    } else {
      const o = this.roughOpts({ color: '#8C8578', dashed: true }, Number(index.split('_')[0]) * 7 + 3);
      group.append(...this.made(() => this.addDrawable(this.gen.rectangle(x, y, size, size, o), { color: '#8C8578', dashed: true }, false)));
      this.addText({ type: 'text', at: [cx, cy + 8], text: `▶ ${step.src}`, size: 20, anchor: 'middle', style: { color: '#8C8578' } }, `${index}-lottie`, scope, false, group);
    }
    if (hidden) group.style.opacity = '0';
    return [{ kind: 'fade', el: group, opacity: 1 }];
  }

  private boxOf(els: SVGGraphicsElement[], dx: number, dy: number): Box {
    const boxes = els.map((e) => e.getBBox());
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    const w = Math.max(...boxes.map((b) => b.x + b.width)) - x, h = Math.max(...boxes.map((b) => b.y + b.height)) - y;
    return { x: x + dx, y: y + dy, w, h };
  }

  /** Puts a named element at an offset from where it was drawn (its own transform, like a text's rotation, kept). */
  private place(entry: Named, dx: number, dy: number) {
    for (const node of entry.els) {
      if (node.dataset.base === undefined) node.dataset.base = node.getAttribute('transform') ?? '';
      node.setAttribute('transform', `translate(${dx} ${dy}) ${node.dataset.base}`.trim());
      node.dataset.dx = String(dx);
      node.dataset.dy = String(dy);
    }
  }

  private makePencil(): SVGGElement {
    const g = el('g', { 'aria-hidden': 'true', class: 'dw-pencil' });
    g.style.opacity = '0';
    if (this.theme === 'business') return g; // business draws with no pencil: the strokes still appear in order
    g.style.transition = 'opacity .25s';
    g.style.pointerEvents = 'none';
    // the pencil tip at the origin (0,0); its body rising to the right
    const inner = el('g', { transform: 'translate(-3,-46) scale(1.15)' });
    inner.append(
      el('path', { d: 'M3 40 L 8 28 L 33 3 L 41 11 L 16 36 Z', fill: '#FFD25E', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      el('path', { d: 'M3 40 L 8 28 L 16 36 Z', fill: '#F1D9B5', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      el('path', { d: 'M3 40 L 5.3 34.4 L 8.6 37.7 Z', fill: INK }),
      el('path', { d: 'M29 7 L 37 15', stroke: INK, 'stroke-width': 2 }),
    );
    g.append(inner);
    return g;
  }

  private roughOpts(style: Style | undefined, seed: number): Options {
    const business = this.theme === 'business';
    return {
      stroke: style?.color ?? INK,
      strokeWidth: style?.width ?? (business ? 2 : 2.6),
      // business: straight and steady, whatever the recipe asked for the hand
      roughness: business ? 0 : style?.roughness ?? 1.6,
      bowing: business ? 0 : style?.bowing ?? 1.4,
      fill: style?.fill,
      fillStyle: business ? 'solid' : style?.fillStyle ?? 'hachure',
      hachureGap: 7,
      seed,
    };
  }

  /** The face of a text, and its size: the theme's own in business. */
  private face(font: 'hand' | 'body'): string {
    return this.theme === 'business' ? BUSINESS_FONT : FONTS[font];
  }
  private sized(size: number, font: 'hand' | 'body'): number {
    return this.theme === 'business' && font === 'hand' ? Math.round(size * HAND_SCALE) : size;
  }

  /** A colour as drawn: on the chalkboard the palette's inks turn to chalk; in business, to its sober palette. */
  private tint(c: string | undefined): string | undefined {
    if (!c) return c;
    if (this.theme === 'chalkboard') return CHALK[c.toLowerCase()] ?? c;
    if (this.theme === 'business') return BUSINESS[c.toLowerCase()] ?? c;
    return c;
  }

  private pt(p: Point, scope: Scope): [number, number] {
    return [num(p[0], scope), num(p[1], scope)];
  }

  private build(step: Step, index: string, seed: number, scope: Scope, hidden: boolean): Reveal[] {
    const o = this.roughOpts(step.style, seed);
    const g = this.gen;
    const P = (p: Point) => this.pt(p, scope);

    switch (step.type) {
      case 'card': {
        const [x, y] = P(step.at);
        const w = num(step.w, scope), h = num(step.h, scope);
        const lines = step.lines ?? [];
        if (w < 40 || h < 70 + lines.length * 28) throw new Error(`Card "${step.title}": not enough room for its content.`);
        const reveals = this.addDrawable(g.rectangle(x, y, w, h, o), step.style, hidden);
        const content = [step.title, ...lines];
        content.forEach((text, line) => {
          const reveal = this.addText({
            type: 'text', at: [x + w / 2, y + 38 + line * 28], text,
            size: line === 0 ? 30 : 22, anchor: 'middle', style: { color: step.style?.color },
          }, `${index}-${line}`, scope, hidden);
          if (reveal.width > w - 24) throw new Error(`Card "${step.title}": text too wide; raise w or shorten the line.`);
          reveals.push(reveal);
        });
        return reveals;
      }
      case 'line':
        return this.addDrawable(g.line(...P(step.from), ...P(step.to), o), step.style, hidden);
      case 'arrow':
        return this.arrow(P(step.from), P(step.to), o, step.style, hidden);
      case 'polyline':
        return this.addDrawable(g.linearPath(step.points.map(P), o), step.style, hidden);
      case 'polygon':
        return this.addDrawable(g.polygon(step.points.map(P), o), step.style, hidden);
      case 'curve':
        return this.addDrawable(g.curve(step.points.map(P), o), step.style, hidden);
      case 'circle': {
        const [cx, cy] = P(step.center);
        return this.addDrawable(g.circle(cx, cy, num(step.r, scope) * 2, o), step.style, hidden);
      }
      case 'ellipse': {
        const [cx, cy] = P(step.center);
        return this.addDrawable(g.ellipse(cx, cy, num(step.rx, scope) * 2, num(step.ry, scope) * 2, o), step.style, hidden);
      }
      case 'plot':
        return this.addDrawable(g.curve(this.samplePlot(step, scope), o), step.style, hidden);
      case 'highlight': {
        const [x1, y1] = P(step.from);
        const [x2, y2] = P(step.to);
        const path = el('path', {
          d: `M${x1} ${y1} L${x2} ${y2}`,
          // On the chalkboard the marker is dimmed: chalk over a bright yellow cannot be read.
          stroke: this.theme === 'chalkboard' && !step.style?.color ? '#7C6E26' : this.tint(step.style?.color ?? '#FFE45C') ?? '#FFE45C',
          'stroke-width': step.thickness ?? 18,
          'stroke-linecap': 'round',
          fill: 'none',
          opacity: step.style?.opacity ?? 0.8,
        });
        path.dataset.marker = '1';
        this.layers.highlight.append(path);
        return [this.hide(path, hidden)];
      }
      case 'text':
        return [this.addText(step, index, scope, hidden)];
      case 'pause': case 'repeat': case 'when': case 'row': case 'column': case 'grid': case 'chain':
        // repeat and when are unfolded into their steps before building (drawing/pieces.ts); arrangements in arrange()
        return [];
      case 'axis': case 'timeline':
        return this.line(step, index, o, scope, hidden);
      case 'balloon':
        return this.balloon(step, index, o, scope, hidden);
      case 'brace':
        return this.brace(step, index, o, scope, hidden);
      case 'note':
        return this.note(step, index, o, scope, hidden);
      case 'table':
        return this.table(step, index, o, scope, hidden);
      case 'bars':
        return this.bars(step, index, o, scope, hidden);
      case 'prop':
        return this.prop(step, index, o, scope, hidden);
      case 'counter': {
        const [x, y] = P(step.at);
        const value = num(step.value, scope);
        const group = el('g');
        const text = el('text', {
          x, y,
          fill: this.tint(step.style?.color ?? INK) ?? INK,
          'font-family': this.face('hand'),
          'font-size': this.sized(step.size ?? 34, 'hand'),
          'font-weight': this.theme === 'business' ? 600 : 700,
          'text-anchor': step.anchor ?? 'start',
        });
        text.textContent = counterText(step.format, hidden ? 0 : value, scope, this.locale);
        group.append(text);
        this.layers.ink.append(group);
        return [{ kind: 'count', el: text, format: step.format, value, scope, locale: this.locale }];
      }
      case 'link': {
        const [a, b] = [this.named.get(ref(step.from, scope)), this.named.get(ref(step.to, scope))];
        // An element a `when` left out: nothing to point at.
        if (!a || !b) return [];
        const [from, to] = linkEnds(this.boxOf(a.els, a.dx, a.dy), this.boxOf(b.els, b.dx, b.dy));
        const reveals = this.arrow(from, to, o, step.style, hidden);
        if (step.label) {
          const label = linkLabel(from, to);
          reveals.push(this.addText({ type: 'text', at: label.at, text: step.label, size: 22, anchor: label.anchor, style: { color: step.style?.color } }, `${index}-label`, scope, hidden));
        }
        return reveals;
      }
      case 'animate':
        this.animate(step, scope);
        return [];
      case 'lottie':
        return this.lottie(step, index, scope, hidden);
      case 'move': {
        const entry = this.named.get(ref(step.target, scope));
        if (!entry) return [];
        const [x, y] = P(step.to);
        const from: XY = [entry.dx, entry.dy];
        const to: XY = [x - entry.anchor[0], y - entry.anchor[1]];
        // Where it ends is known at once (a link drawn later points at it there); on screen it walks during the beat.
        [entry.dx, entry.dy] = to;
        if (!hidden) {
          this.place(entry, ...to);
          return this.css ? [{ kind: 'move', entry, from, to, along: step.along ?? 'line', ms: step.ms }] : [];
        }
        return [{ kind: 'move', entry, from, to, along: step.along ?? 'line', ms: step.ms }];
      }
    }
  }

  /** Onda 1: an axis (arrow, marks, numbers, its label at the end) or a timeline (line, marks, label above, text under). */
  private line(step: Extract<Step, { type: 'axis' | 'timeline' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const [from, to] = [this.pt(step.from, scope), this.pt(step.to, scope)];
    const domain: [number, number] = [num(step.domain[0], scope), num(step.domain[1], scope)];
    if (domain[0] === domain[1]) throw new Error(`${step.type === 'axis' ? 'Axis' : 'Timeline'}: the domain needs two different ends.`);
    const n = outside(from, to);
    const across = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]);
    const color = step.style?.color;
    const text = (at: XY, t: string, k: string, size = 22, anchor: 'start' | 'middle' | 'end' = across ? 'middle' : n[0] < 0 ? 'end' : 'start', font: 'hand' | 'body' = 'hand') =>
      this.addText({ type: 'text', at, text: t, size, anchor, font, style: { color } }, `${index}-${k}`, scope, hidden);
    const tick = (p: XY, k: number, len: number) =>
      this.addDrawable(this.gen.line(p[0] - n[0] * len, p[1] - n[1] * len, p[0] + n[0] * len, p[1] + n[1] * len, { ...o, seed: o.seed! + 10 + k }), step.style, hidden);
    // Text beside a line sits on its baseline: across, a little lower than the offset; beside, centred on the mark.
    const off = (p: XY, d: number): XY => [p[0] + n[0] * d, p[1] + n[1] * d + (across ? (n[1] > 0 ? 8 : -2) : 7)];
    if (step.type === 'axis') {
      const reveals = this.arrow(from, to, o, step.style, hidden);
      axisValues(domain, step.ticks).forEach((v, k) => {
        const p = onLine(from, to, domain, v);
        if (!p) return;
        reveals.push(...tick(p, k, 7), text(off(p, 22), interpolate(step.format ?? '{v}', { ...scope, v }, this.locale), `t${k}`));
      });
      if (step.label) reveals.push(text(across ? [to[0], to[1] + n[1] * 56 + 8] : [to[0], to[1] - 22], step.label, 'label', 24, across ? 'end' : 'middle'));
      return reveals;
    }
    const reveals = this.addDrawable(this.gen.line(...from, ...to, o), step.style, hidden);
    step.marks.forEach((m, k) => {
      const p = onLine(from, to, domain, num(m.at, scope));
      if (!p) return;
      reveals.push(...tick(p, k, 10));
      if (m.label) reveals.push(text(off(p, -26), m.label, `l${k}`, 26, across ? 'middle' : n[0] < 0 ? 'start' : 'end'));
      if (m.text) reveals.push(text(off(p, 30), m.text, `x${k}`, 21));
    });
    return reveals;
  }

  private arrow(from: XY, to: XY, o: Options, style: Style | undefined, hidden: boolean): Reveal[] {
    return [...this.addDrawable(this.gen.line(...from, ...to, o), style, hidden), ...this.head(from, to, o, style, hidden)];
  }

  /** An arrowhead at `to`, pointing the way from `from`. */
  private head(from: XY, to: XY, o: Options, style: Style | undefined, hidden: boolean): Reveal[] {
    const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const size = 16;
    const a1: XY = [to[0] - size * Math.cos(ang - 0.45), to[1] - size * Math.sin(ang - 0.45)];
    const a2: XY = [to[0] - size * Math.cos(ang + 0.45), to[1] - size * Math.sin(ang + 0.45)];
    return this.addDrawable(this.gen.linearPath([a1, to, a2], { ...o, seed: o.seed! + 1 }), style, hidden);
  }

  // ---------- onda 2 (spec 2026-10-30, chalk-talk): balloon, brace, note, table, bars ----------

  /** How wide a text is drawn, measured on the paper and taken away. */
  private textWidth(t: string, size: number, font: 'hand' | 'body', weight = font === 'body' ? 400 : this.theme === 'business' ? 600 : 700): number {
    const node = el('text', { 'font-family': this.face(font), 'font-size': this.sized(size, font), 'font-weight': weight });
    node.textContent = t;
    this.layers.ink.append(node);
    const w = node.getComputedTextLength();
    node.remove();
    return w;
  }

  /** The text in lines no wider than `width` (a word longer than that keeps its own line). */
  private wrap(t: string, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const word of t.split(/\s+/).filter(Boolean)) {
      const last = lines.at(-1);
      if (last !== undefined && this.textWidth(`${last} ${word}`, size, 'hand') <= width) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  }

  private balloon(step: Extract<Step, { type: 'balloon' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const target = this.named.get(ref(step.to, scope));
    if (!target) return [];
    const tb = this.boxOf(target.els, target.dx, target.dy);
    const size = step.size ?? 24;
    const lines = this.wrap(interpolate(step.text, scope, this.locale), size, step.width ?? 240);
    const w = Math.max(...lines.map((l) => this.textWidth(l, size, 'hand'))) + 32;
    const h = lines.length * size * 1.2 + 22;
    // The side asked for, else the first other side where the bubble fits on the paper — slid along its side first
    // (onda B: a person at the paper's edge keeps the bubble above it, moved inwards, instead of losing it to a side).
    const sides: Side[] = [step.side ?? 'above', 'right', 'left', 'above', 'below'];
    const slide = (side: Side, [sx, sy]: XY): XY => side === 'above' || side === 'below'
      ? [Math.max(30, Math.min(sx, this.paper.w - 30 - w)), sy]
      : [sx, Math.max(30, Math.min(sy, this.paper.h - 30 - h))];
    const spots = sides.map((side) => slide(side, placeDelta({ x: 0, y: 0, w, h }, tb, side, 28)));
    let [x, y] = spots.find(([sx, sy]) => sx >= 0 && sy >= 0 && sx + w <= this.paper.w && sy + h <= this.paper.h) ?? spots[0];
    x += this.leafNudge?.[0] ?? 0;
    y += this.leafNudge?.[1] ?? 0;
    const [fx, fy] = fitDelta({ x, y, w, h }, this.paper.w, this.paper.h);
    [x, y] = [x + fx, y + fy];
    const r = 16;
    const bubble = `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;
    const fill: Options = { ...o, fill: step.style?.fill ?? '#FFFFFF', fillStyle: 'solid', roughness: Math.min(o.roughness ?? 1.6, 1) };
    const reveals = this.addDrawable(this.gen.path(bubble, fill), step.style, hidden);
    const c: XY = [x + w / 2, y + h / 2];
    const tip = edgePoint(tb, c, 6);
    const base = edgePoint({ x, y, w, h }, tip, 0);
    if (step.kind === 'thought') {
      for (const [t, rr, k] of [[0.35, 7, 2], [0.7, 4, 3]] as const) {
        const p: XY = [base[0] + (tip[0] - base[0]) * t, base[1] + (tip[1] - base[1]) * t];
        reveals.push(...this.addDrawable(this.gen.circle(p[0], p[1], rr * 2, { ...fill, seed: o.seed! + k }), step.style, hidden));
      }
    } else {
      const along: XY = Math.abs(base[0] - c[0]) * h > Math.abs(base[1] - c[1]) * w ? [0, 1] : [1, 0];
      const b1: XY = [base[0] - along[0] * 10, base[1] - along[1] * 10];
      const b2: XY = [base[0] + along[0] * 10, base[1] + along[1] * 10];
      reveals.push(...this.addDrawable(this.gen.polygon([b1, tip, b2], { ...fill, seed: o.seed! + 2 }), step.style, hidden));
    }
    lines.forEach((line, k) => {
      reveals.push(this.addText({ type: 'text', at: [c[0], y + 11 + size * 1.2 * (k + 1) - size * 0.25], text: line, size, anchor: 'middle', style: { color: step.style?.color } }, `${index}-${k}`, scope, hidden));
    });
    return reveals;
  }

  private brace(step: Extract<Step, { type: 'brace' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const [a, b] = [this.pt(step.from, scope), this.pt(step.to, scope)];
    const out = outside(a, b);
    const n: XY = step.flip ? [-out[0], -out[1]] : out;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u: XY = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const d = Math.min(16, len * 0.08);
    const at = (t: number, depth: number): XY => [a[0] + u[0] * len * t + n[0] * depth, a[1] + u[1] * len * t + n[1] * depth];
    const reveals = this.addDrawable(this.gen.curve([a, at(0.06, d), at(0.44, d), at(0.5, d * 2), at(0.56, d), at(0.94, d), b], o), step.style, hidden);
    if (step.label) {
      const across = Math.abs(u[0]) >= Math.abs(u[1]);
      const p = at(0.5, d * 2 + 22);
      const anchor = across ? 'middle' : n[0] < 0 ? 'end' : 'start';
      reveals.push(this.addText({ type: 'text', at: [p[0], p[1] + (across ? (n[1] > 0 ? 8 : -2) : 7)], text: step.label, size: 24, anchor, style: { color: step.style?.color } }, `${index}-label`, scope, hidden));
    }
    return reveals;
  }

  private note(step: Extract<Step, { type: 'note' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const color = step.style?.color ?? '#2F5BEA';
    const reveals: Reveal[] = [];
    const made = this.made(() => {
      reveals.push(this.addText({ type: 'text', at: step.at, text: step.text, size: step.size ?? 24, style: { color } }, `${index}-text`, scope, hidden));
    });
    const box = this.boxOf(made, 0, 0);
    const target = step.to !== undefined ? this.named.get(ref(step.to, scope)) : undefined;
    if (step.to !== undefined && !target) return reveals;
    const tb = target ? this.boxOf(target.els, target.dx, target.dy) : null;
    const goal: XY = tb ? [tb.x + tb.w / 2, tb.y + tb.h / 2] : this.pt(step.point!, scope);
    // The arrow leaves from the middle of the text's side that faces the target (under it, over it, or beside it), so
    // it never starts across the words.
    const [bx, by] = [box.x + box.w / 2, box.y + box.h / 2];
    const below = goal[1] > box.y + box.h, above = goal[1] < box.y;
    const from: XY = below ? [bx, box.y + box.h + 6] : above ? [bx, box.y - 6] : goal[0] > bx ? [box.x + box.w + 8, by] : [box.x - 8, by];
    const to = tb ? edgePoint(tb, from, 8) : goal;
    const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    // The arc bends to the side away from the note's own text.
    const side = (k: number): XY => [mx - ((to[1] - from[1]) / len) * len * 0.22 * k, my + ((to[0] - from[0]) / len) * len * 0.22 * k];
    const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
    const far = (p: XY) => Math.hypot(p[0] - cx, p[1] - cy);
    const bend = far(side(1)) >= far(side(-1)) ? side(1) : side(-1);
    const ink = { ...o, stroke: color };
    reveals.push(...this.addDrawable(this.gen.curve([from, bend, to], ink), { ...step.style, color }, hidden), ...this.head(bend, to, ink, { ...step.style, color }, hidden));
    return reveals;
  }

  private table(step: Extract<Step, { type: 'table' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const [x, y] = this.pt(step.at, scope);
    const size = step.size ?? 22;
    const header = step.header ?? true;
    const rows = step.rows.map((row) => row.map((cell) => interpolate(cell, scope, this.locale)));
    const cols = Math.max(...rows.map((r) => r.length));
    const font = (r: number): 'hand' | 'body' => (header && r === 0 ? 'hand' : 'body');
    const widths = Array.from({ length: cols }, (_, c) => Math.max(40, ...rows.map((row, r) => (row[c] ? this.textWidth(row[c], size, font(r)) : 0))) + 28);
    const rowH = size * 1.7;
    const [W, H] = [widths.reduce((a, b) => a + b, 0), rowH * rows.length];
    const reveals = this.addDrawable(this.gen.rectangle(x, y, W, H, o), step.style, hidden);
    let seed = o.seed! + 3;
    for (let r = 1; r < rows.length; r++) reveals.push(...this.addDrawable(this.gen.line(x, y + rowH * r, x + W, y + rowH * r, { ...o, seed: seed++, strokeWidth: header && r === 1 ? 2.6 : 1.4 }), step.style, hidden));
    let cx = x;
    widths.slice(0, -1).forEach((w) => {
      cx += w;
      reveals.push(...this.addDrawable(this.gen.line(cx, y, cx, y + H, { ...o, seed: seed++, strokeWidth: 1.4 }), step.style, hidden));
    });
    rows.forEach((row, r) => {
      let left = x;
      row.forEach((cell, c) => {
        if (cell) reveals.push(this.addText({ type: 'text', at: [left + widths[c] / 2, y + rowH * r + rowH * 0.66], text: cell, size, font: font(r), anchor: 'middle', style: { color: step.style?.color } }, `${index}-${r}-${c}`, {}, hidden));
        left += widths[c];
      });
    });
    return reveals;
  }

  private bars(step: Extract<Step, { type: 'bars' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const [bx, by, bw, bh] = [num(step.box.x, scope), num(step.box.y, scope), num(step.box.w, scope), num(step.box.h, scope)];
    const values = step.values.map((v) => num(v, scope));
    // back-of-napkin 0.1.0: with no max, the scale is the largest value the bars reach over every setting the reviewer
    // draws, so the settings compare (fewer orders look smaller, not the same height).
    const reach = () => {
      if (!this.scene) return values;
      return combinations(this.scene).flatMap((combo) => {
        const at = { ...scope, ...buildScope(this.scene!, combo) };
        return step.values.map((v) => { try { return num(v, at); } catch { return 0; } });
      });
    };
    const max = step.max !== undefined ? num(step.max, scope) : Math.max(...values, ...reach(), 0) || 1;
    const slot = bw / values.length;
    const fill = step.style?.fill ?? '#2F5BEA';
    const reveals = this.addDrawable(this.gen.line(bx, by + bh, bx + bw, by + bh, o), step.style, hidden);
    values.forEach((v, k) => {
      const h = Math.max(0, Math.min(bh, (v / max) * bh));
      const cx = bx + slot * k + slot / 2;
      if (h >= 1) reveals.push(...this.addDrawable(this.gen.rectangle(cx - slot * 0.3, by + bh - h, slot * 0.6, h, { ...o, fill, fillStyle: this.theme === 'business' ? 'solid' : step.style?.fillStyle ?? 'hachure', seed: o.seed! + 5 + k }), { ...step.style, fill }, hidden));
      reveals.push(this.addText({ type: 'text', at: [cx, by + bh - h - 10], text: interpolate(step.format ?? '{v}', { ...scope, v }, this.locale), size: 22, anchor: 'middle', style: { color: step.style?.color } }, `${index}-v${k}`, scope, hidden));
      const label = step.labels?.[k];
      if (label) reveals.push(this.addText({ type: 'text', at: [cx, by + bh + 30], text: label, size: 22, anchor: 'middle', style: { color: step.style?.color } }, `${index}-l${k}`, scope, hidden));
    });
    return reveals;
  }

  // A prop is one group (drawing/props.ts), its label under it: the reviewer measures it as one shape.
  private prop(step: Extract<Step, { type: 'prop' }>, index: string, o: Options, scope: Scope, hidden: boolean): Reveal[] {
    const [x, y] = this.pt(step.at, scope);
    const size = step.size === undefined ? DEFAULT_PROP_SIZE : num(step.size, scope);
    const group = el('g');
    group.dataset.prop = step.name;
    this.layers.ink.append(group);
    // Animação: the drawing in a group of its own, so it can move while its label stays still.
    const body = el('g');
    body.dataset.body = '1';
    group.append(body);
    // business: a line icon — the outline in the ink, the main part in the theme's pale blue, the rest white, no mood
    const business = this.theme === 'business';
    const width = step.style?.width ?? (business ? Math.max(1.2, Math.min(2, size / 40)) : Math.max(1.2, Math.min(2.6, size / 36)));
    const reveals: Reveal[] = [];
    placeProp(step.name, [x, y], size, step.flip ?? false, business ? undefined : step.mood, this.figures).forEach((shape, k) => {
      const given = shape.kind !== 'circle' && shape.kind !== 'polygon' ? undefined : shape.main && step.style?.fill ? step.style.fill : shape.fill;
      const fill = !business || given === undefined ? given : 'main' in shape && shape.main ? (step.style?.fill ?? '#E3ECF7') : '#FFFFFF';
      const so: Options = shape.fine
        ? { ...o, strokeWidth: Math.max(0.8, width * 0.45), roughness: 0.3, bowing: 0, fill, fillStyle: 'solid', seed: o.seed! + k }
        : { ...o, strokeWidth: width, fill, fillStyle: step.style?.fillStyle ?? 'solid', seed: o.seed! + k };
      const drawable = shape.kind === 'circle' ? this.gen.circle(shape.c[0], shape.c[1], shape.r * 2, so)
        : shape.kind === 'polygon' ? this.gen.polygon(shape.points, so)
          : shape.kind === 'curve' ? this.gen.curve(shape.points, so)
            : this.gen.linearPath(shape.points, so);
      reveals.push(...this.addDrawable(drawable, { opacity: step.style?.opacity, dashed: step.style?.dashed }, hidden, body));
    });
    if (step.label) {
      reveals.push(this.addText({ type: 'text', at: [x, y + 28], text: step.label, size: 22, anchor: 'middle', style: { color: step.style?.color } }, `${index}-label`, scope, hidden, group));
    }
    return reveals;
  }

  private samplePlot(step: Extract<Step, { type: 'plot' }>, scope: Scope): [number, number][] {
    const v = step.var ?? 'x';
    const [d0, d1] = [num(step.domain[0], scope), num(step.domain[1], scope)];
    const [r0, r1] = [num(step.range[0], scope), num(step.range[1], scope)];
    if (d0 === d1 || r0 === r1) throw new Error('Plot: domain and range need different ends.');
    const bx = num(step.box.x, scope), by = num(step.box.y, scope);
    const bw = num(step.box.w, scope), bh = num(step.box.h, scope);
    const n = step.samples ?? 40;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const x = d0 + ((d1 - d0) * i) / n;
      const y = num(step.fn, { ...scope, [v]: x });
      const sy = by + bh - ((y - r0) / (r1 - r0)) * bh;
      pts.push([bx + ((x - d0) / (d1 - d0)) * bw, Math.max(by, Math.min(by + bh, sy))]);
    }
    return pts;
  }

  private addDrawable(drawable: ReturnType<RoughGenerator['line']>, style: Style | undefined, hidden: boolean, parent: SVGGElement = this.layers.ink): Reveal[] {
    const reveals: Reveal[] = [];
    this.gen.toPaths(drawable).forEach((info) => {
      const path = el('path', {
        d: info.d,
        stroke: this.tint(info.stroke) ?? 'none',
        'stroke-width': info.strokeWidth,
        fill: this.tint(info.fill) ?? 'none',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
      if (style?.opacity !== undefined) path.setAttribute('opacity', String(style.opacity));
      // A fill's hatching is drawn in the fill colour: marked, so the reviewer tells it from an outline.
      if (style?.fill && info.stroke === style.fill && (info.fill ?? 'none') === 'none') path.dataset.hatch = '1';
      parent.append(path);
      if (info.fill && info.fill !== 'none') {
        // a solid fill fades in
        if (hidden) path.style.opacity = '0';
        reveals.push({ kind: 'fade', el: path, opacity: style?.opacity ?? 1 });
      } else {
        reveals.push(this.hide(path, hidden));
        if (style?.dashed) path.dataset.dashed = '1';
        if (style?.dashed && !hidden) path.setAttribute('stroke-dasharray', '9 8');
      }
    });
    return reveals;
  }

  private hide(path: SVGPathElement, hidden: boolean): Reveal {
    const length = path.getTotalLength();
    if (hidden) {
      path.style.strokeDasharray = `${length} ${length}`;
      path.style.strokeDashoffset = `${length}`;
    }
    return { kind: 'path', el: path, length };
  }

  private addText(step: Extract<Step, { type: 'text' }>, index: number | string, scope: Scope, hidden: boolean, parent: SVGGElement = this.layers.ink): Extract<Reveal, { kind: 'text' }> {
    const [x, y] = this.pt(step.at, scope);
    const angle = step.rotate ?? 0;
    const group = el('g', angle ? { transform: `rotate(${angle} ${x} ${y})` } : {});
    const text = el('text', {
      x,
      y,
      fill: this.tint(step.style?.color ?? INK) ?? INK,
      'font-family': this.face(step.font ?? 'hand'),
      'font-size': this.sized(step.size ?? 30, step.font ?? 'hand'),
      'font-weight': step.font === 'body' ? 400 : this.theme === 'business' ? 600 : 700,
      'text-anchor': step.anchor ?? 'start',
    });
    text.textContent = interpolate(step.text, scope, this.locale);
    group.append(text);
    parent.append(group);

    const box = text.getBBox();
    const clipId = `${this.uid}-clip-${this.run}-${index}`;
    const clip = el('clipPath', { id: clipId });
    const rect = el('rect', { x: box.x - 4, y: box.y - 12, width: hidden ? 0 : box.width + 8, height: box.height + 24 });
    clip.append(rect);
    this.defs.append(clip);
    text.setAttribute('clip-path', `url(#${clipId})`);
    return {
      kind: 'text',
      clip: rect,
      width: box.width + 8,
      x: box.x - 4,
      y: y + 2,
      angle,
      ox: x,
      oy: y,
    };
  }

  // ---------- animation ----------

  private play(reveals: Reveal[], duration: number, runId: number) {
    const lead = reveals.find((r) => r.kind === 'text') ?? reveals.find((r) => r.kind === 'path');
    this.layers.pencil.style.opacity = lead ? '1' : '0';
    return this.tween(duration, runId, (p) => {
      for (const r of reveals) {
        if (r.kind === 'path') this.revealPath(r, p, r === lead);
        else if (r.kind === 'text') this.revealText(r, p, r === lead);
        else if (r.kind === 'count') r.el.textContent = counterText(r.format, p === 1 ? r.value : countAt(r.value, p), r.scope, r.locale);
        else if (r.kind === 'move') {
          const t = r.ms ? Math.min(1, (p * duration) / r.ms) : p;
          this.place(r.entry, ...pointAlong(r.from, r.to, t, r.along));
        } else r.el.style.opacity = String(p * r.opacity);
      }
    });
  }

  private revealPath(r: Extract<Reveal, { kind: 'path' }>, p: number, follow: boolean) {
    const drawn = r.length * p;
    r.el.style.strokeDashoffset = String(r.length - drawn);
    if (follow) {
      const pt = r.el.getPointAtLength(drawn);
      this.layers.pencil.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
    }
    if (p === 1) {
      r.el.style.strokeDasharray = '';
      r.el.style.strokeDashoffset = '';
      if (r.el.dataset.dashed) r.el.setAttribute('stroke-dasharray', '9 8');
    }
  }

  private revealText(r: Extract<Reveal, { kind: 'text' }>, p: number, follow: boolean) {
    const w = r.width * p;
    r.clip.setAttribute('width', String(w));
    if (!follow) return;
    const pencil = this.layers.pencil;
    const rad = (r.angle * Math.PI) / 180;
    const dx = r.x + w - r.ox;
    const dy = r.y - r.oy;
    const px = r.ox + dx * Math.cos(rad) - dy * Math.sin(rad);
    const py = r.oy + dx * Math.sin(rad) + dy * Math.cos(rad);
    pencil.setAttribute('transform', `translate(${px} ${py - 6 - Math.abs(Math.sin(p * 40)) * 7})`);
  }

  /** Spec 2026-10-30 (SVG animado): the beat as CSS animations that start `at` ms after the drawing opens. Each one only
   * fills backwards, so before its turn a stroke is undrawn and after it the element is what the still drawing has. */
  private schedule(reveals: Reveal[], at: number, duration: number) {
    if (duration <= 0) return;
    const run = (node: SVGElement, name: string, ms = duration, delay = at, timing = EASE, fill = 'backwards') => {
      node.style.animation = `${name} ${Math.round(ms)}ms ${timing} ${Math.round(delay)}ms ${fill}`;
    };
    for (const r of reveals) {
      if (r.kind === 'path') {
        r.el.style.setProperty('--l', String(Math.ceil(r.length) + 1));
        run(r.el, 'ct-draw');
      } else if (r.kind === 'text') {
        r.clip.style.transformBox = 'fill-box';
        r.clip.style.transformOrigin = '0 0';
        run(r.clip, 'ct-write');
      } else if (r.kind === 'fade') run(r.el, 'ct-fade');
      else if (r.kind === 'count') {
        // The number counting up: a few frames, each shown in its slot; the final value waits for the end of the beat.
        const frames = 12;
        const slot = duration / frames;
        for (let k = 0; k < frames; k++) {
          const frame = r.el.cloneNode() as SVGTextElement;
          frame.textContent = counterText(r.format, countAt(r.value, ease(k / frames)), r.scope, r.locale);
          frame.style.opacity = '0';
          run(frame, 'ct-show', slot, at + k * slot, 'step-end', 'none');
          r.el.before(frame);
        }
        run(r.el, 'ct-wait', at + duration, 0, 'step-end');
      } else if (r.kind === 'move') {
        // Each node goes in a group that starts where the move starts; a later move wraps it again, and the shifts add up.
        const mid = pointAlong(r.from, r.to, 0.5, r.along);
        for (const node of r.entry.els) {
          const wrap = el('g');
          node.replaceWith(wrap);
          wrap.append(node);
          wrap.style.setProperty('--fx', `${r.from[0] - r.to[0]}px`);
          wrap.style.setProperty('--fy', `${r.from[1] - r.to[1]}px`);
          wrap.style.setProperty('--mx', `${mid[0] - r.to[0]}px`);
          wrap.style.setProperty('--my', `${mid[1] - r.to[1]}px`);
          run(wrap, 'ct-move', r.ms ?? duration);
        }
      }
    }
  }

  private tween(ms: number, runId: number, frame: (p: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      let previous = performance.now();
      let elapsed = 0;
      const tick = (now: number) => {
        if (runId !== this.run) return reject(new Cancelled());
        elapsed += (now - previous) * this.speed;
        previous = now;
        const t = Math.min(1, elapsed / Math.max(1, ms));
        frame(t === 1 ? 1 : ease(t));
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

}

/** Onda B: the recipe's figures on the props' unit box — the 0–100 grid (y down, standing at 50,100) becomes x −0.5..0.5,
 * y −1..0. */
function figureShapes(defs: Record<string, FigureDef> | undefined): Record<string, PropShape[]> {
  const unit = ([x, y]: [number, number]): [number, number] => [(x - 50) / 100, (y - 100) / 100];
  return Object.fromEntries(Object.entries(defs ?? {}).map(([name, def]) => [name, def.shapes.map((shape, k): PropShape =>
    shape.kind === 'circle'
      ? { kind: 'circle', c: unit(shape.c), r: shape.r / 100, fill: shape.fill, main: k === 0 }
      : shape.kind === 'polygon'
        ? { kind: 'polygon', points: shape.points.map(unit), fill: shape.fill, main: k === 0 }
        : { kind: shape.kind, points: shape.points.map(unit) })]));
}
