import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listSports, SPORT_NAMES, SPORTS, type Sport } from '@/domain/sports';
import { formatDistance, formatDuration } from '@/domain/metrics';
import { weeklyTotals } from '@/domain/weeks';
import { isBackupDue } from '@/backup/backup';
import type { BackupState, WalkSummary } from '@/storage/types';
import { describeMissing } from '@/ui/BackupCard';
import { ActivityItem } from '@/ui/ActivityItem';
import { Avatar, Body, Button, Card, Chip, LoadProblem, Row, Stat, Switcher } from '@/ui/components';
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
  const [backup, setBackup] = useState<BackupState | null>(null);

  useOnShow(account.refresh);
  const { failed, retry } = useLoadOnShow(async () => {
    setWalks(await repository.listFinished());
    setBackup(await repository.getBackupState());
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
          {backup && isBackupDue(backup, now) && (
            <Card>
              <Body>{`${describeMissing(backup.missing)} If this phone is lost, they are lost too.`}</Body>
              <Row>
                <Button label="Back up now" kind="plain" onPress={() => router.push('/settings')} />
              </Row>
            </Card>
          )}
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
  const [sport, setSport] = useState<Sport | null>(null);
  const recorded = SPORTS.filter((option) => walks.some((walk) => walk.sport === option));
  const shown = sport ? walks.filter((walk) => walk.sport === sport) : walks;
  const weeks = weeklyTotals(shown, now, WEEKS);
  const { start, distanceMeters, durationMs, count } = weeks[selected];
  const sunday = new Date(start);
  sunday.setDate(sunday.getDate() + 6);
  const title =
    selected === WEEKS - 1
      ? 'This week'
      : `${formatShortDay(start)} to ${formatShortDay(sunday.getTime())}`;
  return (
    <Card title={title}>
      {recorded.length > 1 && (
        <View style={styles.sports}>
          <Chip label="All sports" selected={sport === null} onPress={() => setSport(null)} />
          {recorded.map((option) => (
            <Chip
              key={option}
              label={SPORT_NAMES[option]}
              selected={option === sport}
              onPress={() => setSport(option)}
            />
          ))}
        </View>
      )}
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
  sports: { flexDirection: 'row', flexWrap: 'wrap', gap: space.small },
});
