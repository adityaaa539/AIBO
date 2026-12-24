import { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { ChartSample } from '@/domain/along';
import { describePace, formatDistance } from '@/domain/metrics';
import { distanceTicks, heightScale, speedScale } from '@/domain/scale';
import type { Sport } from '@/domain/sports';

import { Body } from './components';
import { space, type, useTheme } from './theme';

const HEIGHT = 130;
const INSET = 10;
const LABELS_WIDTH = 54;

const paceAt = (sport: Sport, metersPerSecond: number) =>
  // Slower than an hour per kilometre is standing.
  describePace(sport, metersPerSecond > 0.28 ? 1000 / metersPerSecond : null).value;
const signed = (meters: number) => {
  const rounded = Math.round(meters);
  return `${rounded === 0 ? '±' : rounded > 0 ? '+' : '−'}${Math.abs(rounded)} m`;
};

interface Props {
  sport: Sport;
  samples: ChartSample[];
  windowMs: number;
  /** The sample that is being looked at. */
  selected: number | null;
  onSelect: (index: number) => void;
}

/** Pace and height over the distance, one below the other, so that they can be compared. */
export function AlongCharts({ sport, samples, windowMs, selected, onSelect }: Props) {
  const { label } = describePace(sport, null);
  const speeds = useMemo(() => samples.map(({ metersPerSecond }) => metersPerSecond), [samples]);
  const heights = useMemo(() => samples.map(({ height }) => height), [samples]);
  const known = heights.filter((height) => height !== null);
  const minutes = windowMs / 60_000;
  const shared = { samples, selected, onSelect };

  return (
    <View style={styles.charts}>
      <Body>Slide a finger along a chart to see the numbers and the place on the map.</Body>
      <AlongChart
        {...shared}
        title={`${label} along the way`}
        values={speeds}
        scale={speedScale(sport, speeds)}
        // The lines are in km/h. The unit is next to the title once a place is chosen.
        toScale={3.6}
        nameLine={(kmh) => (kmh === 0 ? '' : paceAt(sport, kmh / 3.6).split(' ')[0])}
        describe={(value) => paceAt(sport, value)}
      />
      {known.length > 1 && (
        <AlongChart
          {...shared}
          title="Height along the way"
          values={heights}
          scale={heightScale(known)}
          toScale={1}
          nameLine={signed}
          describe={signed}
        />
      )}
      <Body>
        {`${label} shows averages over ${minutes === 1 ? '1 minute' : `${minutes} minutes`}. Shorter ones would mostly show GPS errors.${
          known.length > 1 ? ' Height is counted from the start and can be off by several metres.' : ''
        }`}
      </Body>
    </View>
  );
}

interface ChartProps extends Pick<Props, 'samples' | 'selected' | 'onSelect'> {
  title: string;
  values: (number | null)[];
  scale: number[];
  toScale: number;
  nameLine: (line: number) => string;
  describe: (value: number) => string;
}

function AlongChart({ title, samples, values, scale, toScale, nameLine, describe, selected, onSelect }: ChartProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const total = Math.max(1, samples[samples.length - 1].meters);
  const [bottom, top] = [scale[0], scale[scale.length - 1]];
  const x = (meters: number) => (meters / total) * width;
  const y = (value: number) => {
    const share = Math.min(1, Math.max(0, (value - bottom) / (top - bottom)));
    return HEIGHT - INSET - share * (HEIGHT - 2 * INSET);
  };

  // Breaks at pauses, and where a value is unknown.
  let path = '';
  let joined: number | null = null;
  samples.forEach(({ meters, stretch }, i) => {
    const value = values[i];
    if (value === null) return (joined = null);
    path += `${joined === stretch ? 'L' : 'M'}${x(meters).toFixed(1)} ${y(value * toScale).toFixed(1)}`;
    joined = stretch;
  });

  const choose = ({ nativeEvent }: GestureResponderEvent) => {
    if (width === 0) return;
    const wanted = (nativeEvent.locationX / width) * total;
    let nearest = 0;
    samples.forEach(({ meters }, i) => {
      if (Math.abs(meters - wanted) < Math.abs(samples[nearest].meters - wanted)) nearest = i;
    });
    onSelect(nearest);
  };
  const step = (by: number) =>
    onSelect(selected === null ? 0 : Math.min(samples.length - 1, Math.max(0, selected + by)));
  const value = selected === null ? null : values[selected];
  const reading =
    selected === null
      ? null
      : `${formatDistance(samples[selected].meters)}: ${value === null ? 'unknown' : describe(value)}`;

  return (
    <View>
      {/* Always there, so that the chart does not move under the finger. */}
      <View style={styles.title}>
        <Text style={[type.small, { color: theme.muted }]}>{title}</Text>
        <Text style={[type.strong, styles.reading, { color: theme.text }]}>{reading ?? ' '}</Text>
      </View>
      <View style={styles.chart}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={title}
          accessibilityValue={{ text: reading ?? 'Nothing chosen' }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
          style={styles.plot}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          // Sliding sideways reads the chart. Sliding up or down still scrolls the page.
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={choose}
          onResponderMove={choose}
          onResponderTerminationRequest={() => true}
        >
          {width > 0 && (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <Svg width={width} height={HEIGHT}>
                {scale.map((line) => (
                  <Line key={line} x1={0} x2={width} y1={y(line)} y2={y(line)} stroke={theme.border} strokeWidth={1} />
                ))}
                <Path d={path} fill="none" stroke={theme.primary} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {selected !== null && (
                  <Line
                    x1={x(samples[selected].meters)}
                    x2={x(samples[selected].meters)}
                    y1={INSET}
                    y2={HEIGHT - INSET}
                    stroke={theme.text}
                    strokeWidth={2}
                  />
                )}
                {selected !== null && value !== null && (
                  <Circle
                    cx={x(samples[selected].meters)}
                    cy={y(value * toScale)}
                    r={6}
                    fill={theme.primary}
                    stroke={theme.card}
                    strokeWidth={2}
                  />
                )}
              </Svg>
            </View>
          )}
        </View>
        <View style={styles.scale}>
          {scale.map((line) => (
            <Text
              key={line}
              numberOfLines={1}
              style={[type.small, styles.scaleLabel, { color: theme.muted, top: y(line) - 9 }]}
            >
              {nameLine(line)}
            </Text>
          ))}
        </View>
      </View>
      <View style={styles.distances}>
        {width > 0 &&
          distanceTicks(total).map((meters) => (
            <Text
              key={meters}
              numberOfLines={1}
              style={[type.small, styles.distance, { color: theme.muted, left: Math.min(x(meters) - 25, width - 50) }, meters === 0 && styles.start]}
            >
              {`${meters / 1000} km`}
            </Text>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  charts: { gap: space.medium },
  title: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.small },
  reading: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  chart: { flexDirection: 'row', height: HEIGHT },
  plot: { flex: 1 },
  scale: { width: LABELS_WIDTH },
  scaleLabel: { position: 'absolute', right: 0, fontVariant: ['tabular-nums'] },
  distances: { height: 20 },
  distance: { position: 'absolute', width: 50, textAlign: 'center' },
  start: { left: 0, textAlign: 'left' },
});
