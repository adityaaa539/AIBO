import { useState } from 'react';
import { Alert, Share, StyleSheet, Text } from 'react-native';

import { attempt } from '@/social/attempt';
import type { Person, SocialProblem } from '@/social/types';

import { Body, Button, Card, Field, Row } from './components';
import { useOnShow } from './hooks';
import { ACCOUNT_PROBLEMS } from './messages';
import { useServices } from './ServicesProvider';
import { useTheme } from './theme';

/** ABCDEFGHJK is easier to read out as ABCDE-FGHJK. */
const readable = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

/** Inviting, adding, removing and blocking friends. For a signed-in person. */
export function FriendsList({ userId }: { userId: string }) {
  const theme = useTheme();
  const { friends: backend } = useServices();
  const [people, setPeople] = useState<{ friends: Person[]; blocked: Person[] } | null>(null);
  const [problem, setProblem] = useState<SocialProblem | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () =>
    setProblem(await attempt(async () => setPeople(await backend.listPeople(userId))));
  useOnShow(load);

  const run = async (title: string, action: () => Promise<void>) => {
    setBusy(true);
    const failure = await attempt(action);
    setBusy(false);
    if (failure) Alert.alert(title, ACCOUNT_PROBLEMS[failure]);
    else await load();
  };

  const choose = ({ id, name }: Person) =>
    Alert.alert(
      name,
      'After removing, neither of you sees what the other shared. Blocking also stops new invites between you.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', onPress: () => void run('Not removed', () => backend.removeFriend(userId, id)) },
        { text: 'Block', style: 'destructive', onPress: () => void run('Not blocked', () => backend.block(id)) },
      ],
    );

  return (
    <>
      <Card title="Friends">
        {problem && (
          <>
            <Body>{ACCOUNT_PROBLEMS[problem]}</Body>
            <Row>
              <Button label="Try again" onPress={() => void load()} />
            </Row>
          </>
        )}
        {!problem && people?.friends.length === 0 && (
          <Body>No friends yet. Send someone a code, or enter theirs.</Body>
        )}
        {people?.friends.map((person) => (
          <Row key={person.id}>
            <Button label={person.name} kind="plain" disabled={busy} onPress={() => choose(person)} />
          </Row>
        ))}
      </Card>

      <Card title="Invite a friend">
        {invite && (
          <Text selectable style={[styles.code, { color: theme.primary }]}>
            {readable(invite)}
          </Text>
        )}
        <Body>
          A code works once, for 7 days. Whoever enters it becomes your friend, so send it only to
          the person you mean. A new code replaces the old one.
        </Body>
        <Row>
          <Button
            label={invite ? 'New code' : 'Create invite code'}
            kind={invite ? 'plain' : 'primary'}
            disabled={busy}
            onPress={() => void run('No code created', async () => setInvite(await backend.createInvite()))}
          />
          {invite && (
            <Button
              label="Send code"
              onPress={() =>
                void Share.share({
                  message: `Walk with me on AIBO. Open Friends in the app and enter this code: ${readable(invite)}`,
                }).catch((error: unknown) => console.warn('Sharing did not open', error))
              }
            />
          )}
        </Row>
      </Card>

      <Card title="Add a friend">
        <Field label="Code from your friend" value={code} onChangeText={setCode} />
        <Row>
          <Button
            label="Add friend"
            disabled={busy || code.trim() === ''}
            onPress={() =>
              void run('Friend not added', async () => {
                await backend.acceptInvite(code);
                setCode('');
              })
            }
          />
        </Row>
      </Card>

      {people && people.blocked.length > 0 && (
        <Card title="Blocked">
          {people.blocked.map(({ id, name }) => (
            <Row key={id}>
              <Button
                label={`Unblock ${name}`}
                kind="plain"
                disabled={busy}
                onPress={() => void run('Not unblocked', () => backend.unblock(id))}
              />
            </Row>
          ))}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 28, fontWeight: '700', letterSpacing: 2, textAlign: 'center' },
});
