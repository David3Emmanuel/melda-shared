// The animated and illustrated pieces of the brand: lesson covers, the hero
// molecule, the class molecule and the score ring. Drawn from ./molecule as
// vectors, so nothing is downloaded. Motion plays once, is purely decorative
// (every number is plain text that never waits for it) and is skipped when the
// device asks for reduced motion.

import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { classMolecule, COVER, dotsPath, lessonCover, linesPath } from './molecule';
import { color, headingFamily, weight } from './tokens';

// Imported by ./components, so this file must not import from it.

/** Runs 0 to 1 once on mount, or lands on 1 straight away under reduced motion. */
export function useEntrance(duration = 700, native = true): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    const start = (reduced: boolean) => {
      if (!alive) return;
      if (reduced) value.setValue(1);
      else
        Animated.timing(value, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: native,
        }).start();
    };
    AccessibilityInfo.isReduceMotionEnabled().then(start, () => start(true));
    return () => {
      alive = false;
      value.stopAnimation();
    };
  }, [value, duration, native]);
  return value;
}

/** A lesson's own molecule. Decorative: the title beside it carries the meaning. */
export function LessonCover(props: { seed: string; height?: number; style?: ViewStyle }) {
  const c = lessonCover(props.seed);
  return (
    <View aria-hidden style={[{ backgroundColor: c.bg, height: props.height ?? 104 }, props.style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${COVER.width} ${COVER.height}`}>
        <Path d={c.lines} stroke={c.line} strokeWidth={5} strokeLinecap="round" fill="none" />
        <Path d={c.bigDots} fill={c.big} />
        <Path d={c.smallDots} fill={c.small} />
      </Svg>
    </View>
  );
}

const HERO = { width: 240, height: 200 };
const HERO_DOTS = [
  { x: 96, y: 40, r: 11, fill: color.sky },
  { x: 150, y: 74, r: 24, fill: color.inkInverse },
  { x: 206, y: 44, r: 17, fill: '#8B5CF6' },
  { x: 156, y: 136, r: 14, fill: '#8B5CF6' },
  { x: 212, y: 164, r: 20, fill: color.sky },
];
const HERO_LINES = linesPath(HERO_DOTS, [
  [0, 1],
  [1, 2],
  [1, 3],
  [3, 4],
]);

/** The big molecule on accent panels, its dots popping in one after another. */
export function HeroMolecule(props: { style?: ViewStyle }) {
  const t = useEntrance(1000);
  return (
    <View aria-hidden style={[HERO, { pointerEvents: 'none' }, props.style]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: t }]}>
        <Svg width={HERO.width} height={HERO.height}>
          <Path d={HERO_LINES} stroke="#6F8BFF" strokeWidth={7} strokeLinecap="round" fill="none" />
        </Svg>
      </Animated.View>
      {HERO_DOTS.map((d, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: d.x - d.r,
            top: d.y - d.r,
            width: d.r * 2,
            height: d.r * 2,
            borderRadius: d.r,
            backgroundColor: d.fill,
            transform: [
              {
                scale: t.interpolate({
                  inputRange: [i * 0.14, i * 0.14 + 0.4],
                  outputRange: [0, 1],
                  extrapolate: 'clamp',
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

/** One dot per student on an accent panel, the ones who struggled filled white. */
export function ClassMolecule(props: { total: number; flagged: number; style?: ViewStyle }) {
  const m = classMolecule(props.total, props.flagged);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${props.flagged} of ${props.total} students struggled`}
      style={[{ width: '100%', aspectRatio: m.width / m.height }, props.style]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${m.width} ${m.height}`}>
        <Path d={m.lines} stroke="#4A67FF" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d={dotsPath(m.plain)} fill={color.accent} stroke="#8FA4FF" strokeWidth={2.5} />
        <Path d={dotsPath(m.marked)} fill={color.inkInverse} />
      </Svg>
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const RING = 2 * Math.PI * 88;
const BURST = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 - 1.5;
  const d = i % 2 ? 134 : 124;
  return {
    x: Math.cos(a) * d,
    y: Math.sin(a) * d,
    size: [14, 8, 11][i % 3],
    fill: [color.sky, color.inkInverse, '#B9A3FF'][i % 3],
  };
});

/** The quiz score on an accent panel. A strong score gets a burst of dots. */
export function ScoreRing(props: { score: number; label: string; celebrate?: boolean }) {
  const { score, label, celebrate } = props;
  // The ring animates an SVG attribute, which the native driver cannot.
  const ring = useEntrance(900, false);
  const burst = useEntrance(1300);
  const size = 290;
  const share = Math.max(0, Math.min(1, score / 100));
  return (
    <View
      accessible
      accessibilityLabel={`Your score: ${score}%. ${label}`}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {celebrate
        ? BURST.map((b, i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: size / 2 + b.x - b.size / 2,
                top: size / 2 + b.y - b.size / 2,
                width: b.size,
                height: b.size,
                borderRadius: b.size / 2,
                backgroundColor: b.fill,
                transform: [
                  {
                    scale: burst.interpolate({
                      inputRange: [0.75, 1],
                      outputRange: [0, 1],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              }}
            />
          ))
        : null}
      <Svg width={200} height={200} style={{ position: 'absolute' }}>
        <Circle cx={100} cy={100} r={88} stroke="#3D5CFF" strokeWidth={20} fill="none" />
        {share > 0 ? (
          <AnimatedCircle
            cx={100}
            cy={100}
            r={88}
            stroke={color.inkInverse}
            strokeWidth={20}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${RING} ${RING}`}
            strokeDashoffset={ring.interpolate({
              inputRange: [0, 1],
              outputRange: [RING, RING * (1 - share)],
            })}
            transform="rotate(-90 100 100)"
          />
        ) : null}
      </Svg>
      <Text
        style={{ fontFamily: headingFamily, fontSize: 52, lineHeight: 56, color: color.inkInverse }}
      >
        {score}%
      </Text>
      <Text style={{ fontSize: 15, fontWeight: weight.semibold, color: color.inkInverse }}>
        {label}
      </Text>
    </View>
  );
}
