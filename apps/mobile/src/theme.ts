import { useColorScheme } from 'react-native';
import { useStore } from './store';

const light = {
  bg: '#F4F5F8', surface: '#FFFFFF', sunken: '#E9EBF0', line: '#DADDE5', ink: '#0D1017', muted: '#565D6B',
  ok: '#0B6B43', okSoft: '#DFF3E8', warn: '#85500A', warnSoft: '#FBEDD3', bad: '#A82019', badSoft: '#FBE3E1',
};
const dark: typeof light = {
  bg: '#090B0F', surface: '#13161D', sunken: '#1E222C', line: '#2A2F3B', ink: '#F3F5F9', muted: '#A0A8B8',
  ok: '#77D6A6', okSoft: '#14332A', warn: '#F0BE72', warnSoft: '#372A14', bad: '#FF9F97', badSoft: '#421F1E',
};
/** [couleur, texte posé dessus, fond discret] pour le thème clair puis le thème sombre. */
export const ACCENTS = {
  blue: { label: 'Bleu', light: ['#1D4FE0', '#FFFFFF', '#E3EAFD'], dark: ['#6C96FF', '#071230', '#1A2747'] },
  violet: { label: 'Violet', light: ['#6A35D9', '#FFFFFF', '#EDE5FC'], dark: ['#B092FF', '#180A38', '#2B2148'] },
  green: { label: 'Vert', light: ['#08704A', '#FFFFFF', '#DDF3E9'], dark: ['#3FD39A', '#03251A', '#12342A'] },
  orange: { label: 'Orange', light: ['#A84600', '#FFFFFF', '#FCE8DA'], dark: ['#FF9A52', '#2E1300', '#40260F'] },
  pink: { label: 'Rose', light: ['#BE1F66', '#FFFFFF', '#FBE2EC'], dark: ['#FF82B2', '#360A1E', '#43192B'] },
} as const;
export type Accent = keyof typeof ACCENTS;
export type Palette = typeof light & { accent: string; onAccent: string; accentSoft: string };

export const FONT = { regular: 'HankenGrotesk_400Regular', medium: 'HankenGrotesk_500Medium', bold: 'HankenGrotesk_700Bold' };

export function useTheme(): { c: Palette; dark: boolean } {
  const system = useColorScheme();
  const { theme, accent: name } = useStore().settings;
  const isDark = theme === 'dark' || (theme === 'system' && system === 'dark');
  const [accent, onAccent, accentSoft] = (ACCENTS[name] ?? ACCENTS.blue)[isDark ? 'dark' : 'light'];
  return { c: { ...(isDark ? dark : light), accent, onAccent, accentSoft }, dark: isDark };
}
