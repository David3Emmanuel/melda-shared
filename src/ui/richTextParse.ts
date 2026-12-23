// Pure Markdown + LaTeX parsing for RichText. Kept free of react/native imports
// so it can be unit-checked in Node (richTextParse.check.ts) without a renderer -
// delimiter handling is exactly where the first cut broke, so it is the part that
// must be provable rather than eyeballed.
//
// Accepted math delimiters, all four spellings:
//   inline:  $...$      and  \(...\)
//   display: $$...$$    and  \[...\]
// Models emit the MathJax-style \(...\)/\[...\] as readily as $...$, so the
// parser accepts both rather than betting on one convention.

export type Inline =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'italic'; value: string }
  | { kind: 'math'; value: string; display: boolean };

export type Block =
  | { kind: 'math'; tex: string; display: true }
  | { kind: 'heading'; text: string }
  // One marker per item: a bullet, or the author's own number ("1.").
  | { kind: 'list'; items: Inline[][]; markers: string[] }
  | { kind: 'paragraph'; runs: Inline[] };

// Inline math: $...$ or \(...\); bold: **...**; italic: *...*. Bold is tried
// before italic because both start with an asterisk, and italic must hug its text
// and sit at a word edge so "2 * 3 * 4" and "2*3*4" stay literal.
const INLINE_RE =
  /\$([^$\n]+)\$|\\\(([\s\S]+?)\\\)|\*\*([^*\n]+)\*\*|(?<![\w*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\w*])/g;

/** Split one line of text into text / bold / inline-math runs. */
export function tokenizeInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  INLINE_RE.lastIndex = 0;
  while ((m = INLINE_RE.exec(line))) {
    if (m.index > last) out.push({ kind: 'text', value: line.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'math', value: m[1], display: false });
    else if (m[2] !== undefined) out.push({ kind: 'math', value: m[2], display: false });
    else if (m[3] !== undefined) out.push({ kind: 'bold', value: m[3] });
    else out.push({ kind: 'italic', value: m[4] });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ kind: 'text', value: line.slice(last) });
  return out;
}

// Display math may appear anywhere in the source (its own paragraph, or nested in
// a run of single-spaced lines), so split the source on it first, then classify
// the text between the displays. $$...$$ and \[...\] are both accepted.
const DISPLAY_SPLIT_RE = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g;

/** Split a Markdown+LaTeX source string into renderable blocks. */
export function parseBlocks(src: string): Block[] {
  const out: Block[] = [];

  // Line by line, so "Steps:\n1. First\n2. Second" is a paragraph and then a list
  // even though no blank line separates them.
  const emitText = (text: string): void => {
    for (const raw of text.split(/\n\s*\n/)) {
      let prose: string[] = [];
      let list: { items: string[]; markers: string[] } | null = null;
      const flushProse = () => {
        const p = prose.join('\n').trim();
        if (p) out.push({ kind: 'paragraph', runs: tokenizeInline(p) });
        prose = [];
      };
      const flushList = () => {
        if (list) {
          out.push({ kind: 'list', items: list.items.map(tokenizeInline), markers: list.markers });
        }
        list = null;
      };

      for (const line of raw.split('\n')) {
        const heading = line.match(/^\s*#{1,6}\s+(.+)$/);
        const item = line.match(/^\s*([-*+]|\d{1,3}[.)])\s+(.+)$/);
        if (heading) {
          flushProse();
          flushList();
          out.push({ kind: 'heading', text: heading[1].trim() });
        } else if (item) {
          flushProse();
          list ??= { items: [], markers: [] };
          list.items.push(item[2]);
          list.markers.push(/\d/.test(item[1]) ? item[1] : '\u2022');
        } else if (list && /^\s+\S/.test(line)) {
          // An indented line continues the item above it.
          list.items[list.items.length - 1] += ` ${line.trim()}`;
        } else {
          flushList();
          prose.push(line);
        }
      }
      flushProse();
      flushList();
    }
  };

  DISPLAY_SPLIT_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = DISPLAY_SPLIT_RE.exec(src))) {
    emitText(src.slice(last, m.index));
    const tex = (m[1] ?? m[2] ?? '').trim();
    if (tex) out.push({ kind: 'math', tex, display: true });
    last = m.index + m[0].length;
  }
  emitText(src.slice(last));

  return out;
}

const TEX_WORDS: Record<string, string> = {
  times: 'times',
  cdot: 'times',
  div: 'divided by',
  pm: 'plus or minus',
  le: 'is at most',
  leq: 'is at most',
  ge: 'is at least',
  geq: 'is at least',
  ne: 'is not equal to',
  neq: 'is not equal to',
  approx: 'is about',
  to: 'gives',
  rightarrow: 'gives',
  sqrt: 'square root of',
};

/**
 * A spoken label for a formula, so a screen reader hears "N = n times N sub A"
 * instead of nothing. Covers school-level notation; anything it does not know is
 * read as its command name. The upgrade path is MathJax's speech-rule-engine.
 */
export function texToLabel(tex: string): string {
  return tex
    .replace(/\\(?:mathrm|text|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, ' $1 ')
    .replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 over $2 ')
    .replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, ' ')
    .replace(/\\\\/g, ', ')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\(?:left|right)(?![a-zA-Z])/g, '')
    .replace(/\\([a-zA-Z]+)/g, (_, cmd: string) => ` ${TEX_WORDS[cmd] ?? cmd} `)
    .replace(/\^/g, ' to the power ')
    .replace(/_/g, ' sub ')
    .replace(/-(?=\s*\d)/g, ' minus ')
    .replace(/[{}\\&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
