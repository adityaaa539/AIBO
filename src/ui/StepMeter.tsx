import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { loadTodaySteps } from '@/steps/todaySteps';
import type { StepResult } from '@/steps/types';

import { Body } from './components';
import { useOnShow, useStepMeter } from './hooks';
import { describeLiveSteps, describeTodaySteps } from './messages';
import { useServices } from './ServicesProvider';
import { useTheme } from './theme';

/** Before a walk: today's steps. During a walk: the steps of this walk, live. */
export function StepMeter({ walking }: { walking: boolean }) {
  const { steps: source } = useServices();
  const live = useStepMeter();
  const [today, setToday] = useState<StepResult | null>(null);
  useOnShow(async () => setToday(await loadTodaySteps(source)));

  const { count, note } = walking ? describeLiveSteps(live) : describeTodaySteps(today);
  return (
    <View style={styles.meter}>
      <Reading count={count} label={walking ? 'steps this walk' : 'steps today'} />
      {note && <Body>{note}</Body>}
    </View>
  );
}

function Reading({ count, label }: { count: number | null; label: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={count === null ? `No number for ${label}` : `${count} ${label}`}
      style={styles.reading}
    >
      <Text style={[styles.count, { color: theme.primary }]}>{count ?? '–'}</Text>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  meter: { gap: 2 },
  reading: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  count: { fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  label: { fontSize: 17, fontWeight: '600' },
});
