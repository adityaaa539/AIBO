import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDistance, formatDuration } from '@/domain/metrics';
import { SPORT_NAMES } from '@/domain/sports';
import type { SharedWalkSummary } from '@/social/types';

import { Avatar, Card, Heading } from './components';
import { formatDay } from './dates';
import { useTheme } from './theme';

export function SharedWalkItem({ walk, by }: { walk: SharedWalkSummary; by: string }) {
  const theme = useTheme();
  const numbers = `${formatDistance(walk.distanceMeters)}  ·  ${formatDuration(walk.durationSeconds * 1000)}`;
  return (
    <Link href={{ pathname: '/shared/[id]', params: { id: walk.id, by } }} asChild>
      <Pressable accessibilityRole="button">
        <Card>
          <View style={styles.item}>
            <Avatar name={by} />
            <View style={styles.words}>
              <Heading>{numbers}</Heading>
              <Text style={{ color: theme.muted }}>{`${by} · ${SPORT_NAMES[walk.sport]} · ${formatDay(walk.walkedOn)}`}</Text>
            </View>
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, gap: 2 },
});
