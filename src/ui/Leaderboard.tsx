import { StyleSheet, Text, View } from 'react-native';

import { formatDistance } from '@/domain/metrics';
import type { WeekEntry } from '@/social/types';

import { Body, Button, Card, Row } from './components';
import { useTheme } from './theme';

interface Props {
  joined: boolean;
  entries: WeekEntry[];
  nameOf: (personId: string) => string;
  busy: boolean;
  onJoin: () => void;
  onLeave: () => void;
}

export function Leaderboard({ joined, entries, nameOf, busy, onJoin, onLeave }: Props) {
  const theme = useTheme();
  return (
    <Card title="This week">
      {entries.map(({ personId, distanceMeters }, i) => (
        <View key={personId} style={styles.entry}>
          <Text style={[styles.text, { color: theme.text }]}>{`${i + 1}. ${nameOf(personId)}`}</Text>
          <Text style={[styles.text, { color: theme.text }]}>{formatDistance(distanceMeters)}</Text>
        </View>
      ))}
      <Body>
        {joined
          ? 'Friends see your total distance on foot since Monday. It is updated when you open this tab.'
          : 'If you join, friends see your total distance on foot since Monday, but none of your activities.'}
      </Body>
      <Row>
        {joined ? (
          <Button label="Leave leaderboard" kind="plain" disabled={busy} onPress={onLeave} />
        ) : (
          <Button label="Join leaderboard" disabled={busy} onPress={onJoin} />
        )}
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  text: { fontSize: 17, fontVariant: ['tabular-nums'] },
});
