// Spec 2026-10-28 (Ponte): a safe arithmetic evaluator, no eval. A recipe written by a model may use numbers or
// expressions such as "x0 + b*k" or "sqrt(a^2 + b^2)"; never replace this with eval or new Function.
// Spec 2026-10-29 (evoluir o desenho): comparisons (> < >= <= == !=) and `and`, `or`, `not`, for `when` — a
// condition is a number: true is 1, false is 0, and any non-zero value counts as true.

export type Scope = Record<string, number>;

const FUNCS: Record<string, (...args: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  min: Math.min,
  max: Math.max,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  pow: Math.pow,
  log: Math.log,
  exp: Math.exp,
};

const CONSTS: Scope = { pi: Math.PI, e: Math.E };

/** Words of the condition grammar: not names of values. */
export const WORDS = ['and', 'or', 'not'];

export class ExprError extends Error {}

type Token = { kind: 'num'; value: number } | { kind: 'id'; value: string } | { kind: 'op'; value: string };

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  const re = /\s*(\d+(?:\.\d+)?|\.\d+|[A-Za-z_][A-Za-z_0-9]*|>=|<=|==|!=|[-+*/^(),<>])/y;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new ExprError(`Unexpected character in "${src}" (position ${pos})`);
    const t = m[1];
    if (/^[\d.]/.test(t)) tokens.push({ kind: 'num', value: parseFloat(t) });
    else if (/^[A-Za-z_]/.test(t)) tokens.push({ kind: 'id', value: t });
    else tokens.push({ kind: 'op', value: t });
    pos = re.lastIndex;
  }
  return tokens;
}

class Parser {
  private i = 0;
  private tokens: Token[];
  private scope: Scope;
  private src: string;
  constructor(tokens: Token[], scope: Scope, src: string) {
    this.tokens = tokens;
    this.scope = scope;
    this.src = src;
  }

  parse(): number {
    const v = this.or();
    if (this.i < this.tokens.length) throw new ExprError(`Leftover input at the end of "${this.src}"`);
    return v;
  }

  private peekOp(...ops: string[]): string | null {
    const t = this.tokens[this.i];
    return t && t.kind === 'op' && ops.includes(t.value) ? t.value : null;
  }

  private expect(op: string) {
    if (!this.peekOp(op)) throw new ExprError(`Expected "${op}" in "${this.src}"`);
    this.i++;
  }

  private word(w: string): boolean {
    const t = this.tokens[this.i];
    return !!t && t.kind === 'id' && t.value === w;
  }

  private or(): number {
    let v = this.and();
    while (this.word('or')) {
      this.i++;
      const r = this.and();
      v = v !== 0 || r !== 0 ? 1 : 0;
    }
    return v;
  }

  private and(): number {
    let v = this.not();
    while (this.word('and')) {
      this.i++;
      const r = this.not();
      v = v !== 0 && r !== 0 ? 1 : 0;
    }
    return v;
  }

  private not(): number {
    if (this.word('not')) {
      this.i++;
      return this.not() === 0 ? 1 : 0;
    }
    return this.compare();
  }

  private compare(): number {
    const v = this.sum();
    const op = this.peekOp('>', '<', '>=', '<=', '==', '!=');
    if (!op) return v;
    this.i++;
    const r = this.sum();
    const result = op === '>' ? v > r : op === '<' ? v < r : op === '>=' ? v >= r : op === '<=' ? v <= r : op === '==' ? v === r : v !== r;
    return result ? 1 : 0;
  }

  private sum(): number {
    let v = this.term();
    let op: string | null;
    while ((op = this.peekOp('+', '-'))) {
      this.i++;
      const r = this.term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  private term(): number {
    let v = this.unary();
    let op: string | null;
    while ((op = this.peekOp('*', '/'))) {
      this.i++;
      const r = this.unary();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }

  // unary minus binds looser than the power: -2^2 = -4, as in maths
  private unary(): number {
    if (this.peekOp('-')) {
      this.i++;
      return -this.unary();
    }
    if (this.peekOp('+')) {
      this.i++;
      return this.unary();
    }
    return this.power();
  }

  private power(): number {
    const base = this.primary();
    if (this.peekOp('^')) {
      this.i++;
      return Math.pow(base, this.unary());
    }
    return base;
  }

  private primary(): number {
    const t = this.tokens[this.i];
    if (!t) throw new ExprError(`Incomplete expression: "${this.src}"`);
    if (t.kind === 'num') {
      this.i++;
      return t.value;
    }
    if (t.kind === 'id') {
      this.i++;
      if (this.peekOp('(')) {
        if (!Object.hasOwn(FUNCS, t.value)) throw new ExprError(`Unknown function "${t.value}"`);
        const fn = FUNCS[t.value];
        this.i++;
        const args: number[] = [];
        if (!this.peekOp(')')) {
          args.push(this.or());
          while (this.peekOp(',')) {
            this.i++;
            args.push(this.or());
          }
        }
        this.expect(')');
        return fn(...args);
      }
      if (WORDS.includes(t.value)) throw new ExprError(`"${t.value}" needs parentheses here, in "${this.src}"`);
      if (Object.hasOwn(this.scope, t.value)) return this.scope[t.value];
      if (Object.hasOwn(CONSTS, t.value)) return CONSTS[t.value];
      throw new ExprError(`Unknown variable "${t.value}" in "${this.src}"`);
    }
    if (t.value === '(') {
      this.i++;
      const v = this.or();
      this.expect(')');
      return v;
    }
    throw new ExprError(`Unexpected symbol "${t.value}" in "${this.src}"`);
  }
}

export function evaluate(src: string, scope: Scope): number {
  return new Parser(tokenize(src), scope, src).parse();
}

/** A number, or an expression as text. */
export function num(v: number | string, scope: Scope): number {
  const result = typeof v === 'number' ? v : evaluate(v, scope);
  if (!Number.isFinite(result)) throw new ExprError(`Non-finite result in "${v}".`);
  return result;
}

/** Spec 2026-10-30 (chalk-talk): numbers follow the recipe's `locale`; pt-BR when it has none (the first recipes). */
export const DEFAULT_LOCALE = 'pt-BR';

export function formatNumber(n: number, digits?: number, locale = DEFAULT_LOCALE): string {
  if (!isFinite(n)) return '?';
  const opts: Intl.NumberFormatOptions =
    digits === undefined
      ? { maximumFractionDigits: 2, minimumFractionDigits: 0 }
      : { maximumFractionDigits: digits, minimumFractionDigits: digits };
  return new Intl.NumberFormat(locale, opts).format(n);
}

/** Replaces {expr} and {expr:digits} with the value, formatted for `locale`. E.g. "telha ≈ {sqrt(a^2+b^2):1} m". */
export function interpolate(text: string, scope: Scope, locale = DEFAULT_LOCALE): string {
  return text.replace(/\{([^{}:]+)(?::(\d))?\}/g, (_, src: string, digits?: string) =>
    formatNumber(num(src, scope), digits === undefined ? undefined : Number(digits), locale),
  );
}
