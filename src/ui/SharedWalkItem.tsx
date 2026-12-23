import { Link } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { formatDistance, formatDuration } from '@/domain/metrics';
import type { SharedWalkSummary } from '@/social/types';

import { Card } from './components';
import { formatDay } from './dates';
import { useTheme } from './theme';

export function SharedWalkItem({ walk, by }: { walk: SharedWalkSummary; by: string }) {
  const theme = useTheme();
  const numbers = `${formatDistance(walk.distanceMeters)}  ·  ${formatDuration(walk.durationSeconds * 1000)}`;
  return (
    <Link href={{ pathname: '/shared/[id]', params: { id: walk.id, by } }} asChild>
      <Pressable accessibilityRole="button">
        <Card title={numbers}>
          <Text style={{ color: theme.muted }}>{`${by} · ${formatDay(walk.walkedOn)}`}</Text>
        </Card>
      </Pressable>
    </Link>
  );
}
