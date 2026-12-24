import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Drawn for AIBO on a 24 by 24 grid. */
const PATHS = {
  home: 'M4 11 L12 4 L20 11 V20 H14.5 V14 H9.5 V20 H4 Z',
  maps: 'M3.5 7 L9 4.5 L15 7 L20.5 4.5 V17 L15 19.5 L9 17 L3.5 19.5 Z M9 4.5 V17 M15 7 V19.5',
  friends:
    'M12 8 A3.2 3.2 0 1 1 5.6 8 A3.2 3.2 0 1 1 12 8 M2.8 19.5 C2.8 15.8 5.3 14 8.8 14 C12.3 14 14.8 15.8 14.8 19.5 M15.2 5.2 A3 3 0 0 1 15.2 11 M17.2 14.4 C19.7 14.9 21.2 16.6 21.2 19.5',
  you: 'M15.8 8 A3.8 3.8 0 1 1 8.2 8 A3.8 3.8 0 1 1 15.8 8 M4.8 20 C4.8 16.2 7.7 14.3 12 14.3 C16.3 14.3 19.2 16.2 19.2 20',
  settings:
    'M4 7 H12 M18 7 H20 M18 7 A3 3 0 1 1 12 7 A3 3 0 1 1 18 7 M4 17 H6 M12 17 H20 M12 17 A3 3 0 1 1 6 17 A3 3 0 1 1 12 17',
  forward: 'M9 5 L16 12 L9 19',
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, color, size = 24 }: { name: IconName; color: ColorValue; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={PATHS[name]}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
