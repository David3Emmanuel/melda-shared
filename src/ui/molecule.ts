// The brand motif as pure geometry: dots joined by lines. A lesson's cover is
// picked from its id, so it is the same on every device with nothing to store
// or download. Kept free of react-native so the check can run in Node.

import { color } from './tokens';

export interface Dot {
  x: number;
  y: number;
  r: number;
}

export const COVER = { width: 168, height: 104 } as const;

type Shape = { dots: [x: number, y: number, r: number][]; bonds: [a: number, b: number][] };

const SHAPES: Shape[] = [
  {
    dots: [
      [84, 52, 19],
      [36, 26, 11],
      [134, 24, 13],
      [40, 82, 13],
      [136, 80, 10],
    ],
    bonds: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ],
  },
  {
    dots: [
      [52, 24, 12],
      [88, 24, 9],
      [106, 53, 14],
      [88, 80, 9],
      [52, 80, 12],
      [34, 53, 9],
      [146, 53, 11],
    ],
    bonds: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [2, 6],
    ],
  },
  {
    dots: [
      [58, 54, 20],
      [114, 54, 20],
      [24, 22, 9],
      [24, 82, 11],
      [146, 24, 11],
      [146, 84, 9],
    ],
    bonds: [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 4],
      [1, 5],
    ],
  },
  {
    dots: [
      [84, 64, 18],
      [84, 20, 11],
      [40, 82, 12],
      [128, 82, 12],
      [140, 40, 8],
      [26, 46, 8],
    ],
    bonds: [
      [0, 1],
      [0, 2],
      [0, 3],
      [3, 4],
      [2, 5],
    ],
  },
];

const LOOKS = [
  { bg: color.accent, line: '#6F8BFF', big: color.inkInverse, small: color.sky },
  { bg: color.skySoft, line: '#8FD6FA', big: color.accent, small: color.violet },
  { bg: color.violetSoft, line: '#B9A3FF', big: color.violet, small: color.accent },
  { bg: color.violet, line: '#A78BFA', big: color.inkInverse, small: '#7FDBFF' },
] as const;

const hash = (seed: string): number => {
  let h = 7;
  for (const ch of seed) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  // Final mix, so ids that differ only in their last character still spread out.
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
};

/** SVG path for a set of circles, so a whole molecule is two or three nodes. */
export const dotsPath = (dots: Dot[]): string =>
  dots
    .map(({ x, y, r }) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`)
    .join('');

export const linesPath = (dots: Dot[], bonds: readonly (readonly [number, number])[]): string =>
  bonds.map(([a, b]) => `M${dots[a].x} ${dots[a].y}L${dots[b].x} ${dots[b].y}`).join('');

export function lessonCover(seed: string) {
  const h = hash(seed);
  const shape = SHAPES[h % SHAPES.length];
  const look = LOOKS[(h >>> 4) % LOOKS.length];
  const dots = shape.dots.map(([x, y, r], i) => ({
    x: x + ((h >>> (i + 6)) % 7) - 3,
    y: y + ((h >>> (i + 9)) % 7) - 3,
    r,
  }));
  return {
    ...look,
    lines: linesPath(dots, shape.bonds),
    bigDots: dotsPath(dots.filter((d) => d.r > 12)),
    smallDots: dotsPath(dots.filter((d) => d.r <= 12)),
  };
}

/**
 * A class as one connected molecule: a dot per student, `flagged` of them
 * marked. Which dots are marked is only an even spread, never an identity.
 */
export function classMolecule(total: number, flagged: number) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(total * 1.6)));
  const rows = Math.max(1, Math.ceil(total / cols));
  const step = 40;
  const dots = Array.from({ length: total }, (_, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    return { x: 26 + c * step + (r % 2) * 12, y: 20 + r * step + (c % 2) * 8, r: 7 };
  });
  const bonds: [number, number][] = [];
  dots.forEach((_, i) => {
    if (i % cols < cols - 1 && i + 1 < total) bonds.push([i, i + 1]);
    if (i + cols < total && i % 3 !== 1) bonds.push([i, i + cols]);
  });
  const marked = new Set(
    Array.from({ length: Math.min(flagged, total) }, (_, i) =>
      Math.floor(((i + 0.5) * total) / Math.min(flagged, total)),
    ),
  );
  return {
    // Never narrower than a class of 25, or one or two dots would scale up to fill it.
    width: Math.max(304, 26 * 2 + (cols - 1) * step + 12),
    height: 20 * 2 + (rows - 1) * step + 8,
    lines: linesPath(dots, bonds),
    plain: dots.filter((_, i) => !marked.has(i)),
    marked: dots.filter((_, i) => marked.has(i)).map((d) => ({ ...d, r: 10 })),
  };
}
