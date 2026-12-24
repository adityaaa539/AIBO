import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ServicesProvider } from '@/ui/ServicesProvider';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <ServicesProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ title: 'Edit profile' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="edit/[id]" options={{ title: 'Name and notes' }} />
        <Stack.Screen name="walk/[id]" options={{ title: 'Activity' }} />
        <Stack.Screen name="share/[id]" options={{ title: 'Preview' }} />
        <Stack.Screen name="shared/[id]" options={{ title: 'Shared activity' }} />
      </Stack>
    </ServicesProvider>
  );
}
