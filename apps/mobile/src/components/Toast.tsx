import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Txt } from './ui';

let show: ((message: string) => void) | undefined;
export const toast = (message: string) => show?.(message);

export function ToastHost() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<{ message: string; id: number }>();
  useEffect(() => {
    show = (message) => {
      setItem({ message, id: Date.now() });
      AccessibilityInfo.announceForAccessibility(message);
    };
    return () => { show = undefined; };
  }, []);
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => setItem(undefined), 2600);
    return () => clearTimeout(t);
  }, [item]);
  if (!item) return null;
  return (
    <Animated.View key={item.id} entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(150)} style={[styles.toast, { backgroundColor: c.ink, bottom: insets.bottom + 84, pointerEvents: 'none' }]}>
      <Txt style={{ color: c.bg }} v="label">{item.message}</Txt>
    </Animated.View>
  );
}
const styles = StyleSheet.create({ toast: { position: 'absolute', alignSelf: 'center', maxWidth: '88%', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12 } });
