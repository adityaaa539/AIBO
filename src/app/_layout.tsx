import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ServicesProvider } from '@/ui/ServicesProvider';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <ServicesProvider>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="walk/[id]" options={{ title: 'Walk' }} />
        <Stack.Screen name="share/[id]" options={{ title: 'Preview' }} />
        <Stack.Screen name="shared/[id]" options={{ title: 'Shared walk' }} />
      </Stack>
    </ServicesProvider>
  );
}
