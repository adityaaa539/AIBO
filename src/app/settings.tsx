import { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet } from 'react-native';

import { exportActivities } from '@/export/exportActivities';
import type { StepAccess } from '@/steps/types';
import type { AccountState } from '@/social/account';
import { SocialError } from '@/social/types';
import { BackupCard } from '@/ui/BackupCard';
import { Body, Button, Card, Row } from '@/ui/components';
import { deleteWithShared } from '@/ui/deleteShared';
import { useAccount, useOnShow, useSession } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS, confirmDelete, confirmExport, STEP_ACCESS_NOTES } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';

const REMOVED_FOR_FRIENDS = 'Friends will no longer see what you shared.';
/** What happens to shared activities when all are deleted. */
const SHARED_NOTES: Record<AccountState['kind'], string> = {
  checking: 'If you are signed in, friends will no longer see what you shared.',
  'signed-out': 'If you shared something with friends, sign in first to remove them there too.',
  unnamed: REMOVED_FOR_FRIENDS,
  ready: REMOVED_FOR_FRIENDS,
  unreachable: REMOVED_FOR_FRIENDS,
};

export default function SettingsScreen() {
  const { repository, steps, account, sharing, files } = useServices();
  const accountState = useAccount();
  const isSignedIn = accountState.kind !== 'checking' && accountState.kind !== 'signed-out';
  const { phase } = useSession();
  const [access, setAccess] = useState<StepAccess | null>(null);
  useOnShow(async () => setAccess(await steps.getAccess()));
  useOnShow(account.refresh);

  const connect = async () => {
    try {
      setAccess(await steps.requestAccess());
    } catch (error) {
      console.warn(error);
      Alert.alert('Health Connect did not open', 'Please try again.');
    }
  };
  const unshareAll = async () => {
    // The sign-in may still be being checked, or the last check may have failed.
    if (account.getState().kind !== 'ready') await account.refresh();
    const state = account.getState();
    if (state.kind === 'unreachable') throw new SocialError(state.problem);
    if (state.kind === 'ready') await sharing.unshareAll(state.userId);
  };
  const deleteAll = () =>
    confirmDelete(
      'Delete all activities?',
      `All routes, times and steps will be deleted from this phone. Files you saved elsewhere stay. ${SHARED_NOTES[accountState.kind]} This cannot be undone.`,
      () =>
        deleteWithShared(unshareAll, async () => {
          await files.clear();
          await repository.deleteAll();
        }),
    );

  const signOut = async () => {
    const problem = await account.signOut();
    if (problem) Alert.alert('Not signed out', ACCOUNT_PROBLEMS[problem]);
  };
  const deleteAccount = () =>
    confirmDelete(
      'Delete your account?',
      'Your profile, friends and everything you shared will be deleted from the server. Activities on this phone stay. This cannot be undone.',
      async () => {
        const problem = await account.deleteAccount();
        if (problem) throw new Error(problem);
      },
    );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card title="Steps">
        <Body>
          {access === 'granted'
            ? 'Connected to Health Connect. Steps appear a few minutes after an activity on foot.'
            : access === 'not-granted'
              ? 'Connect before your first activity. Some phones only start counting once an app is connected. AIBO can only read steps, nothing else.'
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

      {isSignedIn && (
        <Card title="Account">
          <Body>
            {accountState.kind === 'ready'
              ? `Friends see you as ${accountState.name}.`
              : 'You are signed in with Google.'}
          </Body>
          <Row>
            <Button label="Sign out" kind="plain" onPress={() => void signOut()} />
            <Button label="Delete account" kind="danger" onPress={deleteAccount} />
          </Row>
        </Card>
      )}

      <BackupCard />

      <Card title="Other apps">
        <Body>
          Other fitness apps can open a GPX file with your activities. AIBO needs the backup file instead.
        </Body>
        <Row>
          <Button
            label="Export all activities"
            kind="plain"
            onPress={() =>
              confirmExport('all activities', () => exportActivities({ repository, sharer: files }, 'all'))
            }
          />
        </Row>
      </Card>

      <Card title="Privacy">
        <Body>
          Your activities and steps stay on this phone, unless you share, export or back them up. To draw the map, the app
          asks OpenFreeMap for the area you are looking at. When you search for loops, your start
          point is sent, rounded to about 100 m. With an account, friends see
          only what you share, without start and end, and your weekly distance on foot if you join.
        </Body>
        <Row>
          <Button
            label="Delete all activities"
            kind="danger"
            disabled={phase !== 'idle'}
            onPress={deleteAll}
          />
        </Row>
        {phase !== 'idle' && <Body>Finish or discard your current activity first.</Body>}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, gap: 16 } });
