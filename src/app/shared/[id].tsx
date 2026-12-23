import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';

import { formatDistance, formatDuration, formatPace, paceSecondsPerKm } from '@/domain/metrics';
import { MapView } from '@/map/MapView';
import { attempt } from '@/social/attempt';
import type { SharedWalk, SocialProblem } from '@/social/types';
import { Body, Button, Row, Stat } from '@/ui/components';
import { formatDay } from '@/ui/dates';
import { useAccount, useOnShow } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';

/** A walk that a friend shared, or one of mine as friends see it. */
export default function SharedWalkScreen() {
  const { sharing } = useServices();
  const account = useAccount();
  const { id, by } = useLocalSearchParams<{ id: string; by?: string }>();
  const [walk, setWalk] = useState<SharedWalk | null>();
  const [problem, setProblem] = useState<SocialProblem | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => setProblem(await attempt(async () => setWalk(await sharing.getSharedWalk(id))));
  useOnShow(load);

  if (!walk) {
    return (
      <View style={styles.details}>
        {problem ? (
          <>
            <Body>{ACCOUNT_PROBLEMS[problem]}</Body>
            <Row>
              <Button label="Try again" onPress={() => void load()} />
            </Row>
          </>
        ) : walk === null ? (
          <Body>This walk is no longer shared.</Body>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const durationMs = walk.durationSeconds * 1000;
  const isMine = account.kind === 'ready' && account.userId === walk.ownerId;
  const stop = async () => {
    setBusy(true);
    const failure = await attempt(() => sharing.unshareWalk(id));
    setBusy(false);
    if (failure) return Alert.alert('Still shared', ACCOUNT_PROBLEMS[failure]);
    if (router.canGoBack()) router.back();
    else router.replace('/friends');
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: by ? `${by} · ${formatDay(walk.walkedOn)}` : formatDay(walk.walkedOn) }} />
      {walk.lines.length > 0 && (
        <View style={styles.map}>
          <MapView lines={walk.lines} view="whole-route" />
        </View>
      )}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.details}>
        <Row>
          <Stat label="Distance" value={formatDistance(walk.distanceMeters)} />
          <Stat label="Time" value={formatDuration(durationMs)} />
        </Row>
        <Row>
          <Stat label="Pace" value={formatPace(paceSecondsPerKm(walk.distanceMeters, durationMs))} />
        </Row>
        <Body>
          {walk.lines.length > 0
            ? 'The start and end of the route are hidden. Numbers are rounded.'
            : 'This walk was too short to show a route. Numbers are rounded.'}
        </Body>
        {isMine && (
          <Row>
            <Button label="Stop sharing" kind="danger" disabled={busy} onPress={() => void stop()} />
          </Row>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  map: { flex: 3 },
  scroll: { flex: 2 },
  details: { padding: 16, gap: 16 },
});
