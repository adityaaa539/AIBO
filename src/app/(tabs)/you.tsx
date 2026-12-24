import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listSports } from '@/domain/sports';
import { formatDistance, formatDuration } from '@/domain/metrics';
import { weeklyTotals } from '@/domain/weeks';
import type { WalkSummary } from '@/storage/types';
import { ActivityItem } from '@/ui/ActivityItem';
import { Avatar, Body, Button, Card, LoadProblem, Row, Stat, Switcher } from '@/ui/components';
import { formatShortDay } from '@/ui/dates';
import { useAccount, useLoadOnShow, useOnShow } from '@/ui/hooks';
import { useServices } from '@/ui/ServicesProvider';
import { space, type, useTheme } from '@/ui/theme';
import { WeekChart } from '@/ui/WeekChart';

const WEEKS = 12;
const VIEWS = ['Progress', 'Activities'] as const;

export default function YouScreen() {
  const theme = useTheme();
  const { repository, account } = useServices();
  const accountState = useAccount();
  const [view, setView] = useState<(typeof VIEWS)[number]>('Progress');
  const [walks, setWalks] = useState<WalkSummary[] | null>(null);
  const [now, setNow] = useState(Date.now);

  useOnShow(account.refresh);
  const { failed, retry } = useLoadOnShow(async () => {
    setWalks(await repository.listFinished());
    setNow(Date.now());
  });

  return (
    <View style={styles.screen}>
      {accountState.kind === 'ready' && (
        <View style={styles.profile}>
          <View style={styles.person}>
            <Avatar name={accountState.name} size={64} />
            <View style={styles.name}>
              <Text style={[type.title, { color: theme.text }]} numberOfLines={2}>
                {accountState.name}
              </Text>
              {accountState.username && <Body>{`@${accountState.username}`}</Body>}
              {accountState.sports.length > 0 && <Body>{listSports(accountState.sports)}</Body>}
            </View>
          </View>
          <Row>
            <Button label="Edit profile" kind="plain" onPress={() => router.push('/profile')} />
          </Row>
        </View>
      )}
      <Switcher options={VIEWS} selected={view} onSelect={setView} />
      {failed ? (
        <View style={styles.content}>
          <LoadProblem what="Your activities" onRetry={retry} />
        </View>
      ) : !walks ? null : view === 'Progress' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Progress walks={walks} now={now} />
        </ScrollView>
      ) : (
        <FlatList
          data={walks}
          keyExtractor={(walk) => String(walk.id)}
          contentContainerStyle={styles.content}
          renderItem={({ item }) => <ActivityItem walk={item} />}
          ListEmptyComponent={<Body>No activities yet. Start one on the Record tab.</Body>}
        />
      )}
    </View>
  );
}

function Progress({ walks, now }: { walks: WalkSummary[]; now: number }) {
  const [selected, setSelected] = useState(WEEKS - 1);
  const weeks = weeklyTotals(walks, now, WEEKS);
  const { start, distanceMeters, durationMs, count } = weeks[selected];
  const sunday = new Date(start);
  sunday.setDate(sunday.getDate() + 6);
  const title =
    selected === WEEKS - 1
      ? 'This week'
      : `${formatShortDay(start)} to ${formatShortDay(sunday.getTime())}`;
  return (
    <Card title={title}>
      <Row>
        <Stat label="Distance" value={formatDistance(distanceMeters)} />
        <Stat label="Time" value={formatDuration(durationMs)} />
        <Stat label="Activities" value={String(count)} />
      </Row>
      <Body>Distance in the past 12 weeks</Body>
      <WeekChart weeks={weeks} selected={selected} onSelect={setSelected} />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  profile: { gap: space.medium, paddingHorizontal: space.large, paddingBottom: space.medium },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.large },
  name: { flex: 1 },
  content: { padding: space.large, gap: space.medium },
});
