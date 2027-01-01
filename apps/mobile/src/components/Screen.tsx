import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { IconButton, Txt } from './ui';

/** Écran défilant. `back` : écran secondaire avec flèche de retour ; sinon, onglet avec grand titre. */
export function Screen({ title, back, right, children }: { title?: string; back?: boolean; right?: ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {back && (
        <View style={styles.bar}>
          <IconButton name="arrow-left" label="Retour" onPress={leave} color={c.ink} />
          <Txt v="heading" numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
          {right}
        </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: (back ? insets.bottom : 0) + 28, paddingTop: back ? 6 : 18 }]}>
        {!back && title && <View style={styles.head}><Txt v="title" style={{ fontSize: 26, lineHeight: 32, flex: 1 }}>{title}</Txt>{right}</View>}
        {children}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, minHeight: 56 },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  content: { paddingHorizontal: 18, gap: 16, width: '100%', maxWidth: 680, alignSelf: 'center' },
});
