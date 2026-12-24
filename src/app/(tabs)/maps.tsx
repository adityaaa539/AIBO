import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatDistance } from '@/domain/metrics';
import type { Place } from '@/domain/types';
import { MapView } from '@/map/MapView';
import type { Suggestion, SuggestResult, TimeOfDay } from '@/suggest/types';
import { Body, Button, Chip, Heading, Row } from '@/ui/components';
import { useOnShow } from '@/ui/hooks';
import { showLocationProblem, SUGGEST_PROBLEMS } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';
import { radius, space, type, useTheme } from '@/ui/theme';

const SHORTEST_KM = 1;
const LONGEST_KM = 10;
const NO_LINES: Place[][] = [];

export default function MapsScreen() {
  const theme = useTheme();
  const { placeFinder, suggester, chosenLoop, recorder } = useServices();
  const [locationAllowed, setLocationAllowed] = useState(false);
  useOnShow(async () => setLocationAllowed(await recorder.isAllowed()));
  const [km, setKm] = useState(3);
  const [time, setTime] = useState<TimeOfDay>(() => (new Date().getHours() < 14 ? 'morning' : 'evening'));
  const [start, setStart] = useState<Place | null>(null);
  const [result, setResult] = useState<SuggestResult | null>(null);
  const [selected, setSelected] = useState(0);
  const [searches, setSearches] = useState(0);
  const [busy, setBusy] = useState(false);

  const ask = async (from: Place, timeOfDay: TimeOfDay) => {
    setResult(await suggester.suggest({ start: from, distanceMeters: km * 1000, timeOfDay }));
    setSelected(0);
    setSearches((count) => count + 1);
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.warn('Suggesting failed', error);
      Alert.alert('Something went wrong', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const find = () =>
    run(async () => {
      const found = await placeFinder.find();
      if ('problem' in found) return showLocationProblem(found.problem);
      setStart(found.place);
      await ask(found.place, time);
    });
  const changeTime = (next: TimeOfDay) => {
    setTime(next);
    if (start && result?.kind === 'loops') void run(() => ask(start, next));
  };
  const changeDistance = (next: number) => {
    setKm(next);
    setResult(null);
  };
  const walk = (loop: Suggestion) => {
    chosenLoop.set(loop);
    router.navigate('/record');
  };

  const loops = result?.kind === 'loops' ? result.loops : [];
  const current = loops[selected];

  return (
    <View style={styles.screen}>
      {current ? (
        <View style={styles.map}>
          {/* A new key makes the map show the new loops from the start. */}
          <MapView
            key={searches}
            view="whole-route"
            lines={[current.line]}
            loops={loops.map((loop) => loop.line)}
            bottomInset={radius.sheet}
          />
        </View>
      ) : (
        locationAllowed && (
          <View style={styles.map}>
            <MapView view="follow-user" lines={NO_LINES} bottomInset={radius.sheet} />
          </View>
        )
      )}
      <ScrollView
        style={[
          styles.sheet,
          { backgroundColor: theme.card },
          (current || locationAllowed) && styles.overMap,
        ]}
        contentContainerStyle={styles.content}
      >
        {!current && <Heading>Find a loop from where you are</Heading>}
        <View style={styles.distanceRow}>
          <Row>
            <Button
              label="Shorter"
              kind="plain"
              disabled={busy || km <= SHORTEST_KM}
              onPress={() => changeDistance(km - 1)}
            />
          </Row>
          <Text style={[type.number, { color: theme.text }]}>{`About ${km} km`}</Text>
          <Row>
            <Button
              label="Longer"
              kind="plain"
              disabled={busy || km >= LONGEST_KM}
              onPress={() => changeDistance(km + 1)}
            />
          </Row>
        </View>
        <Row>
          <Chip
            label="Morning"
            selected={time === 'morning'}
            disabled={busy}
            onPress={() => changeTime('morning')}
          />
          <Chip
            label="Evening"
            selected={time === 'evening'}
            disabled={busy}
            onPress={() => changeTime('evening')}
          />
        </Row>

        {loops.map((loop, index) => (
          <LoopCard
            key={index}
            loop={loop}
            selected={index === selected}
            onPress={() => setSelected(index)}
          />
        ))}
        {current && (
          <>
            <Row>
              <Button label="Walk this loop" onPress={() => walk(current)} />
            </Row>
            <Body>
              Facts come from OpenStreetMap and can be wrong or out of date. Judge the way yourself.
            </Body>
          </>
        )}

        {result?.kind === 'problem' && <Body>{SUGGEST_PROBLEMS[result.problem]}</Body>}
        {busy && <ActivityIndicator color={theme.primary} />}
        {!current && (
          <>
            <Row>
              <Button label="Find loops" disabled={busy} onPress={() => void find()} />
            </Row>
            <Body>
                {'What is sent: your start point, rounded to about 100 m, and the distance go to AIBO’s server. ' +
                  'It asks openrouteservice (HeiGIT) for loops. AIBO sends no name and does not store ' +
                  'the place. A loop can start up to about 80 m from you.'}
            </Body>
          </>
        )}
      </ScrollView>
    </View>
  );
}

interface LoopCardProps {
  loop: Suggestion;
  selected: boolean;
  onPress: () => void;
}

function LoopCard({ loop, selected, onPress }: LoopCardProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.loop,
        { backgroundColor: theme.raised, borderColor: selected ? theme.primary : theme.raised },
      ]}
    >
      <Text style={[styles.loopDistance, { color: theme.text }]}>
        {formatDistance(loop.distanceMeters)}
      </Text>
      {loop.reasons.map((reason) => (
        <Text key={reason} style={{ color: theme.muted }}>
          {reason}
        </Text>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  map: { flex: 2 },
  sheet: { flex: 3 },
  overMap: { marginTop: -radius.sheet, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  content: { padding: space.large, paddingTop: space.huge, gap: space.medium },
  distanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  loop: { gap: 2, padding: 14, borderRadius: radius.small, borderWidth: 2 },
  loopDistance: { fontSize: 20, fontWeight: '700' },
});
