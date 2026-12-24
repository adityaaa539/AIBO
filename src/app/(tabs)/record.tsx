import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { activeDurationMs, describePace, formatClimb, formatDistance, formatDuration, paceSecondsPerKm } from '@/domain/metrics';
import { isOnFoot, SPORT_NAMES, SPORTS, type Sport } from '@/domain/sports';
import { currentPace, type Track } from '@/domain/track';
import { MapView } from '@/map/MapView';
import type { RecorderProblem } from '@/recording/types';
import { Body, Button, Card, Chip, Row, Stat } from '@/ui/components';
import { useChosenLoop, useGps, useNow, useOnShow, useSession } from '@/ui/hooks';
import { confirmDelete, showLocationProblem } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';
import { GpsMeter } from '@/ui/GpsMeter';
import { StepMeter } from '@/ui/StepMeter';
import { radius, space, useTheme } from '@/ui/theme';

const NO_TRACK: Track = { distanceMeters: 0, lines: [], climbMeters: null, recent: [] };

export default function RecordScreen() {
  const { session, recorder, chosenLoop, repository, account } = useServices();
  const theme = useTheme();
  const loop = useChosenLoop();
  const { phase, walk, track } = useSession();
  const [locationAllowed, setLocationAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = useNow(phase === 'recording');
  const gps = useGps();

  const checkLocation = async () => setLocationAllowed(await recorder.isAllowed());
  useOnShow(checkLocation);

  const [sports, setSports] = useState<readonly Sport[]>(SPORTS);
  const [chosen, setChosen] = useState<Sport | null>(null);
  useOnShow(async () => {
    const state = account.getState();
    const preferred = state.kind === 'ready' ? state.sports : [];
    setSports([...preferred, ...SPORTS.filter((sport) => !preferred.includes(sport))]);
    const [latest] = await repository.listFinished();
    setChosen((current) => current ?? latest?.sport ?? preferred[0] ?? null);
  });
  const sport = walk?.sport ?? chosen ?? 'walk';

  const loopLines = useMemo(() => (loop ? [loop.line] : undefined), [loop]);
  const segments = walk?.segments ?? [];
  const { distanceMeters, lines, climbMeters } = track ?? NO_TRACK;
  const lastSegment = segments.at(-1);
  // While interrupted, time stops at the last point that was recorded.
  const until =
    phase === 'interrupted' ? (lastSegment?.points.at(-1)?.time ?? lastSegment?.startedAt ?? 0) : now;
  const duration = activeDurationMs(segments, until);
  // Without fresh and accurate readings, the last known pace would be a guess.
  const current = describePace(sport, track && gps === 'good' ? currentPace(track) : null);
  const average = describePace(sport, paceSecondsPerKm(distanceMeters, duration));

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
    confirmDelete(`Discard this ${sport}?`, 'Its route will be deleted from this phone.', session.discard);

  return (
    <View style={styles.screen}>
      <View style={styles.map}>
        {locationAllowed ? (
          <MapView lines={lines} loops={loopLines} view="follow-user" bottomInset={radius.sheet} />
        ) : (
          <View style={styles.intro}>
            <Card title="Record an activity">
              <Body>
                AIBO uses your location to draw your route, also while the screen is off. Your route
                stays on this phone.
              </Body>
            </Card>
          </View>
        )}
      </View>

      <View style={[styles.panel, { backgroundColor: theme.card }]}>
        {/* Scrolls on a small phone, so that the buttons below always stay in reach. */}
        <ScrollView style={styles.numbers} contentContainerStyle={styles.numbersContent}>
          {phase === 'interrupted' && (
            <Card title={`Your ${sport} was interrupted`}>
              <Body>
                The app was closed while recording. Everything up to then is saved. The missing part is
                left out.
              </Body>
            </Card>
          )}
          {loop && (
            <View style={styles.loop}>
              <Body>{`Following a ${formatDistance(loop.distanceMeters)} loop (light blue line)`}</Body>
              <Row>
                <Button label="Remove loop" kind="plain" onPress={() => chosenLoop.set(null)} />
              </Row>
            </View>
          )}
          {gps && <GpsMeter status={gps} />}
          {walk && (
            <>
              <Row>
                <Stat hero label="Distance" value={formatDistance(distanceMeters)} />
              </Row>
              <Row>
                <Stat even label={phase === 'paused' ? 'Time (paused)' : 'Time'} value={formatDuration(duration)} />
                <Stat even label={`${current.label} now`} value={current.value} />
              </Row>
              <Row>
                <Stat even label={`Average ${average.label.toLowerCase()}`} value={average.value} />
                <Stat even label="Climb, about" value={formatClimb(climbMeters)} />
              </Row>
            </>
          )}
          {(!walk || isOnFoot(sport)) && <StepMeter during={walk && sport} />}
        </ScrollView>

        {phase === 'idle' && (
          <>
            <View style={styles.sports}>
              {sports.map((option) => (
                <Chip
                  key={option}
                  compact
                  label={SPORT_NAMES[option]}
                  selected={option === sport}
                  onPress={() => setChosen(option)}
                />
              ))}
            </View>
            <Row>
              <Button large label="Start" disabled={busy} onPress={() => void begin(() => session.start(sport))} />
            </Row>
          </>
        )}
        {phase === 'recording' && (
          <Row>
            <Button large label="Pause" kind="plain" disabled={busy} onPress={() => void run(session.pause)} />
            <Button large label="Stop" disabled={busy} onPress={() => void finish()} />
          </Row>
        )}
        {(phase === 'paused' || phase === 'interrupted') && (
          <>
            <Row>
              <Button large label="Resume" kind="plain" disabled={busy} onPress={() => void begin(session.resume)} />
              <Button large label="Finish" disabled={busy} onPress={() => void finish()} />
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
  intro: { flex: 1, justifyContent: 'center', padding: space.large },
  panel: {
    maxHeight: '85%',
    gap: space.medium,
    padding: space.large,
    paddingTop: space.huge,
    marginTop: -radius.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  numbers: { flexGrow: 0, flexShrink: 1 },
  numbersContent: { gap: space.medium },
  loop: { gap: space.small },
  sports: { flexDirection: 'row', flexWrap: 'wrap', gap: space.small },
});
