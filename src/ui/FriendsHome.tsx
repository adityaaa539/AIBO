import { useState } from 'react';
import { Alert, Share, StyleSheet, Text } from 'react-native';

import { listSports } from '@/domain/sports';
import { attempt } from '@/social/attempt';
import type { Person, SharedWalkSummary, SocialProblem, WeekEntry } from '@/social/types';
import { weekDistance } from '@/social/week';

import { Body, Button, Card, Field, Heading, Row } from './components';
import { useOnShow } from './hooks';
import { Leaderboard } from './Leaderboard';
import { ACCOUNT_PROBLEMS } from './messages';
import { useServices } from './ServicesProvider';
import { SharedWalkItem } from './SharedWalkItem';
import { useTheme } from './theme';

/** ABCDEFGHJK is easier to read out as ABCDE-FGHJK. */
const readable = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

interface Social {
  friends: Person[];
  blocked: Person[];
  walks: SharedWalkSummary[];
  joined: boolean;
  entries: WeekEntry[];
}

/** Leaderboard, shared activities and friends. For a signed-in person. */
export function FriendsHome({ userId }: { userId: string }) {
  const theme = useTheme();
  const { friends: backend, sharing, repository } = useServices();
  const [social, setSocial] = useState<Social | null>(null);
  const [problem, setProblem] = useState<SocialProblem | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const myWeek = async () => weekDistance(await repository.listFinished());
  const join = async () => {
    const { week, distanceMeters } = await myWeek();
    await sharing.saveWeek(userId, week, distanceMeters);
  };

  const load = async () =>
    setProblem(
      await attempt(async () => {
        const mine = await myWeek();
        const [people, walks, firstBoard] = await Promise.all([
          backend.listPeople(userId),
          sharing.listSharedWalks(),
          sharing.readWeek(userId, mine.week),
        ]);
        let board = firstBoard;
        const known = board.entries.find(({ personId }) => personId === userId);
        // Only someone who joined sends their distance.
        if (board.joined && known?.distanceMeters !== mine.distanceMeters) {
          await sharing.saveWeek(userId, mine.week, mine.distanceMeters);
          board = await sharing.readWeek(userId, mine.week);
        }
        setSocial({ ...people, walks, ...board });
      }),
    );
  useOnShow(load);

  const nameOf = (id: string) =>
    id === userId ? 'You' : (social?.friends.find((friend) => friend.id === id)?.name ?? 'Friend');

  const run = async (title: string, action: () => Promise<void>) => {
    setBusy(true);
    const failure = await attempt(action);
    setBusy(false);
    if (failure) Alert.alert(title, ACCOUNT_PROBLEMS[failure]);
    else await load();
  };

  const choose = ({ id, name, username, sports }: Person) => {
    const about = [username && `@${username}`, listSports(sports)].filter(Boolean).join(' · ');
    Alert.alert(
      name,
      `${about && `${about}\n\n`}After removing, neither of you sees what the other shared. Blocking also stops new invites between you.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', onPress: () => void run('Not removed', () => backend.removeFriend(userId, id)) },
        { text: 'Block', style: 'destructive', onPress: () => void run('Not blocked', () => backend.block(id)) },
      ],
    );
  };

  return (
    <>
      {problem && (
        <Card title="Friends could not be loaded">
          <Body>{ACCOUNT_PROBLEMS[problem]}</Body>
          <Row>
            <Button label="Try again" onPress={() => void load()} />
          </Row>
        </Card>
      )}

      {social && (
        <Leaderboard
          joined={social.joined}
          entries={social.entries}
          nameOf={nameOf}
          busy={busy}
          onJoin={() => void run('Not joined', join)}
          onLeave={() => void run('Not left', () => sharing.leaveLeaderboard(userId))}
        />
      )}

      {social?.walks.length === 0 && (
        <Card title="Shared activities">
          <Body>Nothing shared yet. Open one of your activities to share it.</Body>
        </Card>
      )}
      {social && social.walks.length > 0 && <Heading>Shared activities</Heading>}
      {social?.walks.map((walk) => (
        <SharedWalkItem key={walk.id} walk={walk} by={nameOf(walk.ownerId)} />
      ))}

      <Card title="Friends">
        {!problem && social?.friends.length === 0 && (
          <Body>No friends yet. Send someone a code, or enter theirs.</Body>
        )}
        {social?.friends.map((person) => (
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
                  message: `Join me on AIBO. Open Friends in the app and enter this code: ${readable(invite)}`,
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

      {social && social.blocked.length > 0 && (
        <Card title="Blocked">
          {social.blocked.map(({ id, name }) => (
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
