import Svg, { Path } from 'react-native-svg';

import { useTheme } from './theme';

const LETTERS =
  'M4 44 L18 8 L32 44 M9.5 31 H26.5 M44 8 V44 M58 26 H72 A9 9 0 0 1 72 44 H58 V8 H70 A9 9 0 0 1 70 26';
/** The O is a walked loop that has not quite closed. */
const LOOP = 'M114 8.2 A18 18 0 1 1 104.5 9.6';

/** The same drawing as in assets/. */
export function Wordmark({ height = 26 }: { height?: number }) {
  const theme = useTheme();
  const line = { fill: 'none', strokeWidth: 7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg
      accessible
      accessibilityLabel="AIBO"
      width={(height * 134) / 44}
      height={height}
      viewBox="0 4 134 44"
    >
      <Path d={LETTERS} stroke={theme.text} {...line} />
      <Path d={LOOP} stroke={theme.primary} {...line} />
    </Svg>
  );
}
