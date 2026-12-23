// Runnable check for the brand motif's geometry. No framework. `pnpm check:molecule`.

import { classMolecule, COVER, lessonCover } from './molecule';

let passed = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  passed += 1;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
ok(same(lessonCover('lesson-1'), lessonCover('lesson-1')), 'a lesson keeps its cover');

const seeds = Array.from({ length: 40 }, (_, i) => `lesson-${i}`);
const looks = new Set(seeds.map((s) => lessonCover(s).bg + lessonCover(s).lines.length));
ok(looks.size >= 8, `similar ids still get varied covers (got ${looks.size})`);
for (const s of seeds) {
  const c = lessonCover(s);
  const inside = [...(c.bigDots + c.smallDots).matchAll(/M(-?[\d.]+) (-?[\d.]+)a([\d.]+)/g)].every(
    ([, left, y, r]) =>
      Number(left) >= 0 &&
      Number(left) + 2 * Number(r) <= COVER.width &&
      Number(y) - Number(r) >= 0 &&
      Number(y) + Number(r) <= COVER.height,
  );
  ok(inside, `no dot of ${s} is cut off`);
}

for (const [total, flagged] of [
  [25, 8],
  [1, 1],
  [1, 0],
  [40, 40],
  [7, 3],
  [0, 0],
]) {
  const m = classMolecule(total, flagged);
  ok(m.marked.length === flagged, `${flagged} of ${total} are marked`);
  ok(m.plain.length + m.marked.length === total, `one dot per student for ${total}`);
  ok(
    [...m.plain, ...m.marked].every((d) => d.x + d.r <= m.width && d.y + d.r <= m.height),
    `a class of ${total} fits its frame`,
  );
  ok(m.width >= classMolecule(25, 0).width, `the dots of ${total} are never oversized`);
}
console.log(`All ${passed} molecule assertions passed.`);
