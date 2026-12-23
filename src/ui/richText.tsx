// A rich-text renderer for AI-authored lesson prose: Markdown (headings, bold,
// italic, bullet and numbered lists, paragraphs) plus LaTeX math. Math is rendered
// server-style to SVG by MathJax's liteAdaptor (no DOM, no WebView), and the
// inner <svg> is drawn by react-native-svg's SvgXml - so the exact same output
// works on web (react-native-web) and native Android.
//
// Two things this file learned the hard way, both covered by
// richTextParse.check.ts and a real-TeX conversion check:
//   1. Models emit BOTH $...$ and MathJax-style \(...\)/\[...\] delimiters, so the
//      parser accepts all four spellings (see richTextParse.ts).
//   2. Listing 'ams' in the TeX packages array is not enough on its own: each
//      package's configuration module must be imported so it registers itself,
//      or \begin{pmatrix} silently renders as an error box.
//
// Deliberately a SMALL static renderer rather than a full CommonMark engine.

import { useMemo } from 'react';
import { View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { color, sp, weight } from './tokens';
import { Txt } from './components';
import { parseBlocks, texToLabel, type Inline } from './richTextParse';
import { texToImage } from './richTextMath';

function MathSvg({ tex, display }: { tex: string; display: boolean }) {
  const img = useMemo(() => texToImage(tex, display, 15, color.ink), [tex, display]);
  if (!img) {
    // Last-resort: show the source so a broken formula is readable, never blank.
    return (
      <Txt variant="body" c={color.ink}>
        {tex}
      </Txt>
    );
  }
  return (
    // Sized by its box, not fixed pixels: maxWidth shrinks a wide equation to
    // whatever card it sits in, and aspectRatio keeps it in proportion.
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={texToLabel(tex)}
      style={[
        { width: img.width, maxWidth: '100%', aspectRatio: img.width / img.height },
        display ? { alignSelf: 'center', marginVertical: sp.sm } : null,
      ]}
    >
      <SvgXml xml={img.svg} width="100%" height="100%" />
    </View>
  );
}

function InlineRun({ run }: { run: Inline }) {
  if (run.kind === 'math') return <MathSvg tex={run.value} display={false} />;
  if (run.kind === 'bold') {
    return (
      <Txt variant="body" w={weight.bold} c={color.ink}>
        {run.value}
      </Txt>
    );
  }
  return (
    <Txt
      variant="body"
      c={color.inkSecondary}
      style={run.kind === 'italic' ? { fontStyle: 'italic' } : undefined}
    >
      {run.value}
    </Txt>
  );
}

// Without math, every run nests in ONE <Txt> so bold and italic wrap inside the
// sentence. With math that is impossible (React Native cannot wrap text around a
// non-text child), so the runs are split into words and laid out in a wrap row.
function Runs({ runs }: { runs: Inline[] }) {
  if (!runs.some((r) => r.kind === 'math')) {
    return (
      <Txt variant="body" c={color.inkSecondary}>
        {runs.map((run, k) => (
          <InlineRun key={k} run={run} />
        ))}
      </Txt>
    );
  }
  const words = runs.flatMap((r): Inline[] =>
    r.kind === 'math'
      ? [r]
      : // Keep the separators so spacing between words survives.
        r.value
          .split(/(\s+)/)
          .filter(Boolean)
          .map((value) => ({ kind: r.kind, value })),
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      {words.map((run, k) => (
        <InlineRun key={k} run={run} />
      ))}
    </View>
  );
}

/** Render one Markdown + LaTeX source string as rich text. */
export function RichText(props: { children: string; style?: ViewStyle }) {
  const { children: src, style } = props;
  const blocks = useMemo(() => parseBlocks(src ?? ''), [src]);

  return (
    <View style={[{ gap: sp.md }, style]}>
      {blocks.map((b, i) => {
        if (b.kind === 'math') return <MathSvg key={i} tex={b.tex} display />;

        if (b.kind === 'heading') {
          return (
            <Txt key={i} variant="h3" style={{ marginTop: sp.xs }}>
              {b.text}
            </Txt>
          );
        }

        if (b.kind === 'list') {
          return (
            <View key={i} style={{ gap: sp.xs }}>
              {b.items.map((runs, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: sp.sm }}>
                  <Txt variant="body" c={color.inkMuted}>
                    {b.markers[j]}
                  </Txt>
                  <View style={{ flex: 1 }}>
                    <Runs runs={runs} />
                  </View>
                </View>
              ))}
            </View>
          );
        }

        return <Runs key={i} runs={b.runs} />;
      })}
    </View>
  );
}
