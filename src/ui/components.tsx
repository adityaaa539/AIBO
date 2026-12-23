import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useTheme } from './theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
  /** For a button that is one of several choices. */
  selected?: boolean;
}

export function Button({ label, onPress, kind = 'primary', disabled = false, selected }: ButtonProps) {
  const theme = useTheme();
  const filled = kind === 'primary';
  const color = filled ? theme.onPrimary : kind === 'danger' ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: filled ? theme.primary : theme.card,
          borderColor: filled ? theme.primary : theme.border,
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </Text>
      <Text style={{ color: theme.muted }}>{label}</Text>
    </View>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {title && <Text style={[styles.cardTitle, { color: theme.text }]}>{title}</Text>}
      {children}
    </View>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return <Text style={[styles.body, { color: useTheme().muted }]}>{children}</Text>;
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
}

export function Field({ label, value, onChangeText }: FieldProps) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={theme.muted}
      value={value}
      onChangeText={onChangeText}
      style={[styles.field, { color: theme.text, borderColor: theme.border }]}
    />
  );
}

export const Row = ({ children }: { children: ReactNode }) => <View style={styles.row}>{children}</View>;

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: { fontSize: 17, fontWeight: '600' },
  stat: { flex: 1, gap: 2 },
  statValue: { fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  card: { gap: 10, padding: 16, borderRadius: 16, borderWidth: 1 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  field: { minHeight: 52, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, fontSize: 17 },
  row: { flexDirection: 'row', gap: 12 },
});
