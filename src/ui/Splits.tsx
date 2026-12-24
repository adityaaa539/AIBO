import { StyleSheet, Text, View } from 'react-native';

import type { Split } from '@/domain/along';
import { describePace, formatDistance, formatDuration, paceSecondsPerKm } from '@/domain/metrics';
import type { Sport } from '@/domain/sports';

import { Heading } from './components';
import { space, type, useTheme } from './theme';

/** The time for each part of an activity. The fastest whole part is marked. */
export function Splits({ sport, splits }: { sport: Sport; splits: Split[] }) {
  const theme = useTheme();
  const whole = splits.filter(({ isWhole }) => isWhole);
  if (whole.length === 0) return null;
  const quickest = Math.min(...whole.map(({ durationMs }) => durationMs));
  const partKm = whole[0].meters / 1000;
  // Standing still for a moment at the end is no part of its own.
  const shown = splits.filter(({ meters, durationMs }) => meters >= 5 || durationMs >= 1000);

  return (
    <View style={styles.list}>
      <Heading>Splits</Heading>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {['km', 'Time', describePace(sport, null).label].map((title, i) => (
          <Text key={title} style={[type.small, i > 0 && styles.number, styles.cell, { color: theme.muted }]}>
            {title}
          </Text>
        ))}
      </View>
      {shown.map(({ meters, durationMs, isWhole }, i) => {
        const time = formatDuration(durationMs);
        const pace = describePace(sport, paceSecondsPerKm(meters, durationMs)).value;
        const isFastest = isWhole && whole.length > 1 && durationMs === quickest;
        const [first, last] = [i * partKm + 1, (i + 1) * partKm];
        const label = !isWhole ? formatDistance(meters).replace(' km', '') : partKm === 1 ? String(last) : `${first}–${last}`;
        const spoken = !isWhole
          ? `Last ${formatDistance(meters)}`
          : partKm === 1
            ? `Kilometre ${last}`
            : `Kilometres ${first} to ${last}`;
        return (
          <View
            key={i}
            accessible
            accessibilityLabel={`${spoken}: ${time}, ${pace}${isFastest ? ', fastest' : ''}`}
            style={[styles.row, styles.line, { borderTopColor: theme.border }]}
          >
            <Text style={[type.strong, styles.cell, { color: theme.text }]}>{label}</Text>
            <Text style={[type.strong, styles.cell, styles.number, { color: theme.text }]}>{time}</Text>
            <View style={[styles.cell, styles.pace]}>
              {isFastest && <Text style={[type.small, { color: theme.muted }]}>Fastest</Text>}
              <Text style={[type.strong, styles.number, { color: isFastest ? theme.primary : theme.text }]}>{pace}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.small },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.small },
  line: { paddingTop: space.small, borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 2 },
  number: { textAlign: 'right', fontVariant: ['tabular-nums'] },
  pace: { flex: 3, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'baseline', gap: space.small },
});
