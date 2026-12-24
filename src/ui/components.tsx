import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { radius, space, type, useTheme } from './theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  /** For the one action a person must hit while moving. */
  large?: boolean;
  disabled?: boolean;
}

export function Button({ label, onPress, kind = 'primary', large = false, disabled = false }: ButtonProps) {
  const theme = useTheme();
  const filled = kind === 'primary';
  const color = filled ? theme.onPrimary : kind === 'danger' ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        large && styles.largeButton,
        {
          backgroundColor: filled ? theme.primary : 'transparent',
          borderColor: filled ? theme.primary : theme.border,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[type.strong, styles.buttonLabel, large && styles.largeLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

interface ChipProps {
  label: string;
  selected: boolean;
  disabled?: boolean;
  /** Takes less room, and shares a row evenly with the others. */
  compact?: boolean;
  onPress: () => void;
}

/** One of several choices. */
export function Chip({ label, selected, disabled = false, compact = false, onPress }: ChipProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        compact && styles.compactChip,
        {
          backgroundColor: theme.background,
          borderColor: selected ? theme.primary : theme.border,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Text style={[type.strong, { color: selected ? theme.primary : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

interface SwitcherProps<T extends string> {
  options: readonly T[];
  selected: T;
  onSelect: (option: T) => void;
}

/** Switches between views of one screen. The chosen one is underlined. */
export function Switcher<T extends string>({ options, selected, onSelect }: SwitcherProps<T>) {
  const theme = useTheme();
  return (
    <View style={[styles.switcher, { borderBottomColor: theme.border }]}>
      {options.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="button"
          accessibilityState={{ selected: option === selected }}
          onPress={() => onSelect(option)}
          style={[
            styles.switcherItem,
            { borderBottomColor: option === selected ? theme.primary : 'transparent' },
          ]}
        >
          <Text style={[type.strong, { color: option === selected ? theme.text : theme.muted }]}>
            {option}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

interface StatProps {
  label: string;
  value: string;
  /** The one number that matters most on the screen. */
  hero?: boolean;
  /** As wide as the others in its row, so that numbers in rows below each other line up. */
  even?: boolean;
}

export function Stat({ label, value, hero = false, even = false }: StatProps) {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.stat, even && styles.evenStat]}>
      <Text style={[type.small, { color: theme.muted }]}>{label}</Text>
      <Text
        style={[hero ? type.hero : type.number, { color: theme.text }]}
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      {title && <Heading>{title}</Heading>}
      {children}
    </View>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={[type.heading, { color: useTheme().text }]}>
      {children}
    </Text>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return <Text style={[type.body, { color: useTheme().muted }]}>{children}</Text>;
}

/** Instead of a blank screen when something could not be loaded. */
export function LoadProblem({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Card title={`${what} could not be loaded`}>
      <Body>Nothing was deleted. Try again, or restart the app if this happens again.</Body>
      <Row>
        <Button label="Try again" onPress={onRetry} />
      </Row>
    </Card>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** For codes and usernames: no capital letters or corrections from the keyboard. */
  plain?: boolean;
  /** The most characters that can be typed. */
  limit?: number;
  /** Room for longer texts. */
  lines?: number;
}

export function Field({ label, value, onChangeText, plain = false, limit, lines = 1 }: FieldProps) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={theme.muted}
      selectionColor={theme.primary}
      value={value}
      onChangeText={onChangeText}
      autoCapitalize={plain ? 'none' : undefined}
      autoCorrect={!plain}
      maxLength={limit}
      multiline={lines > 1}
      style={[styles.field, lines > 1 && { ...styles.longField, minHeight: 22 * lines + 2 * space.medium }, { color: theme.text, backgroundColor: theme.raised }]}
    />
  );
}

/** A first letter in a circle, until there are profile pictures. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.raised },
      ]}
    >
      <Text style={{ color: theme.text, fontSize: size * 0.45, fontWeight: '700' }}>
        {[...name][0]?.toUpperCase()}
      </Text>
    </View>
  );
}

export const Row = ({ children }: { children: ReactNode }) => <View style={styles.row}>{children}</View>;

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: space.large,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: { textAlign: 'center' },
  largeButton: { minHeight: 68 },
  largeLabel: { fontSize: 21, fontWeight: '700' },
  chip: {
    minHeight: 48,
    paddingHorizontal: space.large,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    justifyContent: 'center',
  },
  compactChip: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 9 },
  switcher: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  switcherItem: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3 },
  // As wide as its number needs, so that a long distance is not cut off next to a short count.
  stat: { flexGrow: 1, flexShrink: 1, gap: 2 },
  evenStat: { flexBasis: 0 },
  card: { gap: space.medium, padding: space.large, borderRadius: radius.card },
  field: { minHeight: 52, paddingHorizontal: space.large, borderRadius: radius.small, fontSize: 17 },
  longField: { paddingVertical: space.medium, lineHeight: 22, textAlignVertical: 'top' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: space.medium },
});
