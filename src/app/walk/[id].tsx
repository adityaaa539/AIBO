import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { activeDurationMs, formatDistance, formatDuration, formatPace, paceSecondsPerKm } from '@/domain/metrics';
import { computeTrack } from '@/domain/track';
import { MapView } from '@/map/MapView';
import type { StepResult } from '@/steps/types';
import { loadWalkSteps } from '@/steps/walkSteps';
import type { Walk } from '@/storage/types';
import { attempt } from '@/social/attempt';
import { Body, Button, Row, Stat } from '@/ui/components';
import { formatWhen } from '@/ui/dates';
import { deleteWithShared } from '@/ui/deleteShared';
import { useOnShow } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS, confirmDelete, describeSteps } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';

export default function WalkScreen() {
  const { repository, steps: source, account, sharing } = useServices();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [missing, setMissing] = useState(false);
  const [steps, setSteps] = useState<StepResult | null>(null);
  const [isShared, setIsShared] = useState(false);

  useOnShow(async () => {
    const loaded = await repository.get(id);
    setWalk(loaded);
    setMissing(loaded === null);
    if (loaded && loaded.endedAt !== null) {
      const finished = { ...loaded, endedAt: loaded.endedAt };
      setSteps(await loadWalkSteps(finished, { source, save: repository.saveSteps }));
    }
    const shareId = loaded?.shareId;
    if (!shareId) return;
    if (account.getState().kind !== 'ready') await account.refresh();
    if (account.getState().kind !== 'ready') return;
    await attempt(async () => setIsShared((await sharing.getSharedWalk(shareId)) !== null));
  });

  const track = useMemo(() => computeTrack(walk?.segments ?? []), [walk]);
  if (!walk) {
    return missing ? (
      <View style={styles.details}>
        <Body>This walk no longer exists.</Body>
      </View>
    ) : null;
  }

  const duration = activeDurationMs(walk.segments, walk.endedAt ?? walk.startedAt);
  const stepText = steps && describeSteps(steps);
  const { shareId } = walk;
  const deleteHere = async () => {
    await repository.delete(id);
    router.back();
  };
  const remove = () => {
    if (!shareId) {
      return confirmDelete('Delete this walk?', 'Its route will be deleted from this phone.', deleteHere);
    }
    if (account.getState().kind === 'signed-out') {
      return confirmDelete(
        'Delete this walk?',
        'Its route will be deleted from this phone. You shared this walk before. If friends should not see it any more, sign in first.',
        deleteHere,
      );
    }
    return confirmDelete(
      'Delete this walk?',
      'Its route will be deleted from this phone, and friends will no longer see it.',
      () => deleteWithShared(() => sharing.unshareWalk(shareId), deleteHere),
    );
  };
  const stopSharing = async () => {
    const problem = await attempt(() => sharing.unshareWalk(shareId!));
    if (problem) Alert.alert('Still shared', ACCOUNT_PROBLEMS[problem]);
    else setIsShared(false);
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: formatWhen(walk.startedAt) }} />
      <View style={styles.map}>
        {track.lines.length > 0 ? (
          <MapView lines={track.lines} view="whole-route" />
        ) : (
          <View style={styles.noRoute}>
            <Body>No route to show. The phone did not get an accurate location during this walk.</Body>
          </View>
        )}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.details}>
        <Row>
          <Stat label="Distance" value={formatDistance(track.distanceMeters)} />
          <Stat label="Time" value={formatDuration(duration)} />
        </Row>
        <Row>
          <Stat label="Pace" value={formatPace(paceSecondsPerKm(track.distanceMeters, duration))} />
          <Stat label="Steps" value={stepText?.value ?? '–'} />
        </Row>
        {stepText && <Body>{stepText.note}</Body>}
        {isShared && <Body>Friends see this walk, without its start and end.</Body>}
        <Row>
          {isShared ? (
            <Button label="Stop sharing" kind="plain" onPress={() => void stopSharing()} />
          ) : (
            <Button
              label="Share with friends"
              onPress={() => router.push({ pathname: '/share/[id]', params: { id: String(id) } })}
            />
          )}
        </Row>
        <Row>
          <Button label="Delete walk" kind="danger" onPress={remove} />
        </Row>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  map: { flex: 3 },
  scroll: { flex: 2 },
  noRoute: { flex: 1, justifyContent: 'center', padding: 24 },
  details: { padding: 16, gap: 16 },
});
