import { router, Tabs } from 'expo-router';
import { Pressable, StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/ui/Icon';
import { type, useTheme } from '@/ui/theme';
import { Wordmark } from '@/ui/Wordmark';

/** Without the space for the phone's own navigation. */
const BAR_HEIGHT = 62;

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Icon name={name} color={color} />;
  };

/** Always orange, so that the most important action can be found at a glance. */
function RecordIcon() {
  const theme = useTheme();
  return (
    <View style={[styles.record, { backgroundColor: theme.primary }]}>
      <View style={[styles.recordDot, { backgroundColor: theme.onPrimary }]} />
    </View>
  );
}

function SettingsButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onPress={() => router.push('/settings')}
      style={styles.headerButton}
    >
      <Icon name="settings" color={useTheme().text} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.text,
        headerTitleAlign: 'left',
        headerTitleStyle: type.title,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: theme.background },
        tabBarStyle: {
          height: BAR_HEIGHT + bottom,
          paddingTop: 6,
          backgroundColor: theme.card,
          borderTopColor: theme.card,
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.text,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: styles.label,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Home', tabBarIcon: icon('home'), headerTitle: () => <Wordmark /> }}
      />
      <Tabs.Screen name="maps" options={{ title: 'Maps', tabBarIcon: icon('maps') }} />
      <Tabs.Screen name="record" options={{ title: 'Record', tabBarIcon: RecordIcon }} />
      <Tabs.Screen name="friends" options={{ title: 'Friends', tabBarIcon: icon('friends') }} />
      <Tabs.Screen
        name="you"
        options={{ title: 'You', tabBarIcon: icon('you'), headerRight: SettingsButton }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600' },
  record: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  recordDot: { width: 10, height: 10, borderRadius: 5 },
  headerButton: { width: 48, height: 48, marginRight: 8, alignItems: 'center', justifyContent: 'center' },
});
