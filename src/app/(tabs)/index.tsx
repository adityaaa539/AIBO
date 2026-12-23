import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { activeDurationMs, formatDistance, formatDuration, formatPace, paceSecondsPerKm } from '@/domain/metrics';
import { computeTrack } from '@/domain/track';
import type { Segment } from '@/domain/types';
import { MapView } from '@/map/MapView';
import type { RecorderProblem } from '@/recording/types';
import { Body, Button, Card, Row, Stat } from '@/ui/components';
import { useChosenLoop, useNow, useOnShow, useSession } from '@/ui/hooks';
import { confirmDelete, showLocationProblem } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';
import { StepMeter } from '@/ui/StepMeter';

const NO_SEGMENTS: Segment[] = [];

export default function RecordScreen() {
  const { session, recorder, chosenLoop } = useServices();
  const loop = useChosenLoop();
  const { phase, walk } = useSession();
  const [locationAllowed, setLocationAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = useNow(phase === 'recording');

  const checkLocation = async () => setLocationAllowed(await recorder.isAllowed());
  useOnShow(checkLocation);

  const loopLines = useMemo(() => (loop ? [loop.line] : undefined), [loop]);
  const segments = walk?.segments ?? NO_SEGMENTS;
  const { distanceMeters, lines } = useMemo(() => computeTrack(segments), [segments]);
  const lastSegment = segments.at(-1);
  // While interrupted, time stops at the last point that was recorded.
  const until =
    phase === 'interrupted' ? (lastSegment?.points.at(-1)?.time ?? lastSegment?.startedAt ?? 0) : now;
  const duration = activeDurationMs(segments, until);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.warn(error);
      Alert.alert('Something went wrong', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const begin = (action: () => Promise<RecorderProblem | null>) =>
    run(async () => {
      const problem = await action();
      await checkLocation();
      if (problem) showLocationProblem(problem);
    });
  const finish = () =>
    run(async () => {
      const id = await session.finish();
      chosenLoop.set(null);
      if (id !== null) router.push({ pathname: '/walk/[id]', params: { id: String(id) } });
    });
  const discard = () =>
    confirmDelete('Discard this walk?', 'Its route will be deleted from this phone.', session.discard);

  return (
    <View style={styles.screen}>
      <View style={styles.map}>
        {locationAllowed ? (
          <MapView lines={lines} loops={loopLines} view="follow-user" />
        ) : (
          <View style={styles.intro}>
            <Card title="Record a walk">
              <Body>
                AIBO uses your location to draw your route, also while the screen is off. Your route
                stays on this phone.
              </Body>
            </Card>
          </View>
        )}
      </View>

      <View style={styles.panel}>
        {phase === 'interrupted' && (
          <Card title="Your walk was interrupted">
            <Body>
              The app was closed while recording. Everything up to then is saved. The missing part is
              left out.
            </Body>
          </Card>
        )}
        {loop && (
          <View style={styles.loop}>
            <Body>{`Following a ${formatDistance(loop.distanceMeters)} loop (blue line)`}</Body>
            <Row>
              <Button label="Remove loop" kind="plain" onPress={() => chosenLoop.set(null)} />
            </Row>
          </View>
        )}
        {phase !== 'loading' && <StepMeter walking={walk !== null} />}
        {walk && (
          <Row>
            <Stat label="Distance" value={formatDistance(distanceMeters)} />
            <Stat label={phase === 'paused' ? 'Time (paused)' : 'Time'} value={formatDuration(duration)} />
            <Stat label="Pace" value={formatPace(paceSecondsPerKm(distanceMeters, duration))} />
          </Row>
        )}

        {phase === 'idle' && (
          <Row>
            <Button label="Start" disabled={busy} onPress={() => void begin(session.start)} />
          </Row>
        )}
        {phase === 'recording' && (
          <Row>
            <Button label="Pause" kind="plain" disabled={busy} onPress={() => void run(session.pause)} />
            <Button label="Stop" disabled={busy} onPress={() => void finish()} />
          </Row>
        )}
        {(phase === 'paused' || phase === 'interrupted') && (
          <>
            <Row>
              <Button label="Resume" kind="plain" disabled={busy} onPress={() => void begin(session.resume)} />
              <Button label="Finish" disabled={busy} onPress={() => void finish()} />
            </Row>
            <Row>
              <Button label="Discard" kind="danger" disabled={busy} onPress={discard} />
            </Row>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  map: { flex: 1 },
  intro: { flex: 1, justifyContent: 'center', padding: 16 },
  panel: { padding: 16, gap: 14 },
  loop: { gap: 8 },
});
