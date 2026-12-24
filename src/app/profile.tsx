import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { SPORT_NAMES, SPORTS, type Sport } from '@/domain/sports';
import { tidyName, tidyUsername } from '@/social/account';
import { Body, Button, Card, Chip, Field, Row } from '@/ui/components';
import { useAccount } from '@/ui/hooks';
import { ACCOUNT_PROBLEMS } from '@/ui/messages';
import { useServices } from '@/ui/ServicesProvider';
import { space } from '@/ui/theme';

export default function ProfileScreen() {
  const { account } = useServices();
  const state = useAccount();
  // Taken once, so that losing the connection does not clear what was typed.
  const [saved] = useState(state);
  const known = saved.kind === 'ready' ? saved : null;
  const [name, setName] = useState(known?.name ?? '');
  const [username, setUsername] = useState(known?.username ?? '');
  const [sports, setSports] = useState<Sport[]>(known?.sports ?? []);
  const [busy, setBusy] = useState(false);

  if (!known) {
    return (
      <View style={styles.content}>
        <Card title="No profile to edit">
          <Body>Sign in on the Friends tab first.</Body>
        </Card>
      </View>
    );
  }

  const toggle = (sport: Sport) =>
    setSports(SPORTS.filter((other) => (other === sport) !== sports.includes(other)));
  const save = async () => {
    setBusy(true);
    const problem = await account.saveProfile({ name, username, sports });
    setBusy(false);
    if (problem) Alert.alert('Profile not saved', ACCOUNT_PROBLEMS[problem]);
    else if (router.canGoBack()) router.back();
    else router.replace('/you');
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card title="Name">
        <Field label="Your name" value={name} onChangeText={setName} />
        <Body>Up to 30 characters. It does not have to be your real name.</Body>
      </Card>
      <Card title="Username">
        <Field label="Username (optional)" value={username} onChangeText={setUsername} plain />
        <Body>
          3 to 20 letters a to z, digits or underscores. Only one person can have each username.
        </Body>
      </Card>
      <Card title="Your sports">
        <View style={styles.chips}>
          {SPORTS.map((sport) => (
            <Chip
              key={sport}
              label={SPORT_NAMES[sport]}
              selected={sports.includes(sport)}
              onPress={() => toggle(sport)}
            />
          ))}
        </View>
        <Body>AIBO records walks and jogs for now. The others are planned.</Body>
      </Card>
      <Body>Friends see your name, username and sports. Nobody else can look them up.</Body>
      <Row>
        <Button
          label="Save profile"
          disabled={busy || !tidyName(name) || tidyUsername(username) === null}
          onPress={() => void save()}
        />
      </Row>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.large, gap: space.medium },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.small },
});
