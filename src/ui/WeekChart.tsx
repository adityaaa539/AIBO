import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { formatDistance } from '@/domain/metrics';
import type { WeekTotal } from '@/domain/weeks';

import { formatShortDay } from './dates';
import { type, useTheme } from './theme';

const HEIGHT = 170;
const INSET = 12;
const LABELS_WIDTH = 50;
/** Top of the scale in km. Half of each is a round number too. */
const SCALES = [2, 4, 6, 10, 20, 30, 40, 60, 100, 200, 300, 400];

interface Props {
  weeks: WeekTotal[];
  selected: number;
  onSelect: (index: number) => void;
}

/** Distance per week as a line. Each week can be tapped, over the full height of the chart. */
export function WeekChart({ weeks, selected, onSelect }: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);

  const longest = Math.max(...weeks.map(({ distanceMeters }) => distanceMeters)) / 1000;
  const top = SCALES.find((scale) => scale >= longest) ?? Math.ceil(longest / 100) * 100;
  const x = (index: number) => ((index + 0.5) * width) / weeks.length;
  const y = (km: number) => HEIGHT - INSET - (km / top) * (HEIGHT - 2 * INSET);
  const spots = weeks.map(({ distanceMeters }, i) => ({ x: x(i), y: y(distanceMeters / 1000) }));

  return (
    <View>
      <View style={styles.chart}>
        <View style={styles.plot} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          {width > 0 && (
            <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
              {[0, top / 2, top].map((km) => (
                <Line key={km} x1={0} x2={width} y1={y(km)} y2={y(km)} stroke={theme.border} strokeWidth={1} />
              ))}
              <Line x1={x(selected)} x2={x(selected)} y1={INSET} y2={y(0)} stroke={theme.text} strokeWidth={2} />
              <Polyline
                points={spots.map((spot) => `${spot.x},${spot.y}`).join(' ')}
                fill="none"
                stroke={theme.primary}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {spots.map((spot, i) => (
                <Circle
                  key={weeks[i].start}
                  cx={spot.x}
                  cy={spot.y}
                  r={i === selected ? 7 : 4}
                  fill={i === selected ? theme.primary : theme.card}
                  stroke={i === selected ? theme.card : theme.primary}
                  strokeWidth={2}
                />
              ))}
            </Svg>
          )}
          {weeks.map(({ start, distanceMeters }, i) => (
            <Pressable
              key={start}
              accessibilityRole="button"
              accessibilityState={{ selected: i === selected }}
              accessibilityLabel={`Week of ${formatShortDay(start)}: ${formatDistance(distanceMeters)}`}
              onPress={() => onSelect(i)}
              style={styles.week}
            />
          ))}
        </View>
        <View style={styles.scale}>
          {[0, top / 2, top].map((km) => (
            <Text key={km} style={[type.small, styles.scaleLabel, { color: theme.muted, top: y(km) - 9 }]}>
              {`${km} km`}
            </Text>
          ))}
        </View>
      </View>
      <View style={styles.months}>
        {weeks.map(({ start }, i) => {
          const date = new Date(start);
          // The first Monday of a month carries its name.
          if (date.getDate() > 7) return null;
          return (
            <Text
              key={start}
              numberOfLines={1}
              style={[type.small, styles.month, { color: theme.muted, left: Math.min(x(i), width - 30) - 15 }]}
            >
              {date.toLocaleDateString(undefined, { month: 'short' })}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', height: HEIGHT },
  plot: { flex: 1, flexDirection: 'row' },
  week: { flex: 1 },
  scale: { width: LABELS_WIDTH },
  scaleLabel: { position: 'absolute', right: 0, fontVariant: ['tabular-nums'] },
  months: { height: 20 },
  month: { position: 'absolute', width: 40, textAlign: 'center' },
});
