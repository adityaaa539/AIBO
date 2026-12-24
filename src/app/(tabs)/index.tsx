import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { formatDistance, formatDuration } from '@/domain/metrics';
import { tracePath } from '@/domain/trace';
import { computeTrack } from '@/domain/track';
import { weeklyTotals } from '@/domain/weeks';
import type { WalkSummary } from '@/storage/types';
import { ActivityItem, TRACE_SIZE } from '@/ui/ActivityItem';
import { Body, Button, Card, Heading, LoadProblem, Row, Stat } from '@/ui/components';
import { useLoadOnShow, useSession } from '@/ui/hooks';
import { useServices } from '@/ui/ServicesProvider';
import { StepMeter } from '@/ui/StepMeter';
import { space } from '@/ui/theme';

const RECENT = 5;

const UNFINISHED = {
  recording: ['Recording a walk', 'Your route is being saved, also while you look around here.'],
  paused: ['Your walk is paused', 'Resume or finish it when you are ready.'],
  interrupted: ['Your walk was interrupted', 'Everything up to then is saved. You can resume or finish it.'],
} as const;

export default function HomeScreen() {
  const { repository } = useServices();
  const { phase } = useSession();
  const [walks, setWalks] = useState<WalkSummary[] | null>(null);
  const [now, setNow] = useState(Date.now);
  const [traces, setTraces] = useState<Record<number, string>>({});

  const { failed, retry } = useLoadOnShow(async () => {
    const finished = await repository.listFinished();
    setNow(Date.now());
    setWalks(finished);
    const drawn: Record<number, string> = {};
    for (const { id } of finished.slice(0, RECENT)) {
      const walk = await repository.get(id);
      if (walk) drawn[id] = tracePath(computeTrack(walk.segments).lines, TRACE_SIZE, 12);
    }
    setTraces(drawn);
  });

  const unfinished = phase === 'loading' || phase === 'idle' ? null : UNFINISHED[phase];
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {unfinished && (
        <Card title={unfinished[0]}>
          <Body>{unfinished[1]}</Body>
          <Row>
            <Button label="Open recording" onPress={() => router.navigate('/record')} />
          </Row>
        </Card>
      )}
      {failed && <LoadProblem what="Your walks" onRetry={retry} />}
      {!failed && walks && walks.length > 0 && <ThisWeek walks={walks} now={now} />}
      <Card>
        <StepMeter walking={false} />
      </Card>
      {!failed && walks?.length === 0 && !unfinished && (
        <Card title="Nothing recorded yet">
          <Body>Record a walk and its route, distance and pace appear here. It stays on this phone.</Body>
          <Row>
            <Button label="Record your first walk" onPress={() => router.navigate('/record')} />
          </Row>
        </Card>
      )}
      {!failed && walks && walks.length > 0 && (
        <>
          <Heading>Recent walks</Heading>
          {walks.slice(0, RECENT).map((walk) => (
            <ActivityItem key={walk.id} walk={walk} trace={traces[walk.id]} />
          ))}
        </>
      )}
    </ScrollView>
  );
}

function ThisWeek({ walks, now }: { walks: WalkSummary[]; now: number }) {
  const [week] = weeklyTotals(walks, now, 1);
  const distance = formatDistance(week.distanceMeters);
  const time = formatDuration(week.durationMs);
  const count = `${week.count} ${week.count === 1 ? 'walk' : 'walks'}`;
  return (
    <Link href="/you" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`This week: ${distance}, ${time}, ${count}`}>
        <Card title="This week">
          <Row>
            <Stat label="Distance" value={distance} />
            <Stat label="Time" value={time} />
            <Stat label="Walks" value={String(week.count)} />
          </Row>
        </Card>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({ content: { padding: space.large, gap: space.large } });
