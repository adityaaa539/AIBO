import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';

import type { HiddenPlace } from '@/domain/hideEnds';
import { formatDistance, formatDuration } from '@/domain/metrics';
import { prepareShare, type SharedRoute } from '@/domain/share';
import { MapView } from '@/map/MapView';
import { attempt } from '@/social/attempt';
import { Body, Button, Row, Stat } from '@/ui/components';
import { formatDay } from '@/ui/dates';
import { useAccount, useOnShow } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';

interface Prepared {
  route: SharedRoute;
  /** Circles that are not saved yet. */
  newPlaces: HiddenPlace[];
  /** Given on the first try, so that a second try cannot make a second copy. */
  shareId: string | null;
}

/** Shows what friends will see. The same data is sent. */
export default function ShareScreen() {
  const { repository, account, sharing } = useServices();
  const accountState = useAccount();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  useOnShow(async () => {
    if (accountState.kind !== 'ready') await account.refresh();
    if (prepared) return;
    const walk = await repository.get(id);
    if (!walk || walk.endedAt === null) return setMissing(true);
    const known = await repository.listHiddenPlaces();
    setPrepared({ ...prepareShare({ ...walk, endedAt: walk.endedAt }, known), shareId: null });
  });

  if (missing) {
    return (
      <View style={styles.details}>
        <Body>This walk no longer exists.</Body>
      </View>
    );
  }
  if (accountState.kind === 'unreachable') {
    return (
      <View style={styles.details}>
        <Body>{ACCOUNT_PROBLEMS[accountState.problem]}</Body>
        <Row>
          <Button label="Try again" onPress={() => void account.refresh()} />
        </Row>
      </View>
    );
  }
  if (accountState.kind === 'signed-out' || accountState.kind === 'unnamed') {
    return (
      <View style={styles.details}>
        <Body>To share a walk, sign in and choose a name on the Friends tab first.</Body>
        <Row>
          <Button label="Go to Friends" onPress={() => router.navigate('/friends')} />
        </Row>
      </View>
    );
  }
  if (accountState.kind === 'checking' || !prepared) return <ActivityIndicator style={styles.details} />;

  const { userId } = accountState;
  const { route } = prepared;
  const share = async () => {
    setBusy(true);
    const problem = await attempt(async () => {
      // Saved first: without them the next walk from here would be cut differently.
      await repository.addHiddenPlaces(prepared.newPlaces);
      const shareId = prepared.shareId ?? (await repository.newShareId(id));
      setPrepared({ route, newPlaces: [], shareId });
      await sharing.shareWalk(userId, shareId, route);
    });
    setBusy(false);
    if (problem) return Alert.alert('Not shared', ACCOUNT_PROBLEMS[problem]);
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/walk/[id]', params: { id: String(id) } });
  };

  return (
    <View style={styles.screen}>
      {route.lines.length > 0 && (
        <View style={styles.map}>
          <MapView lines={route.lines} view="whole-route" />
        </View>
      )}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.details}>
        <Row>
          <Stat label="Distance" value={formatDistance(route.distanceMeters)} />
          <Stat label="Time" value={formatDuration(route.durationSeconds * 1000)} />
        </Row>
        <Body>
          {route.lines.length > 0
            ? 'This is exactly what friends will see. At least 200 m around your start and end are cut off, also where you passed by again.'
            : 'This walk is too short to show a route without giving away where you started. Friends see only the numbers.'}
        </Body>
        <Body>
          {`They also see the date (${formatDay(route.walkedOn)}), but no time of day and no steps. Friends you add later see it too. You can stop sharing at any time.`}
        </Body>
        <Row>
          <Button label="Share" disabled={busy} onPress={() => void share()} />
        </Row>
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
