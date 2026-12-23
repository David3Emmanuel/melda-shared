// The whole UI kit in one file: text, layout, buttons, badges, stat tiles and
// the bar mark. Kept together because each piece is small and they are always
// imported as a set. Screens should not need raw <View>/<Text> styling beyond
// these.
//
// This and ./tokens are the shared design system, imported by both apps via the
// `melda-shared/ui/components` and `melda-shared/ui/tokens` subpaths. They ship
// as SOURCE, not compiled into dist: this file pulls in react-native,
// react-native-svg and ./icons (which only the apps have), so src/ui is excluded
// from the pure `tsc` build and the backend, which imports only the bare
// `melda-shared` root, never loads it. Each app's Metro bundler transpiles this
// .tsx the same way it does the app's own screens, so no build step is needed here.

import { Children, type ReactNode, useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, SvgXml } from 'react-native-svg';
import {
  color,
  font,
  headingCovers,
  headingFamily,
  radius,
  sp,
  type Tone,
  toneStyle,
  weight,
} from './tokens';
import { EMPTY_STATE_XML, ICON_XML, type EmptyStateArt, type IconName } from './icons';
import { HeroMolecule, useEntrance } from './art';
import { WORDMARK_XML } from './brand';
import { dotsPath, linesPath } from './molecule';

// The illustrated and animated brand pieces live in ./art.
export { ClassMolecule, HeroMolecule, LessonCover, ScoreRing } from './art';

// Rich text (Markdown + LaTeX math -> SVG) lives in its own file so the heavy
// MathJax import only loads where a screen actually renders RichText; re-exported
// here so both apps pull the whole kit from one import.
export { RichText } from './richText';

// react-native-web adds `hovered`/`focused` to the Pressable state at runtime,
// but React Native's own type only declares `pressed`. Widen it here so screens
// can read all three type-safely (they stay undefined on native).
export type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

// --- icons -------------------------------------------------------------------
// Screens name icons by role, not glyph; the per-glyph SVG set lives in ./icons
// and renders through react-native-svg (no icon font, so web first paint never
// flashes blank glyphs). `#1439FF` in each asset is the swappable brand accent
// the Icon component rewrites to the requested colour at render time.
export type { IconName, EmptyStateArt };

export function Icon(props: { name: IconName; size?: number; color?: string }) {
  const { name, size = 18, color: c = color.ink } = props;
  const xml = ICON_XML[name].replace(/#1439FF/g, c);
  return <SvgXml xml={xml} width={size} height={size} />;
}

// --- wordmark ----------------------------------------------------------------
// The logo lockup (open-book mark + 'MELDA' lettering) at equal element heights,
// as a vector cropped to its bounds so it scales tight. Aspect ~5.95:1.
export function Wordmark(props: { width?: number; color?: string }) {
  const { width = 200, color: c = color.accent } = props;
  return (
    <SvgXml
      xml={WORDMARK_XML.replace(/#1439FF/g, c)}
      width={width}
      height={Math.round(width / 5.95)}
    />
  );
}

// --- text --------------------------------------------------------------------
type TxtVariant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'tiny';

const VARIANT: Record<TxtVariant, TextStyle> = {
  display: { fontFamily: headingFamily, fontSize: font.display, lineHeight: font.display * 1.1 },
  h1: { fontFamily: headingFamily, fontSize: font.h1, lineHeight: font.h1 * 1.2 },
  h2: { fontFamily: headingFamily, fontSize: font.h2, lineHeight: font.h2 * 1.25 },
  h3: { fontSize: font.h3, lineHeight: font.h3 * 1.3, fontWeight: weight.semibold },
  body: { fontSize: font.body, lineHeight: font.body * 1.45 },
  small: { fontSize: font.small, lineHeight: font.small * 1.4 },
  tiny: { fontSize: font.tiny, lineHeight: font.tiny * 1.35 },
};

export function Txt(props: {
  children: ReactNode;
  variant?: TxtVariant;
  c?: string;
  w?: TextStyle['fontWeight'];
  center?: boolean;
  style?: TextStyle;
  numberOfLines?: number;
  /** Element id (id= on web) so an aria-labelledby can point at this text. */
  nativeID?: string;
}) {
  const {
    children,
    variant = 'body',
    c = color.ink,
    w,
    center,
    style,
    numberOfLines,
    nativeID,
  } = props;
  const uncovered =
    VARIANT[variant].fontFamily !== undefined &&
    !Children.toArray(children).every((t) => typeof t === 'object' || headingCovers(String(t)));
  return (
    <Text
      nativeID={nativeID}
      numberOfLines={numberOfLines}
      style={[
        VARIANT[variant],
        { color: c },
        uncovered ? { fontFamily: 'System', fontWeight: weight.bold } : null,
        w ? { fontWeight: w } : null,
        center ? { textAlign: 'center' } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

// --- layout ------------------------------------------------------------------
export function Screen(props: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  scroll?: boolean;
  right?: ReactNode;
  maxWidth?: number;
  onRefresh?: () => Promise<unknown> | void;
  /** A full-width accent panel above the content, usually a <Hero>. */
  hero?: ReactNode;
}) {
  const {
    children,
    title,
    subtitle,
    scroll = true,
    right,
    maxWidth = 760,
    onRefresh,
    hero,
  } = props;
  const [refreshing, setRefreshing] = useState(false);
  // Pull-to-refresh: run the screen's reload (useApi's, which resolves when the
  // fetch lands) and hold the spinner until it does. On web the pull gesture is
  // inert, so this is a native affordance; nothing renders when onRefresh is unset.
  const handleRefresh = useCallback(async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);
  const header =
    title != null ? (
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Txt variant="h1">{title}</Txt>
          {subtitle ? (
            <Txt variant="small" c={color.inkMuted} style={{ marginTop: 2 }}>
              {subtitle}
            </Txt>
          ) : null}
        </View>
        {right}
      </View>
    ) : null;

  // One centred column capped at maxWidth, so on the teacher's tablet/desktop the
  // content stops stretching edge-to-edge into an unreadable ribbon. On phones the
  // viewport is narrower than the cap, so width:100% wins and nothing changes.
  const body = (
    <View style={[styles.content, { maxWidth }, scroll ? null : { flex: 1 }]}>
      {header}
      {children}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, hero ? { backgroundColor: color.accent } : null]}
      edges={['top', 'left', 'right']}
    >
      {scroll ? (
        <ScrollView
          style={hero ? { backgroundColor: color.appBg } : undefined}
          contentContainerStyle={hero ? undefined : styles.scrollOuter}
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={color.accent}
                colors={[color.accent]}
              />
            ) : undefined
          }
        >
          {hero}
          {hero ? <View style={[styles.scrollOuter, styles.overHero]}>{body}</View> : body}
        </ScrollView>
      ) : (
        <View style={[styles.scrollOuter, { flex: 1 }]}>{body}</View>
      )}
    </SafeAreaView>
  );
}

/**
 * The accent panel at the top of a landing screen. Leaves room at its foot for the
 * first card to overlap it (see styles.overHero).
 */
export function Hero(props: {
  children: ReactNode;
  maxWidth?: number;
  /** Moves the molecule down, clear of a button in the top right corner. */
  artTop?: number;
}) {
  return (
    <View style={styles.hero}>
      <View style={{ width: '100%', maxWidth: props.maxWidth ?? 760 }}>
        <HeroMolecule
          style={{ position: 'absolute', right: -sp.lg, top: (props.artTop ?? 0) - sp.xl }}
        />
        {props.children}
      </View>
    </View>
  );
}

/**
 * The signed-out page of both apps: who MELDA is beside the form on a wide window,
 * above it on a phone, where only the headline fits.
 */
export function AuthLayout(props: {
  headline: string;
  points: string[];
  children: ReactNode;
  footer: string;
}) {
  const { headline, points, children, footer } = props;
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const foot = (
    <Txt variant="small" c={color.inkMuted} center>
      {footer}
    </Txt>
  );
  if (!wide)
    return (
      <Screen
        maxWidth={480}
        hero={
          <Hero maxWidth={480}>
            <View style={{ gap: sp.xl, paddingTop: sp.md, paddingBottom: sp.xl }}>
              <Wordmark width={128} color={color.inkInverse} />
              <Txt variant="h1" c={color.inkInverse} style={{ maxWidth: 200, minHeight: 100 }}>
                {headline}
              </Txt>
            </View>
          </Hero>
        }
      >
        <Card style={{ padding: sp.xl }}>{children}</Card>
        {foot}
      </Screen>
    );
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: color.appBg }}>
      <View style={styles.authPanel}>
        <Wordmark width={176} color={color.inkInverse} />
        {/* A short window has no room for it between the logo and the headline. */}
        {height >= 680 ? <HeroMolecule style={styles.authArt} /> : null}
        <View style={{ gap: sp.xl, maxWidth: 440 }}>
          <Txt variant="display" c={color.inkInverse}>
            {headline}
          </Txt>
          <View style={{ gap: sp.md }}>
            {points.map((point) => (
              <Row key={point} gap={sp.md}>
                <View style={styles.authDot} />
                <Txt c={color.inkInverse} style={{ flex: 1 }}>
                  {point}
                </Txt>
              </Row>
            ))}
          </View>
        </View>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.authForm}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: '100%', maxWidth: 400, gap: sp.xl }}>
          {children}
          {foot}
        </View>
      </ScrollView>
    </View>
  );
}

/** A two or three way switch between views of one page. */
export function Tabs<T extends string>(props: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const [focused, setFocused] = useState<T | null>(null);
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            aria-selected={on}
            disabled={props.disabled}
            onPress={() => props.onChange(o.value)}
            onFocus={() => setFocused(o.value)}
            onBlur={() => setFocused(null)}
            style={[
              styles.tab,
              on ? styles.tabOn : null,
              focused === o.value ? styles.focused : null,
            ]}
          >
            <Txt variant="small" w={weight.semibold} c={on ? color.ink : color.inkSecondary}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row(props: {
  children: ReactNode;
  gap?: number;
  style?: ViewStyle;
  wrap?: boolean;
}) {
  const { children, gap = sp.sm, style, wrap } = props;
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap },
        wrap ? { flexWrap: 'wrap' } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Card(props: { children: ReactNode; onPress?: () => void; style?: ViewStyle }) {
  const { children, onPress, style } = props;
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed, hovered, focused }: PressState) => [
          styles.card,
          style,
          hovered ? styles.hovered : null,
          focused ? styles.focused : null,
          pressed ? styles.pressed : null,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

// --- text input --------------------------------------------------------------
// One field for every form in the app: an optional uppercase label above a
// bordered input, single- or multi-line. Editable AI drafts, the topic/param
// fields and both login forms all render through this, so the input styling and
// the form props (secure entry, autofill hints, keyboard type) live in one place.
export function Input(props: {
  value: string;
  onChangeText: (text: string) => void;
  label?: string;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  secureTextEntry?: boolean;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  /** Autofill hint (web + native): "email", "current-password", "name"... */
  autoComplete?: TextInputProps['autoComplete'];
  /** iOS autofill hint, e.g. "emailAddress", "password". */
  textContentType?: TextInputProps['textContentType'];
  editable?: boolean;
  onSubmitEditing?: () => void;
  /** Element id (id= on web) so an aria-labelledby can name the field. */
  nativeID?: string;
  style?: ViewStyle;
}) {
  const {
    value,
    onChangeText,
    label,
    placeholder,
    multiline,
    keyboardType,
    secureTextEntry,
    autoCapitalize,
    autoCorrect,
    autoComplete,
    textContentType,
    editable,
    onSubmitEditing,
    nativeID,
    style,
  } = props;
  const [revealed, setRevealed] = useState(false);
  const [revealFocused, setRevealFocused] = useState(false);
  return (
    <View style={style}>
      {label ? (
        <Txt
          variant="tiny"
          c={color.inkMuted}
          w={weight.semibold}
          style={{ textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: sp.xs }}
        >
          {label}
        </Txt>
      ) : null}
      <View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={color.inkMuted}
          multiline={multiline}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry && !revealed}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          autoComplete={autoComplete}
          textContentType={textContentType}
          editable={editable}
          returnKeyType={onSubmitEditing ? 'done' : undefined}
          onSubmitEditing={onSubmitEditing}
          nativeID={nativeID}
          accessibilityLabel={label ?? placeholder}
          style={[
            styles.input,
            multiline ? styles.inputMultiline : null,
            secureTextEntry ? { paddingRight: 68 } : null,
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            onPress={() => setRevealed(!revealed)}
            onFocus={() => setRevealFocused(true)}
            onBlur={() => setRevealFocused(false)}
            style={[styles.reveal, revealFocused ? styles.focused : null]}
          >
            <Txt variant="small" w={weight.semibold} c={color.accent}>
              {revealed ? 'Hide' : 'Show'}
            </Txt>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

// --- avatar ------------------------------------------------------------------
export function Avatar(props: { initials: string; tone?: Tone; size?: number }) {
  const { initials, tone = 'accent', size = 40 } = props;
  const { bg, fg } = toneStyle(tone);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: fg, fontWeight: weight.bold, fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

// --- badges ------------------------------------------------------------------
export function Badge(props: { label: string; tone?: Tone; dot?: boolean }) {
  const { label, tone = 'neutral', dot } = props;
  const { bg, fg } = toneStyle(tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {dot ? <View style={[styles.dot, { backgroundColor: fg }]} /> : null}
      <Text style={{ color: fg, fontSize: font.tiny, fontWeight: weight.semibold }}>{label}</Text>
    </View>
  );
}

// --- buttons -----------------------------------------------------------------
export function Button(props: {
  title: string;
  onPress?: () => void;
  /** The two inverse variants are for accent panels. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'inverse' | 'inverseGhost';
  size?: 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: ViewStyle;
}) {
  const {
    title,
    onPress,
    variant = 'primary',
    size = 'md',
    loading,
    disabled,
    icon,
    style,
  } = props;
  const isDisabled = disabled || loading;
  const base: ViewStyle[] = [
    styles.btn,
    size === 'sm' ? styles.btnSm : null,
    variant === 'primary' ? styles.btnPrimary : null,
    variant === 'secondary' ? styles.btnSecondary : null,
    variant === 'ghost' || variant === 'inverseGhost' ? styles.btnGhost : null,
    variant === 'inverse' ? styles.btnInverse : null,
    isDisabled ? { opacity: 0.5 } : null,
    style,
  ].filter(Boolean) as ViewStyle[];
  const fg = {
    primary: color.inkInverse,
    secondary: color.ink,
    ghost: color.accent,
    inverse: color.accentInk,
    inverseGhost: color.inkInverse,
  }[variant];
  const focusRing = variant.startsWith('inverse') ? styles.focusedInverse : styles.focused;
  return (
    <Pressable
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed, hovered, focused }: PressState) => [
        ...base,
        !isDisabled && hovered ? styles.hovered : null,
        !isDisabled && focused ? focusRing : null,
        pressed && !isDisabled ? styles.pressed : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <>
          {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} color={fg} /> : null}
          <Text
            style={{
              color: fg,
              fontWeight: weight.semibold,
              fontSize: size === 'sm' ? font.small : font.body,
            }}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

// --- stat tile ---------------------------------------------------------------
export function StatTile(props: {
  label: string;
  value: string;
  caption?: string;
  tone?: Tone;
  onPress?: () => void;
  style?: ViewStyle;
}) {
  const { label, value, caption, tone, onPress, style } = props;
  const accentFg = tone ? toneStyle(tone).fg : color.ink;
  return (
    <Card onPress={onPress} style={StyleSheet.flatten([{ flex: 1, gap: 2 }, style])}>
      <Txt
        variant="tiny"
        c={color.inkMuted}
        w={weight.semibold}
        style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}
      >
        {label}
      </Txt>
      <Txt variant="h1" c={accentFg}>
        {value}
      </Txt>
      {caption ? (
        <Txt variant="small" c={color.inkMuted}>
          {caption}
        </Txt>
      ) : null}
    </Card>
  );
}

// --- section title -----------------------------------------------------------
export function SectionTitle(props: { title: string; caption?: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <View style={{ flex: 1 }}>
        <Txt variant="h2">{props.title}</Txt>
        {props.caption ? (
          <Txt variant="small" c={color.inkMuted}>
            {props.caption}
          </Txt>
        ) : null}
      </View>
      {props.action}
    </View>
  );
}

// --- bar mark ----------------------------------------------------------------
// A single horizontal bar: label, a track, a baseline-anchored fill with a
// rounded data-end, and the value printed in ink (never on the fill, so
// contrast never depends on the bar colour). Tapping drills in - the touch
// equivalent of a chart tooltip.
export function BarRow(props: {
  label: string;
  value: number;
  max?: number;
  display?: string;
  fill?: string;
  sub?: string;
  onPress?: () => void;
}) {
  const { label, value, max = 100, display, fill = color.struggle, sub, onPress } = props;
  const grow = useEntrance();
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const inner = (
    <View style={{ gap: 6, paddingVertical: sp.sm }}>
      <View style={styles.barLabelRow}>
        <Txt variant="small" w={weight.medium} numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </Txt>
        <Txt variant="small" w={weight.bold}>
          {display ?? String(value)}
        </Txt>
      </View>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.fill,
            {
              width: `${pct * 100}%`,
              backgroundColor: fill,
              transformOrigin: 'left',
              transform: [{ scaleX: grow }],
            },
          ]}
        />
      </View>
      {sub ? (
        <Txt variant="tiny" c={color.inkMuted}>
          {sub}
        </Txt>
      ) : null}
    </View>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${display ?? String(value)}${sub ? `, ${sub}` : ''}`}
      style={({ pressed, hovered, focused }: PressState) => [
        hovered ? styles.hovered : null,
        focused ? styles.focused : null,
        pressed ? styles.pressed : null,
      ]}
    >
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

// --- loading -----------------------------------------------------------------
// Fills its container with a centred spinner while a screen's first fetch is in
// flight. Screens render this instead of a half-empty layout.
export function Loading(props: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={color.accent} />
      {props.label ? (
        <Txt variant="small" c={color.inkMuted}>
          {props.label}
        </Txt>
      ) : null}
    </View>
  );
}

// --- empty state -------------------------------------------------------------
// Empty-state art sits at the centre of a small molecule, the brand motif.
const FRAME_DOTS = [
  { x: 110, y: 75, r: 0 },
  { x: 26, y: 40, r: 11 },
  { x: 196, y: 34, r: 14 },
  { x: 36, y: 122, r: 14 },
  { x: 190, y: 118, r: 9 },
];
const FRAME_LINES = linesPath(FRAME_DOTS, [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
]);

function ArtFrame({ children }: { children: ReactNode }) {
  return (
    <View aria-hidden style={{ width: 220, height: 150, alignItems: 'center' }}>
      <Svg width={220} height={150} style={{ position: 'absolute' }}>
        <Path d={FRAME_LINES} stroke="#B9A3FF" strokeWidth={5} strokeLinecap="round" />
        <Path d={dotsPath([FRAME_DOTS[1], FRAME_DOTS[4]])} fill={color.sky} />
        <Path d={dotsPath([FRAME_DOTS[2], FRAME_DOTS[3]])} fill={color.violet} />
      </Svg>
      <View style={styles.artDisc}>{children}</View>
    </View>
  );
}

export function EmptyState(props: {
  title: string;
  body?: string;
  /** One of the six illustrations in ./icons (single-fill brand accent). */
  art?: EmptyStateArt;
  /** Fallback glyph (the new brand icon set) for states without bespoke art. */
  icon?: IconName;
}) {
  const { title, body, art, icon } = props;
  return (
    <View style={styles.empty}>
      {art ? (
        <ArtFrame>
          <SvgXml xml={EMPTY_STATE_XML[art]} width={92} height={92} />
        </ArtFrame>
      ) : icon ? (
        <ArtFrame>
          <Icon name={icon} size={44} color={color.accent} />
        </ArtFrame>
      ) : null}
      <Txt variant="h2" center>
        {title}
      </Txt>
      {body ? (
        <Txt variant="small" c={color.inkMuted} center>
          {body}
        </Txt>
      ) : null}
    </View>
  );
}

// --- error state -------------------------------------------------------------
// A failed fetch. Same centred layout as EmptyState, plus a retry that re-runs
// the screen's fetcher (useApi.reload) - so recovery is one tap, not a
// navigate-away-and-back.
export function ErrorState(props: { title?: string; message?: string; onRetry?: () => void }) {
  const { title = 'Something went wrong', message, onRetry } = props;
  return (
    <View style={styles.empty}>
      <SvgXml
        xml={EMPTY_STATE_XML.error.replace(/#1439FF/g, color.warnInk)}
        width={72}
        height={72}
      />
      <Txt variant="h2" center>
        {title}
      </Txt>
      {message ? (
        <Txt variant="small" c={color.inkMuted} center>
          {message}
        </Txt>
      ) : null}
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.appBg },
  scrollOuter: { padding: sp.lg, paddingBottom: sp.xxl, alignItems: 'center' },
  overHero: { marginTop: -84 },
  hero: {
    alignItems: 'center',
    backgroundColor: color.accent,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    paddingHorizontal: sp.lg,
    paddingTop: sp.xl,
    paddingBottom: 88,
    overflow: 'hidden',
  },
  artDisc: {
    marginTop: 11,
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { width: '100%', gap: sp.lg },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: sp.sm },
  card: {
    backgroundColor: color.card,
    borderRadius: radius.lg,
    padding: sp.lg,
    // boxShadow replaces the deprecated shadow* props / elevation: it renders on
    // react-native-web and on new-architecture native (both apps run
    // newArchEnabled). Known limit: if an app ever turns the new arch off, Android
    // loses the shadow and needs `elevation` back.
    boxShadow: '0px 2px 10px rgba(20, 40, 140, 0.08)',
  },
  pressed: { opacity: 0.7 },
  // Web-only affordances (react-native-web): a light dim on hover and a keyboard
  // focus ring. boxShadow follows the element's border-radius, so it hugs rounded
  // cards and square bar rows alike, with no layout shift.
  hovered: { opacity: 0.85 },
  focused: { boxShadow: `0 0 0 2px ${color.accent}` },
  focusedInverse: { boxShadow: `0 0 0 2px ${color.accent}, 0 0 0 4px ${color.inkInverse}` },
  divider: { height: 1, backgroundColor: color.border },
  authPanel: {
    width: '48%',
    justifyContent: 'space-between',
    backgroundColor: color.accent,
    borderTopRightRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    padding: 56,
    overflow: 'hidden',
  },
  authArt: {
    position: 'absolute',
    right: 24,
    top: 88,
    transformOrigin: 'top right',
    transform: [{ scale: 1.6 }],
  },
  authDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.sky },
  authForm: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: sp.xxl },
  tabs: {
    flexDirection: 'row',
    padding: sp.xs,
    borderRadius: radius.md,
    backgroundColor: color.neutralSoft,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  tabOn: { backgroundColor: color.card, boxShadow: '0px 1px 4px rgba(20, 40, 140, 0.14)' },
  reveal: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    paddingHorizontal: sp.md,
    paddingVertical: sp.sm,
    fontSize: font.body,
    color: color.ink,
    backgroundColor: color.appBg,
  },
  inputMultiline: { minHeight: 92, paddingTop: sp.sm, textAlignVertical: 'top' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: sp.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  dot: { width: 7, height: 7, borderRadius: radius.pill },
  btn: {
    minHeight: 48,
    paddingHorizontal: sp.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: sp.xs,
  },
  btnSm: { minHeight: 38, paddingHorizontal: sp.md, borderRadius: radius.sm },
  btnPrimary: { backgroundColor: color.accent },
  btnSecondary: { backgroundColor: color.card, borderWidth: 1, borderColor: color.border },
  btnInverse: { backgroundColor: color.card },
  btnGhost: { backgroundColor: 'transparent' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, marginBottom: sp.xs },
  barLabelRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  track: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: color.track,
    overflow: 'hidden',
  },
  fill: { height: 10, minWidth: 6, borderRadius: radius.pill },
  empty: { alignItems: 'center', gap: sp.sm, padding: sp.xl },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: sp.md,
    padding: sp.xl,
    backgroundColor: color.appBg,
  },
});
