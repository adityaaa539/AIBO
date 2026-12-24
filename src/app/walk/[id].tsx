import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { chartSamples, readAlong, splitsOf } from '@/domain/along';
import { titleOf } from '@/domain/description';
import { activeDurationMs, describePace, formatClimb, formatDistance, formatDuration, paceSecondsPerKm } from '@/domain/metrics';
import { isOnFoot } from '@/domain/sports';
import { computeTrack } from '@/domain/track';
import { exportActivities } from '@/export/exportActivities';
import { MapView } from '@/map/MapView';
import type { StepResult } from '@/steps/types';
import { loadWalkSteps } from '@/steps/walkSteps';
import type { Walk } from '@/storage/types';
import { attempt } from '@/social/attempt';
import { AlongCharts } from '@/ui/AlongCharts';
import { Body, Button, LoadProblem, Row, Stat } from '@/ui/components';
import { formatWhen } from '@/ui/dates';
import { deleteWithShared } from '@/ui/deleteShared';
import { useLoadOnShow } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS, confirmDelete, confirmExport, describeSteps } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';
import { Splits } from '@/ui/Splits';
import { radius, space, type, useTheme } from '@/ui/theme';

export default function WalkScreen() {
  const theme = useTheme();
  const { repository, steps: source, account, sharing, files } = useServices();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [missing, setMissing] = useState(false);
  const [steps, setSteps] = useState<StepResult | null>(null);
  const [shared, setShared] = useState<'checking' | 'no' | 'yes' | 'unknown'>('checking');

  const { failed, retry } = useLoadOnShow(async () => {
    const loaded = await repository.get(id);
    setWalk(loaded);
    setMissing(loaded === null);
    if (loaded && loaded.endedAt !== null && isOnFoot(loaded.sport)) {
      const finished = { ...loaded, endedAt: loaded.endedAt };
      setSteps(await loadWalkSteps(finished, { source, save: repository.saveSteps }));
    }
    const shareId = loaded?.shareId;
    if (!shareId) return setShared('no');
    // Only the server knows whether friends still see it. Never offer sharing while that is open.
    if (account.getState().kind !== 'ready') await account.refresh();
    if (account.getState().kind !== 'ready') return setShared('unknown');
    const problem = await attempt(async () =>
      setShared((await sharing.getSharedWalk(shareId)) === null ? 'no' : 'yes'),
    );
    if (problem) setShared('unknown');
  });

  const track = useMemo(() => walk && computeTrack(walk), [walk]);
  const details = useMemo(() => {
    if (!walk) return null;
    const along = readAlong({ ...walk, endedAt: walk.endedAt ?? walk.startedAt });
    return { splits: splitsOf(along), ...chartSamples(along) };
  }, [walk]);
  const [selected, setSelected] = useState<number | null>(null);
  if (!walk || !track || !details) {
    return missing ? (
      <View style={styles.details}>
        <Body>This activity no longer exists.</Body>
      </View>
    ) : failed ? (
      <View style={styles.details}>
        <LoadProblem what="This activity" onRetry={retry} />
      </View>
    ) : null;
  }

  const duration = activeDurationMs(walk.segments, walk.endedAt ?? walk.startedAt);
  const { splits, samples, windowMs } = details;
  const place = selected === null ? null : samples[selected]?.place;
  const stepText = steps && describeSteps(steps);
  const { shareId, sport } = walk;
  const average = describePace(sport, paceSecondsPerKm(track.distanceMeters, duration));
  const deleteHere = async () => {
    await files.clear();
    await repository.delete(id);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const remove = () => {
    if (!shareId) {
      return confirmDelete(`Delete this ${sport}?`, 'Its route will be deleted from this phone.', deleteHere);
    }
    if (account.getState().kind === 'signed-out') {
      return confirmDelete(
        `Delete this ${sport}?`,
        'Its route will be deleted from this phone. You shared it before. If friends should not see it any more, sign in first.',
        deleteHere,
      );
    }
    return confirmDelete(
      `Delete this ${sport}?`,
      'Its route will be deleted from this phone, and friends will no longer see it.',
      () => deleteWithShared(() => sharing.unshareWalk(shareId), deleteHere),
    );
  };
  const stopSharing = async () => {
    const problem = await attempt(() => sharing.unshareWalk(shareId!));
    if (problem) Alert.alert('Still shared', ACCOUNT_PROBLEMS[problem]);
    else setShared('no');
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: titleOf(walk) }} />
      <View style={styles.map}>
        {track.lines.length > 0 ? (
          <MapView lines={track.lines} view="whole-route" marker={place} bottomInset={radius.sheet} />
        ) : (
          <View style={styles.noRoute}>
            <Body>No route to show. The phone did not get an accurate location.</Body>
          </View>
        )}
      </View>
      <ScrollView style={[styles.sheet, { backgroundColor: theme.card }]} contentContainerStyle={styles.details}>
        <Body>{formatWhen(walk.startedAt)}</Body>
        <Row>
          <Stat hero label="Distance" value={formatDistance(track.distanceMeters)} />
        </Row>
        <Row>
          <Stat even label="Time" value={formatDuration(duration)} />
          <Stat even label={`Average ${average.label.toLowerCase()}`} value={average.value} />
        </Row>
        <Row>
          <Stat even label="Climb, about" value={formatClimb(track.climbMeters)} />
          {isOnFoot(sport) && <Stat even label="Steps" value={stepText?.value ?? '–'} />}
        </Row>
        {stepText && <Body>{stepText.note}</Body>}
        {walk.notes && <Text style={[type.body, { color: theme.text }]}>{walk.notes}</Text>}
        <Splits sport={sport} splits={splits} />
        {samples.length > 1 && (
          <AlongCharts {...{ sport, samples, windowMs, selected }} onSelect={setSelected} />
        )}
        {shared === 'yes' && <Body>Friends see this, without its start and end.</Body>}
        {shared === 'unknown' && (
          <Body>
            Friends may still see this. AIBO could not check. You need to be signed in and online.
          </Body>
        )}
        <Row>
          {shared === 'yes' && (
            <Button label="Stop sharing" kind="plain" onPress={() => void stopSharing()} />
          )}
          {shared === 'unknown' && <Button label="Check again" kind="plain" onPress={retry} />}
          {shared === 'no' && (
            <Button
              label="Share with friends"
              onPress={() => router.push({ pathname: '/share/[id]', params: { id: String(id) } })}
            />
          )}
        </Row>
        <Row>
          <Button
            label="Name and notes"
            kind="plain"
            onPress={() => router.push({ pathname: '/edit/[id]', params: { id: String(id) } })}
          />
        </Row>
        <Row>
          <Button
            label="Export GPX file"
            kind="plain"
            onPress={() => confirmExport(`this ${sport}`, () => exportActivities({ repository, sharer: files }, id))}
          />
        </Row>
        <Row>
          <Button label={`Delete ${sport}`} kind="danger" onPress={remove} />
        </Row>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  map: { flex: 2 },
  sheet: {
    flex: 3,
    marginTop: -radius.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  noRoute: { flex: 1, justifyContent: 'center', padding: 24 },
  details: { padding: space.large, paddingTop: space.huge, gap: space.large },
});
