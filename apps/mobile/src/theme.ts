import { useColorScheme } from 'react-native';
import { useStore } from './store';

const light = {
  bg: '#F5F6F8', surface: '#FFFFFF', sunken: '#ECEEF2', line: '#DDE0E7', ink: '#12161F', muted: '#565E6E',
  accent: '#1D3FDB', onAccent: '#FFFFFF', accentSoft: '#E4E9FD',
  ok: '#0B6B43', okSoft: '#DFF3E8', warn: '#85500A', warnSoft: '#FBEDD3', bad: '#A82019', badSoft: '#FBE3E1',
};
export type Palette = typeof light;
const dark: Palette = {
  bg: '#0E1117', surface: '#181C25', sunken: '#222733', line: '#2E3442', ink: '#EEF0F5', muted: '#A3ABBB',
  accent: '#93A7FF', onAccent: '#0E1540', accentSoft: '#232C54',
  ok: '#77D6A6', okSoft: '#16362A', warn: '#F0BE72', warnSoft: '#3A2C14', bad: '#FF9F97', badSoft: '#45201E',
};

export const FONT = { regular: 'HankenGrotesk_400Regular', medium: 'HankenGrotesk_500Medium', bold: 'HankenGrotesk_700Bold' };

export function useTheme(): { c: Palette; dark: boolean } {
  const system = useColorScheme();
  const { theme } = useStore().settings;
  const isDark = theme === 'dark' || (theme === 'system' && system === 'dark');
  return { c: isDark ? dark : light, dark: isDark };
}
