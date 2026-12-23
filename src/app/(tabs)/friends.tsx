import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet } from 'react-native';

import { tidyName, type AccountProblem } from '@/social/account';
import { Body, Button, Card, Field, Row } from '@/ui/components';
import { FriendsList } from '@/ui/FriendsList';
import { useAccount, useOnShow } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';
import { useTheme } from '@/ui/theme';

export default function FriendsScreen() {
  const theme = useTheme();
  const { account } = useServices();
  const state = useAccount();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  useOnShow(account.refresh);

  const run = async (title: string, action: () => Promise<AccountProblem | null>) => {
    setBusy(true);
    const problem = await action();
    setBusy(false);
    if (problem) Alert.alert(title, ACCOUNT_PROBLEMS[problem]);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {state.kind === 'checking' && <ActivityIndicator color={theme.primary} />}

      {state.kind === 'signed-out' && (
        <Card title="Walk with friends">
          <Body>
            You only need an account for friends. Everything else works without one, and nothing is
            shared by itself.
          </Body>
          <Body>
            When you sign in, Google sends your email address, name and picture link to AIBO’s sign-in
            service (Supabase, in India). Friends never see these. They see the name you choose next.
          </Body>
          <Row>
            <Button
              label="Sign in with Google"
              disabled={busy}
              onPress={() => void run('Not signed in', account.signIn)}
            />
          </Row>
        </Card>
      )}

      {state.kind === 'unnamed' && (
        <Card title="What should friends call you?">
          <Field label="Your name" value={name} onChangeText={setName} />
          <Body>Up to 30 characters. It does not have to be your real name.</Body>
          <Row>
            <Button
              label="Save name"
              disabled={busy || !tidyName(name)}
              onPress={() => void run('Name not saved', () => account.saveName(name))}
            />
          </Row>
        </Card>
      )}

      {state.kind === 'ready' && (
        <>
          <Body>{`Friends see you as ${state.name}. You share nothing with them yet.`}</Body>
          <FriendsList userId={state.userId} />
        </>
      )}

      {state.kind === 'unreachable' && (
        <Card title="Friends could not be loaded">
          <Body>{ACCOUNT_PROBLEMS[state.problem]}</Body>
          <Row>
            <Button label="Try again" onPress={() => void account.refresh()} />
          </Row>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, gap: 16 } });
