import { View } from 'react-native';
import { useTheme } from '../theme';

/** Un F dont la barre du milieu mène à un point : ce qu'on cherchait. Suit la couleur choisie. */
export function Logo({ size = 30 }: { size?: number }) {
  const { c } = useTheme();
  const u = size / 100;
  const part = (left: number, top: number, width: number, height: number, backgroundColor: string) => (
    <View style={{ position: 'absolute', left: left * u, top: top * u, width: width * u, height: height * u, borderRadius: 11 * u, backgroundColor }} />
  );
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {part(14, 6, 22, 88, c.accent)}
      {part(14, 6, 72, 22, c.accent)}
      {part(14, 42, 38, 22, c.accent)}
      {part(62, 41, 24, 24, c.ink)}
    </View>
  );
}
