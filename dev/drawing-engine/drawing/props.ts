// Spec 2026-10-29 (evoluir o desenho), front 2: the props — a closed library of everyday things drawn in the same hand
// as the other strokes, so a recipe asks for "person" instead of drawing a person with twelve steps. Each prop is a
// few simple shapes in a unit box: x from -0.5 to 0.5, y from -1 (top) to 0 (bottom). The origin, a step's `at`, is
// the bottom centre (where the thing stands); `size` is the side of that box in pixels. Pure: the renderer turns
// shapes into Rough.js. Spec 2026-10-30 (chalk-talk): the names are English; the first Portuguese ones stay valid as
// aliases, so saved recipes keep opening (a recipe is never rewritten).

export const PROP_NAMES = [
  'person', 'person-pointing', 'person-sitting', 'house', 'car', 'bus', 'coin', 'phone', 'document',
  'server', 'bank', 'cloud', 'queue', 'desk', 'computer', 'clock', 'lock', 'money-arrow',
  // Onda 2 (spec 2026-10-30, chalk-talk)
  'tree', 'school', 'hospital', 'factory', 'truck', 'cart', 'safe', 'bulb', 'gear', 'database', 'robot',
  // Onda B (spec 2026-11-01, chalk-talk): logistics, cloud, school
  'ship', 'container', 'warehouse', 'box', 'pallet', 'shop', 'shelf', 'field', 'cup',
  'function', 'api-gateway', 'cache', 'cluster',
  'board', 'book', 'pencil',
] as const

export type PropName = (typeof PROP_NAMES)[number]

export const PROP_ALIASES: Record<string, PropName> = {
  pessoa: 'person',
  'pessoa-apontando': 'person-pointing',
  'pessoa-sentada': 'person-sitting',
  casa: 'house',
  carro: 'car',
  onibus: 'bus',
  moeda: 'coin',
  celular: 'phone',
  documento: 'document',
  servidor: 'server',
  banco: 'bank',
  nuvem: 'cloud',
  fila: 'queue',
  mesa: 'desk',
  computador: 'computer',
  relogio: 'clock',
  cadeado: 'lock',
  'seta-dinheiro': 'money-arrow',
}

/** A prop's name in the contract: the English name, or the old Portuguese one it stands for. */
export const propKey = (name: unknown): PropName | undefined =>
  PROP_NAMES.includes(name as PropName) ? (name as PropName) : typeof name === 'string' && Object.hasOwn(PROP_ALIASES, name) ? PROP_ALIASES[name] : undefined

export const DEFAULT_PROP_SIZE = 80

export const isPropName = (name: unknown): boolean => propKey(name) !== undefined

type XY = [number, number]

// `main` marks the part a step's `style.fill` recolours (a shirt, a car's body).
// `fine` marks a small detail (a face) drawn with a thin, steady line.
export type PropShape =
  | { kind: 'circle'; c: XY; r: number; fill?: string; main?: boolean; fine?: boolean }
  | { kind: 'polygon'; points: XY[]; fill?: string; main?: boolean; fine?: boolean }
  | { kind: 'polyline' | 'curve'; points: XY[]; fine?: boolean }

const C = {
  skin: '#E8C6A5', shirt: '#A9BCC3', wood: '#D8C29C', gold: '#F2C94C', paper: '#FFFFFF', screen: '#DCE8F0',
  device: '#5B6B7C', roof: '#D9785F', wall: '#F3E3C3', car: '#7FA7C9', bus: '#E9C46A', green: '#7DBE8A',
  dark: '#4A4A4A', metal: '#C9D3DD', board: '#2F4F3F', chalk: '#F2EFE6',
}

const rect = (x: number, y: number, w: number, h: number, fill?: string, main?: boolean): PropShape => ({
  kind: 'polygon', points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, main,
})
const line = (...points: XY[]): PropShape => ({ kind: 'polyline', points })

function person(arms: PropShape[]): PropShape[] {
  return [
    { kind: 'polygon', points: [[-0.15, -0.72], [0.15, -0.72], [0.19, -0.38], [-0.19, -0.38]], fill: C.shirt, main: true },
    { kind: 'circle', c: [0, -0.87], r: 0.11, fill: C.skin },
    ...arms,
    line([-0.08, -0.38], [-0.1, 0]),
    line([0.08, -0.38], [0.1, 0]),
  ]
}

const standing = person([line([-0.15, -0.7], [-0.25, -0.42]), line([0.15, -0.7], [0.25, -0.42])])

/** Moves and shrinks shapes inside the unit box (for a prop made of smaller ones, like the queue). */
function within(shapes: PropShape[], k: number, dx: number): PropShape[] {
  const at = ([x, y]: XY): XY => [dx + x * k, y * k]
  return shapes.map((s) => (s.kind === 'circle' ? { ...s, c: at(s.c), r: s.r * k } : { ...s, points: s.points.map(at) }))
}

// The cloud's outline: the top of four overlapping circles and a flat bottom.
function cloud(): XY[] {
  const circles: [number, number, number][] = [[-0.28, -0.3, 0.18], [-0.06, -0.45, 0.25], [0.2, -0.4, 0.21], [0.37, -0.27, 0.13]]
  const top: XY[] = []
  for (let k = 0; k <= 24; k++) {
    const x = -0.46 + (0.96 * k) / 24
    const ys = circles.filter(([cx, , r]) => Math.abs(x - cx) <= r).map(([cx, cy, r]) => cy - Math.sqrt(Math.max(0, r * r - (x - cx) ** 2)))
    if (ys.length) top.push([x, Math.min(...ys)])
  }
  return [...top, [0.42, -0.12], [-0.4, -0.12]]
}

const PROPS: Record<PropName, PropShape[]> = {
  person: standing,
  'person-pointing': person([line([-0.15, -0.7], [-0.25, -0.42]), line([0.15, -0.69], [0.47, -0.73])]),
  'person-sitting': [
    line([-0.3, -0.8], [-0.27, -0.4]),
    line([-0.32, -0.4], [0.2, -0.4]),
    line([-0.27, -0.4], [-0.27, 0]),
    line([0.16, -0.4], [0.16, 0]),
    { kind: 'polygon', points: [[-0.22, -0.77], [0.04, -0.77], [0.06, -0.44], [-0.22, -0.44]], fill: C.shirt, main: true },
    { kind: 'circle', c: [-0.08, -0.9], r: 0.1, fill: C.skin },
    line([-0.1, -0.44], [0.3, -0.44], [0.32, 0]),
    line([0, -0.74], [0.18, -0.55], [0.3, -0.58]),
  ],
  house: [
    rect(-0.4, -0.6, 0.8, 0.6, C.wall, true),
    { kind: 'polygon', points: [[-0.5, -0.58], [0, -1], [0.5, -0.58]], fill: C.roof },
    rect(-0.08, -0.32, 0.16, 0.32, C.wood),
    rect(0.16, -0.46, 0.16, 0.14, C.screen),
  ],
  car: [
    {
      kind: 'polygon', fill: C.car, main: true,
      points: [[-0.5, -0.14], [-0.5, -0.32], [-0.3, -0.36], [-0.18, -0.56], [0.2, -0.56], [0.32, -0.36], [0.5, -0.32], [0.5, -0.14]],
    },
    { kind: 'polygon', points: [[-0.14, -0.51], [0.17, -0.51], [0.25, -0.37], [-0.22, -0.37]], fill: C.screen },
    { kind: 'circle', c: [-0.28, -0.12], r: 0.1, fill: C.dark },
    { kind: 'circle', c: [0.28, -0.12], r: 0.1, fill: C.dark },
  ],
  bus: [
    rect(-0.5, -0.66, 1, 0.52, C.bus, true),
    ...[-0.42, -0.21, 0, 0.21].map((x) => rect(x, -0.6, 0.15, 0.16, C.screen)),
    line([-0.5, -0.3], [0.5, -0.3]),
    { kind: 'circle', c: [-0.3, -0.12], r: 0.1, fill: C.dark },
    { kind: 'circle', c: [0.3, -0.12], r: 0.1, fill: C.dark },
  ],
  coin: [
    { kind: 'circle', c: [0, -0.42], r: 0.4, fill: C.gold, main: true },
    { kind: 'circle', c: [0, -0.42], r: 0.3 },
    { kind: 'curve', points: [[0.1, -0.56], [-0.08, -0.57], [-0.09, -0.46], [0.08, -0.39], [0.08, -0.29], [-0.11, -0.28]] },
    line([0, -0.64], [0, -0.2]),
  ],
  phone: [
    rect(-0.26, -1, 0.52, 1, C.device, true),
    rect(-0.2, -0.92, 0.4, 0.76, C.screen),
    { kind: 'circle', c: [0, -0.08], r: 0.035, fill: C.paper },
  ],
  document: [
    { kind: 'polygon', points: [[-0.36, -1], [0.16, -1], [0.36, -0.8], [0.36, 0], [-0.36, 0]], fill: C.paper, main: true },
    line([0.16, -1], [0.16, -0.8], [0.36, -0.8]),
    ...[-0.66, -0.5, -0.34, -0.18].map((y) => line([-0.22, y], [0.22, y])),
  ],
  server: [-1, -0.66, -0.32].flatMap((y) => [
    rect(-0.36, y, 0.72, 0.3, C.metal, true),
    line([-0.26, y + 0.15], [0.06, y + 0.15]),
    { kind: 'circle', c: [0.22, y + 0.15], r: 0.035, fill: C.green } as PropShape,
  ]),
  bank: [
    { kind: 'polygon', points: [[-0.5, -0.74], [0, -1], [0.5, -0.74]], fill: C.wall, main: true },
    rect(-0.45, -0.74, 0.9, 0.08, C.wall),
    ...[-0.33, -0.11, 0.11, 0.33].map((x) => rect(x - 0.04, -0.66, 0.08, 0.56, C.paper)),
    rect(-0.5, -0.1, 1, 0.1, C.wall),
  ],
  cloud: [{ kind: 'polygon', points: cloud(), fill: C.paper, main: true }],
  queue: [-0.32, 0, 0.32].flatMap((dx) => within(standing, 0.7, dx)),
  desk: [
    rect(-0.5, -0.5, 1, 0.07, C.wood, true),
    line([-0.42, -0.43], [-0.42, 0]),
    line([0.42, -0.43], [0.42, 0]),
  ],
  computer: [
    rect(-0.45, -1, 0.9, 0.6, C.device, true),
    rect(-0.39, -0.94, 0.78, 0.48, C.screen),
    { kind: 'polygon', points: [[-0.06, -0.4], [0.06, -0.4], [0.1, -0.1], [-0.1, -0.1]], fill: C.device },
    rect(-0.25, -0.1, 0.5, 0.08, C.device),
  ],
  clock: [
    { kind: 'circle', c: [0, -0.48], r: 0.45, fill: C.paper, main: true },
    ...([[0, -0.9, 0, -0.82], [0.42, -0.48, 0.34, -0.48], [0, -0.06, 0, -0.14], [-0.42, -0.48, -0.34, -0.48]] as const)
      .map(([a, b, c, d]) => line([a, b], [c, d])),
    line([0, -0.48], [0, -0.78]),
    line([0, -0.48], [0.2, -0.48]),
  ],
  lock: [
    { kind: 'curve', points: [[-0.22, -0.52], [-0.22, -0.76], [0, -0.96], [0.22, -0.76], [0.22, -0.52]] },
    rect(-0.36, -0.54, 0.72, 0.54, C.bus, true),
    { kind: 'circle', c: [0, -0.32], r: 0.06, fill: C.dark },
    line([0, -0.28], [0, -0.14]),
  ],
  'money-arrow': [
    {
      kind: 'polygon', fill: C.green, main: true,
      points: [[-0.5, -0.4], [0.12, -0.4], [0.12, -0.56], [0.5, -0.3], [0.12, -0.04], [0.12, -0.2], [-0.5, -0.2]],
    },
    { kind: 'circle', c: [-0.2, -0.3], r: 0.16, fill: C.gold },
    line([-0.2, -0.4], [-0.2, -0.2]),
  ],
  // Onda 2 (spec 2026-10-30, chalk-talk)
  tree: [
    rect(-0.07, -0.36, 0.14, 0.36, C.wood),
    { kind: 'circle', c: [0, -0.64], r: 0.3, fill: C.green, main: true },
  ],
  school: [
    rect(-0.45, -0.6, 0.9, 0.6, C.wall, true),
    { kind: 'polygon', points: [[-0.5, -0.6], [0, -0.82], [0.5, -0.6]], fill: C.roof },
    rect(-0.08, -0.28, 0.16, 0.28, C.wood),
    rect(-0.36, -0.48, 0.16, 0.12, C.screen),
    rect(0.2, -0.48, 0.16, 0.12, C.screen),
    line([0, -0.82], [0, -1]),
    { kind: 'polygon', points: [[0, -1], [0.17, -0.95], [0, -0.9]], fill: C.roof },
  ],
  hospital: [
    rect(-0.4, -0.8, 0.8, 0.8, C.paper, true),
    rect(-0.045, -0.7, 0.09, 0.26, '#C8442C'),
    rect(-0.13, -0.615, 0.26, 0.09, '#C8442C'),
    rect(-0.1, -0.24, 0.2, 0.24, C.metal),
  ],
  factory: [
    { kind: 'polygon', points: [[-0.5, 0], [-0.5, -0.5], [-0.25, -0.65], [-0.25, -0.5], [0, -0.65], [0, -0.5], [0.25, -0.65], [0.25, -0.5], [0.5, -0.5], [0.5, 0]], fill: C.wall, main: true },
    rect(0.3, -0.95, 0.12, 0.3, C.dark),
    rect(-0.38, -0.32, 0.16, 0.12, C.screen),
    rect(-0.08, -0.32, 0.16, 0.12, C.screen),
    rect(0.22, -0.32, 0.16, 0.12, C.screen),
  ],
  truck: [
    rect(-0.5, -0.62, 0.62, 0.46, C.metal, true),
    { kind: 'polygon', points: [[0.12, -0.16], [0.12, -0.5], [0.34, -0.5], [0.48, -0.32], [0.48, -0.16]], fill: C.bus },
    { kind: 'polygon', points: [[0.18, -0.46], [0.32, -0.46], [0.42, -0.33], [0.18, -0.33]], fill: C.screen },
    { kind: 'circle', c: [-0.3, -0.1], r: 0.1, fill: C.dark },
    { kind: 'circle', c: [0.3, -0.1], r: 0.1, fill: C.dark },
  ],
  cart: [
    line([-0.48, -0.78], [-0.4, -0.62]),
    { kind: 'polygon', points: [[-0.4, -0.62], [0.42, -0.62], [0.32, -0.26], [-0.3, -0.26]], fill: C.metal, main: true },
    line([-0.3, -0.26], [-0.3, -0.14], [0.32, -0.14]),
    { kind: 'circle', c: [-0.22, -0.07], r: 0.06, fill: C.dark },
    { kind: 'circle', c: [0.24, -0.07], r: 0.06, fill: C.dark },
  ],
  safe: [
    rect(-0.4, -0.82, 0.8, 0.82, C.device, true),
    rect(-0.3, -0.72, 0.6, 0.62, C.metal),
    { kind: 'circle', c: [0, -0.41], r: 0.13, fill: C.paper },
    line([0, -0.41], [0.08, -0.47]),
  ],
  bulb: [
    { kind: 'circle', c: [0, -0.62], r: 0.3, fill: C.gold, main: true },
    rect(-0.13, -0.33, 0.26, 0.2, C.metal),
    { kind: 'curve', points: [[-0.09, -0.52], [0, -0.66], [0.09, -0.52]] },
    line([-0.08, -0.08], [0.08, -0.08]),
  ],
  gear: [
    { kind: 'polygon', points: [[0.42, -0.5], [0.296, -0.378], [0.297, -0.203], [0.122, -0.204], [0.0, -0.08], [-0.122, -0.204], [-0.297, -0.203], [-0.296, -0.378], [-0.42, -0.5], [-0.296, -0.622], [-0.297, -0.797], [-0.122, -0.796], [-0.0, -0.92], [0.122, -0.796], [0.297, -0.797], [0.296, -0.622]], fill: C.metal, main: true },
    { kind: 'circle', c: [0, -0.5], r: 0.12, fill: C.paper },
  ],
  database: [
    { kind: 'polygon', points: [[-0.35, -0.8], [0.35, -0.8], [0.35, -0.16], [-0.35, -0.16]], fill: C.screen, main: true },
    { kind: 'polygon', points: [[0.35, -0.8], [0.303, -0.755], [0.175, -0.722], [0.0, -0.71], [-0.175, -0.722], [-0.303, -0.755], [-0.35, -0.8], [-0.303, -0.845], [-0.175, -0.878], [-0.0, -0.89], [0.175, -0.878], [0.303, -0.845]], fill: C.metal },
    { kind: 'curve', points: [[-0.35, -0.16], [0, -0.06], [0.35, -0.16]] },
    { kind: 'curve', points: [[-0.35, -0.58], [0, -0.48], [0.35, -0.58]] },
    { kind: 'curve', points: [[-0.35, -0.37], [0, -0.27], [0.35, -0.37]] },
  ],
  robot: [
    line([0, -0.95], [0, -1]),
    rect(-0.22, -0.95, 0.44, 0.3, C.metal),
    { kind: 'circle', c: [-0.09, -0.81], r: 0.045, fill: C.screen },
    { kind: 'circle', c: [0.09, -0.81], r: 0.045, fill: C.screen },
    rect(-0.28, -0.62, 0.56, 0.42, C.metal, true),
    line([-0.28, -0.55], [-0.42, -0.35]),
    line([0.28, -0.55], [0.42, -0.35]),
    rect(-0.2, -0.2, 0.12, 0.2, C.device),
    rect(0.08, -0.2, 0.12, 0.2, C.device),
  ],
  // Onda B (spec 2026-11-01, chalk-talk): logistics
  ship: [
    { kind: 'polygon', points: [[-0.48, -0.3], [0.48, -0.3], [0.36, -0.04], [-0.4, -0.04]], fill: C.car, main: true },
    rect(-0.42, -0.62, 0.14, 0.32, C.wall),
    rect(-0.24, -0.5, 0.2, 0.2, C.roof),
    rect(-0.02, -0.5, 0.2, 0.2, C.bus),
    rect(0.2, -0.5, 0.2, 0.2, C.green),
    { kind: 'curve', points: [[-0.5, 0], [-0.3, -0.04], [-0.1, 0], [0.1, -0.04], [0.3, 0], [0.5, -0.04]] },
  ],
  container: [
    rect(-0.46, -0.52, 0.92, 0.52, C.roof, true),
    ...[-0.3, -0.15, 0, 0.15, 0.3].map((x) => line([x, -0.48], [x, -0.04])),
  ],
  warehouse: [
    { kind: 'polygon', points: [[-0.46, 0], [0.46, 0], [0.46, -0.55], [0, -0.82], [-0.46, -0.55]], fill: C.wall, main: true },
    rect(-0.2, -0.38, 0.4, 0.38, C.metal),
    line([-0.2, -0.26], [0.2, -0.26]),
    line([-0.2, -0.13], [0.2, -0.13]),
  ],
  box: [
    rect(-0.36, -0.5, 0.52, 0.5, C.wood, true),
    { kind: 'polygon', points: [[-0.36, -0.5], [0.16, -0.5], [0.36, -0.64], [-0.16, -0.64]], fill: C.wood },
    { kind: 'polygon', points: [[0.16, 0], [0.36, -0.14], [0.36, -0.64], [0.16, -0.5]], fill: C.wood },
    line([-0.1, -0.5], [0.1, -0.64]),
  ],
  pallet: [
    rect(-0.46, -0.12, 0.92, 0.06, C.wood),
    ...[-0.42, -0.05, 0.32].map((x) => rect(x, -0.06, 0.1, 0.06, C.wood)),
    rect(-0.42, -0.5, 0.4, 0.38, C.wood, true),
    rect(0.02, -0.5, 0.4, 0.38, C.wood),
    rect(-0.2, -0.82, 0.4, 0.32, C.wood),
  ],
  shop: [
    rect(-0.42, -0.6, 0.84, 0.6, C.wall, true),
    { kind: 'polygon', points: [[-0.48, -0.6], [0.48, -0.6], [0.42, -0.78], [-0.42, -0.78]], fill: C.roof },
    rect(-0.34, -0.48, 0.34, 0.26, C.screen),
    rect(0.08, -0.42, 0.24, 0.42, C.wood),
  ],
  shelf: [
    rect(-0.4, -0.92, 0.8, 0.92, C.paper, true),
    line([-0.4, -0.62], [0.4, -0.62]),
    line([-0.4, -0.32], [0.4, -0.32]),
    rect(-0.32, -0.8, 0.16, 0.18, C.roof),
    rect(-0.1, -0.78, 0.14, 0.16, C.bus),
    rect(0.1, -0.5, 0.22, 0.18, C.green),
    rect(-0.3, -0.2, 0.24, 0.2, C.wood),
  ],
  field: [
    line([-0.48, 0], [0.48, 0]),
    ...[-0.3, 0, 0.3].flatMap((x): PropShape[] => [
      { kind: 'curve', points: [[x, 0], [x - 0.02, -0.25], [x, -0.5]] },
      { kind: 'circle', c: [x - 0.08, -0.32], r: 0.07, fill: C.green, main: true },
      { kind: 'circle', c: [x + 0.08, -0.42], r: 0.07, fill: C.green, main: true },
      { kind: 'circle', c: [x, -0.52], r: 0.06, fill: C.roof },
    ]),
  ],
  cup: [
    { kind: 'polygon', points: [[-0.26, -0.52], [0.26, -0.52], [0.2, -0.1], [-0.2, -0.1]], fill: C.paper, main: true },
    { kind: 'curve', points: [[0.24, -0.44], [0.4, -0.38], [0.22, -0.2]] },
    { kind: 'polygon', points: [[-0.46, -0.1], [0.46, -0.1], [0.36, 0], [-0.36, 0]], fill: C.paper },
    { kind: 'curve', points: [[-0.08, -0.62], [-0.02, -0.72], [-0.08, -0.84]] },
    { kind: 'curve', points: [[0.08, -0.62], [0.14, -0.72], [0.08, -0.84]] },
  ],
  // cloud
  function: [
    rect(-0.38, -0.72, 0.76, 0.62, C.screen, true),
    line([-0.14, -0.62], [0, -0.62], [0.14, -0.2]),
    line([0.02, -0.42], [-0.14, -0.2]),
  ],
  'api-gateway': [
    rect(-0.12, -0.8, 0.24, 0.8, C.metal, true),
    line([-0.48, -0.55], [-0.16, -0.55]),
    line([-0.24, -0.62], [-0.16, -0.55], [-0.24, -0.48]),
    line([0.16, -0.3], [0.48, -0.3]),
    line([0.4, -0.37], [0.48, -0.3], [0.4, -0.23]),
  ],
  cache: [
    rect(-0.34, -0.66, 0.68, 0.66, C.metal, true),
    { kind: 'polygon', points: [[0.04, -0.58], [-0.12, -0.3], [0, -0.3], [-0.06, -0.08], [0.14, -0.38], [0.02, -0.38]], fill: C.gold },
  ],
  // a cluster: three machines inside a rounded outline (a generic drawing, not any product's logo)
  cluster: [
    { kind: 'curve', points: [[-0.4, -0.8], [0, -0.86], [0.4, -0.8], [0.48, -0.45], [0.4, -0.1], [0, -0.04], [-0.4, -0.1], [-0.48, -0.45], [-0.4, -0.8]] },
    rect(-0.3, -0.7, 0.24, 0.2, C.screen, true),
    rect(0.06, -0.7, 0.24, 0.2, C.screen, true),
    rect(-0.12, -0.38, 0.24, 0.2, C.screen, true),
  ],
  // school: the chalk on the board is light, so it is drawn as thin light strips
  board: [
    rect(-0.48, -0.9, 0.96, 0.6, C.board, true),
    rect(-0.34, -0.76, 0.42, 0.03, C.chalk),
    rect(-0.34, -0.62, 0.58, 0.03, C.chalk),
    rect(-0.34, -0.48, 0.3, 0.03, C.chalk),
    line([-0.3, -0.3], [-0.36, 0]),
    line([0.3, -0.3], [0.36, 0]),
  ],
  book: [
    { kind: 'polygon', points: [[0, -0.62], [-0.46, -0.7], [-0.46, -0.1], [0, -0.04]], fill: C.paper, main: true },
    { kind: 'polygon', points: [[0, -0.62], [0.46, -0.7], [0.46, -0.1], [0, -0.04]], fill: C.paper, main: true },
    line([-0.36, -0.52], [-0.1, -0.48]),
    line([-0.36, -0.38], [-0.1, -0.34]),
    line([0.1, -0.48], [0.36, -0.52]),
    line([0.1, -0.34], [0.36, -0.38]),
  ],
  pencil: [
    { kind: 'polygon', points: [[-0.38, -0.12], [0.22, -0.72], [0.34, -0.6], [-0.26, 0]], fill: C.bus, main: true },
    { kind: 'polygon', points: [[0.22, -0.72], [0.34, -0.6], [0.44, -0.86]], fill: C.wood },
    { kind: 'polygon', points: [[-0.38, -0.12], [-0.26, 0], [-0.46, -0.02]], fill: C.roof },
  ],
}

// ---------- Onda 2: the face of a person, and what it shows ----------

export const MOODS = ['happy', 'sad', 'surprised', 'worried', 'idea'] as const
export type Mood = (typeof MOODS)[number]

// Where the head is in the props that have one: centre x, y and radius in the unit box.
const HEADS: Partial<Record<PropName, [number, number, number]>> = {
  person: [0, -0.87, 0.11],
  'person-pointing': [0, -0.87, 0.11],
  'person-sitting': [-0.08, -0.9, 0.1],
}

/** True when the prop has a face that can show a mood. */
export const hasFace = (name: unknown) => {
  const key = propKey(name)
  return !!key && key in HEADS
}

/** The eyes and mouth of a mood on the prop's head; `idea` adds a lit bulb above it. */
export function moodShapes(name: string, mood: Mood): PropShape[] {
  const key = propKey(name)
  const head = key && HEADS[key]
  if (!head) return []
  const [hx, hy, r] = head
  const k = r / 0.11
  const p = (dx: number, dy: number): XY => [hx + dx * k, hy + dy * k]
  const eyes: PropShape[] = [{ kind: 'circle', c: p(-0.04, -0.015), r: 0.012 * k, fill: C.dark }, { kind: 'circle', c: p(0.04, -0.015), r: 0.012 * k, fill: C.dark }]
  const smile: PropShape = { kind: 'curve', points: [p(-0.05, 0.03), p(0, 0.06), p(0.05, 0.03)] }
  switch (mood) {
    case 'happy': return [...eyes, smile]
    case 'sad': return [...eyes, { kind: 'curve', points: [p(-0.05, 0.065), p(0, 0.035), p(0.05, 0.065)] }]
    case 'surprised': return [...eyes, { kind: 'circle', c: p(0, 0.05), r: 0.022 * k }]
    case 'worried': return [...eyes, { kind: 'polyline', points: [p(-0.05, 0.055), p(-0.017, 0.04), p(0.017, 0.065), p(0.05, 0.05)] }]
    case 'idea': return [
      ...eyes, smile,
      { kind: 'circle', c: p(0, -0.26), r: 0.07 * k, fill: C.gold },
      { kind: 'polygon', points: [p(-0.03, -0.19), p(0.03, -0.19), p(0.03, -0.16), p(-0.03, -0.16)], fill: C.metal },
      { kind: 'polyline', points: [p(-0.11, -0.3), p(-0.15, -0.33)] },
      { kind: 'polyline', points: [p(0.11, -0.3), p(0.15, -0.33)] },
      { kind: 'polyline', points: [p(0, -0.36), p(0, -0.41)] },
    ]
  }
}

/** A prop's shapes on the paper: `at` is its bottom centre, `size` its box in pixels, `flip` mirrors it; a `mood`
 * draws a face on a person (onda 2). Onda B: `defs` are the recipe's own figures (`define`), found by their name. */
export function placeProp(name: string, at: [number, number], size = DEFAULT_PROP_SIZE, flip = false, mood?: Mood, defs?: Record<string, PropShape[]>): PropShape[] {
  const [x0, y0] = at
  const to = ([x, y]: XY): XY => [x0 + (flip ? -x : x) * size, y0 + y * size]
  const own = defs && Object.hasOwn(defs, name) ? defs[name] : undefined
  const key = propKey(name)
  if (!own && !key) throw new Error(`Unknown prop "${name}".`)
  const shapes = own ?? [...PROPS[key!], ...(mood ? moodShapes(key!, mood).map((m) => ({ ...m, fine: true })) : [])]
  return shapes.map((s) => (s.kind === 'circle' ? { ...s, c: to(s.c), r: s.r * size } : { ...s, points: s.points.map(to) }))
}
