import { StyleSheet, Text, View } from 'react-native';

import { Body } from './components';
import { useGps } from './hooks';
import { GPS_NOTES } from './messages';
import { type, useTheme } from './theme';

/** Whether the route is being recorded well, and what to do if not. */
export function GpsMeter() {
  const theme = useTheme();
  const status = useGps();
  if (!status) return null;
  const { title, note } = GPS_NOTES[status];
  const color = { good: theme.good, weak: theme.warning, searching: theme.warning, 'switched-off': theme.danger };
  return (
    <View accessibilityLiveRegion="polite">
      <View style={styles.line}>
        <View style={[styles.dot, { backgroundColor: color[status] }]} />
        <Text style={[type.strong, { color: theme.text }]}>{title}</Text>
      </View>
      {note && <Body>{note}</Body>}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
