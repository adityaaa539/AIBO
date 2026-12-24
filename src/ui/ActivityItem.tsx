import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { titleOf } from '@/domain/description';
import { describePace, formatDistance, formatDuration, paceSecondsPerKm } from '@/domain/metrics';
import type { WalkSummary } from '@/storage/types';

import { formatWhen } from './dates';
import { radius, space, type, useTheme } from './theme';

export const TRACE_SIZE = 84;

/** A saved activity in a list. `trace` is the path of its route, drawn without a map. */
export function ActivityItem({ walk, trace }: { walk: WalkSummary; trace?: string }) {
  const theme = useTheme();
  const pace = describePace(walk.sport, paceSecondsPerKm(walk.distanceMeters, walk.durationMs)).value;
  return (
    <Link href={{ pathname: '/walk/[id]', params: { id: String(walk.id) } }} asChild>
      <Pressable
        accessibilityRole="button"
        style={StyleSheet.flatten([styles.item, { backgroundColor: theme.card }])}
      >
        <View style={styles.words}>
          <Text style={[type.strong, { color: theme.text }]} numberOfLines={2}>
            {titleOf(walk)}
          </Text>
          <Text style={[type.small, { color: theme.muted }]}>{formatWhen(walk.startedAt)}</Text>
          <View style={styles.numbers}>
            <Text style={[type.number, { color: theme.text }]}>{formatDistance(walk.distanceMeters)}</Text>
            <Text style={[type.small, styles.tabular, { color: theme.muted }]}>
              {`${formatDuration(walk.durationMs)}   ${pace}`}
            </Text>
          </View>
        </View>
        {trace && (
          <View
            accessible
            accessibilityLabel="Route"
            style={[styles.trace, { backgroundColor: theme.raised }]}
          >
            <Svg width={TRACE_SIZE} height={TRACE_SIZE}>
              <Path
                d={trace}
                fill="none"
                stroke={theme.primary}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        )}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.medium,
    padding: space.large,
    borderRadius: radius.card,
  },
  words: { flex: 1, gap: 2 },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.medium, marginTop: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
  trace: { borderRadius: radius.small },
});
