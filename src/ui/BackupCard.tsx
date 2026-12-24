import { useState } from 'react';
import { Alert } from 'react-native';

import { restoreBackup, saveBackup } from '@/backup/backup';
import { BackupError, type BackupProblem } from '@/backup/backupFile';
import type { BackupState } from '@/storage/types';

import { Body, Button, Card, Row } from './components';
import { useOnShow, useSession } from './hooks';
import { useServices } from './ServicesProvider';

const PROBLEMS: Record<BackupProblem, string> = {
  foreign: 'This is not an AIBO backup. Choose a file whose name starts with “aibo-backup”.',
  damaged: 'This backup is damaged or incomplete. Nothing was changed. Try to download or copy the file again.',
  newer: 'This backup was made by a newer version of AIBO. Update the app first.',
};

export const countActivities = (count: number) => `${count} ${count === 1 ? 'activity' : 'activities'}`;
export const describeMissing = (count: number) => `${countActivities(count)} ${count === 1 ? 'is' : 'are'} in no backup yet.`;

/** Saves everything in a file, and brings it back. */
export function BackupCard() {
  const { repository, files } = useServices();
  const { phase } = useSession();
  const [state, setState] = useState<BackupState | null>(null);
  const [busy, setBusy] = useState<'save' | 'restore' | null>(null);
  const load = async () => setState(await repository.getBackupState());
  useOnShow(load);

  const run = (what: 'save' | 'restore', work: () => Promise<void>) => {
    setBusy(what);
    work()
      .catch((error: unknown) => {
        console.warn('Backup failed', error);
        const title = what === 'save' ? 'Not saved' : 'Not restored';
        Alert.alert(title, 'Nothing was changed. Check that your phone has free storage, and try again.');
      })
      .finally(() => setBusy(null));
  };

  const save = async () => {
    const saved = await saveBackup({ repository, files });
    if (saved.length === 0) return Alert.alert('Nothing to save', 'Record an activity first.');
    // Android does not tell the app what became of the file.
    Alert.alert('Did you save the file?', 'If so, AIBO will only remind you about new activities.', [
      { text: 'No', style: 'cancel' },
      { text: 'Yes', onPress: () => run('save', async () => repository.markBackedUp(saved).then(load)) },
    ]);
  };
  const confirmSave = () =>
    Alert.alert(
      'Save a backup?',
      'The file contains everything: all exact routes, also where you live, times, steps, names and notes. It is not encrypted. Save it where only you have access, for example in your own Google Drive, and never send it to anyone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', onPress: () => run('save', save) },
      ],
    );

  const restore = async () => {
    const text = await files.open();
    if (text === null) return;
    try {
      const { added, known } = await restoreBackup(repository, text);
      const here =
        known === 0 ? '' : added === 0 ? ` All ${countActivities(known)} were already here.` : ` ${known} were already here.`;
      Alert.alert(
        'Backup restored',
        added === 0 ? `Nothing was added.${here}` : `${countActivities(added)} ${added === 1 ? 'was' : 'were'} added.${here}`,
      );
      await load();
    } catch (error) {
      if (!(error instanceof BackupError)) throw error;
      Alert.alert('Not restored', PROBLEMS[error.kind]);
    }
  };

  const blocked = busy !== null || phase !== 'idle';
  return (
    <Card title="Backup">
      <Body>
        Your activities are only on this phone. With a backup file you can bring them back, also on a new phone.
      </Body>
      {state && state.total > 0 && (
        <Body>{state.missing > 0 ? describeMissing(state.missing) : 'All your activities are in a backup.'}</Body>
      )}
      <Row>
        <Button label={busy === 'save' ? 'Saving…' : 'Save backup'} disabled={blocked} onPress={confirmSave} />
        <Button
          label={busy === 'restore' ? 'Restoring…' : 'Restore backup'}
          kind="plain"
          disabled={blocked}
          onPress={() => run('restore', restore)}
        />
      </Row>
      <Body>
        {phase === 'idle'
          ? 'Restoring adds what is missing. It never changes activities that are already here.'
          : 'Finish or discard your current activity first.'}
      </Body>
    </Card>
  );
}
