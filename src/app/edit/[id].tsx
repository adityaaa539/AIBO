import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';

import { NAME_LIMIT, NOTES_LIMIT, tidyDescription } from '@/domain/description';
import { Body, Button, Card, Field, LoadProblem, Row } from '@/ui/components';
import { useLoadOnShow } from '@/ui/hooks';
import { useServices } from '@/ui/ServicesProvider';
import { space } from '@/ui/theme';

/** Name and notes of a saved activity. */
export default function EditScreen() {
  const { repository } = useServices();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [typed, setTyped] = useState<{ name: string; notes: string } | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  const { failed, retry } = useLoadOnShow(async () => {
    // Coming back to the app must not replace what was typed.
    if (typed) return;
    const walk = await repository.get(id);
    setMissing(walk === null);
    if (walk) setTyped({ name: walk.name ?? '', notes: walk.notes ?? '' });
  });

  const save = async () => {
    if (!typed) return;
    setBusy(true);
    try {
      await repository.describe(id, tidyDescription(typed.name, typed.notes));
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/walk/[id]', params: { id: String(id) } });
    } catch (error) {
      console.warn('Name and notes were not saved', error);
      Alert.alert('Not saved', 'Check that your phone has free storage, and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {missing && <Body>This activity no longer exists.</Body>}
      {failed && <LoadProblem what="This activity" onRetry={retry} />}
      {typed && (
        <>
          <Card>
            <Field
              label="Name (optional)"
              value={typed.name}
              limit={NAME_LIMIT}
              onChangeText={(name) => setTyped({ ...typed, name })}
            />
            <Field
              label="Notes (optional)"
              value={typed.notes}
              limit={NOTES_LIMIT}
              lines={6}
              onChangeText={(notes) => setTyped({ ...typed, notes })}
            />
            <Body>Only you see the name and the notes. They stay on this phone, unless you export them.</Body>
          </Card>
          <Row>
            <Button label="Save" disabled={busy} onPress={() => void save()} />
          </Row>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: space.large, gap: space.medium } });
