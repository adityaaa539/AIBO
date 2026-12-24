/**
 * The look of AIBO in one place. Dark only: the map, the charts and the numbers are designed for it.
 * To change the accent colour, change `primary` (and `onPrimary` if text on it becomes hard to read).
 */
export const colors = {
  background: '#000000',
  /** Cards, sheets and bars. */
  card: '#141414',
  /** Things that lie on a card. */
  raised: '#262626',
  border: '#383838',
  text: '#FFFFFF',
  muted: '#ABABAB',
  primary: '#FF8A1F',
  /** Black on orange is easier to read in sunlight than white on orange. */
  onPrimary: '#000000',
  danger: '#FF7A6E',
  warning: '#FFD24A',
  good: '#5BD68A',
  loop: '#8CD3FF',
};
export type Theme = typeof colors;
export const useTheme = (): Theme => colors;

export const space = { small: 8, medium: 12, large: 16, huge: 24 };
export const radius = { small: 10, card: 18, sheet: 24, pill: 999 };

export const type = {
  hero: { fontSize: 52, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  heading: { fontSize: 20, fontWeight: '700', letterSpacing: -0.2 },
  number: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  strong: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
} as const;
