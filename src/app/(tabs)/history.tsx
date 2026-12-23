import { Link } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text } from 'react-native';

import { formatDistance, formatDuration, formatPace, paceSecondsPerKm } from '@/domain/metrics';
import type { WalkSummary } from '@/storage/types';
import { Body, Card } from '@/ui/components';
import { formatWhen } from '@/ui/dates';
import { useOnShow } from '@/ui/hooks';
import { useServices } from '@/ui/ServicesProvider';
import { useTheme } from '@/ui/theme';

export default function HistoryScreen() {
  const { repository } = useServices();
  const [walks, setWalks] = useState<WalkSummary[] | null>(null);
  useOnShow(async () => setWalks(await repository.listFinished()));

  return (
    <FlatList
      data={walks ?? []}
      keyExtractor={(walk) => String(walk.id)}
      contentContainerStyle={styles.list}
      renderItem={({ item }) => <WalkItem walk={item} />}
      ListEmptyComponent={
        walks ? <Body>No walks yet. Start one on the Record tab.</Body> : undefined
      }
    />
  );
}

function WalkItem({ walk }: { walk: WalkSummary }) {
  const theme = useTheme();
  const pace = formatPace(paceSecondsPerKm(walk.distanceMeters, walk.durationMs));
  return (
    <Link href={{ pathname: '/walk/[id]', params: { id: String(walk.id) } }} asChild>
      <Pressable accessibilityRole="button">
        <Card>
          <Text style={{ color: theme.muted }}>{formatWhen(walk.startedAt)}</Text>
          <Text style={[styles.distance, { color: theme.text }]}>
            {formatDistance(walk.distanceMeters)}
          </Text>
          <Text style={{ color: theme.muted }}>{`${formatDuration(walk.durationMs)}  ·  ${pace}`}</Text>
        </Card>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  distance: { fontSize: 22, fontWeight: '700' },
});
