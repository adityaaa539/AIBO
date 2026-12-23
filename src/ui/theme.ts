import { useColorScheme } from 'react-native';

const light = {
  background: '#F7F6F2',
  card: '#FFFFFF',
  text: '#1D2A26',
  muted: '#5C6964',
  border: '#DDDFD8',
  primary: '#1F6B4F',
  onPrimary: '#FFFFFF',
  danger: '#B3261E',
};
const dark: typeof light = {
  background: '#111715',
  card: '#1B2320',
  text: '#ECF1EE',
  muted: '#A3B0AA',
  border: '#303B36',
  primary: '#7CCBA8',
  onPrimary: '#0B2419',
  danger: '#FFB4AB',
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
