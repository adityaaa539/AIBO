import { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet } from 'react-native';

import type { StepAccess } from '@/steps/types';
import { Body, Button, Card, Row } from '@/ui/components';
import { useOnShow, useSession } from '@/ui/hooks';
import { confirmDelete, STEP_ACCESS_NOTES } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';

export default function SettingsScreen() {
  const { repository, steps } = useServices();
  const { phase } = useSession();
  const [access, setAccess] = useState<StepAccess | null>(null);
  useOnShow(async () => setAccess(await steps.getAccess()));

  const connect = async () => {
    try {
      setAccess(await steps.requestAccess());
    } catch (error) {
      console.warn(error);
      Alert.alert('Health Connect did not open', 'Please try again.');
    }
  };
  const deleteAll = () =>
    confirmDelete(
      'Delete all walks?',
      'All routes, times and steps will be deleted from this phone. This cannot be undone.',
      repository.deleteAll,
    );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card title="Steps">
        <Body>
          {access === 'granted'
            ? 'Connected to Health Connect. Steps appear a few minutes after a walk.'
            : access === 'not-granted'
              ? 'Connect before your first walk. Some phones only start counting once an app is connected. AIBO can only read steps, nothing else.'
              : access && STEP_ACCESS_NOTES[access]}
        </Body>
        {access === 'not-granted' && (
          <Row>
            <Button label="Connect Health Connect" onPress={() => void connect()} />
          </Row>
        )}
        {(access === 'granted' || access === 'not-granted') && (
          <Row>
            <Button label="Open Health Connect" kind="plain" onPress={steps.openSettings} />
          </Row>
        )}
      </Card>

      <Card title="If a recording has gaps">
        <Body>
          Some phones stop apps to save battery. In the app settings, set battery use to
          “Unrestricted”.
        </Body>
        <Row>
          <Button label="Open app settings" kind="plain" onPress={() => void Linking.openSettings()} />
        </Row>
      </Card>

      <Card title="Privacy">
        <Body>
          Your walks and steps stay on this phone and are not backed up. To draw the map, the app
          asks OpenFreeMap for the area you are looking at. When you search for loops, your start
          point is sent, rounded to about 100 m.
        </Body>
        <Row>
          <Button
            label="Delete all walks"
            kind="danger"
            disabled={phase !== 'idle'}
            onPress={deleteAll}
          />
        </Row>
        {phase !== 'idle' && <Body>Finish or discard your current walk first.</Body>}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, gap: 16 } });
