import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT, useTheme, type Palette } from '../theme';

export type IconName = ComponentProps<typeof Feather>['name'];
const TYPE = {
  hero: { fontFamily: FONT.bold, fontSize: 38, lineHeight: 42, letterSpacing: -1.2 },
  title: { fontFamily: FONT.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  heading: { fontFamily: FONT.bold, fontSize: 17, lineHeight: 23, letterSpacing: -0.15 },
  body: { fontFamily: FONT.regular, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: FONT.medium, fontSize: 15, lineHeight: 20 },
  small: { fontFamily: FONT.regular, fontSize: 14, lineHeight: 19 },
} satisfies Record<string, TextStyle>;

export function Txt({ v = 'body', muted, color, style, ...rest }: TextProps & { v?: keyof typeof TYPE; muted?: boolean; color?: string }) {
  const { c } = useTheme();
  return <Text {...rest} accessibilityRole={v === 'hero' || v === 'title' || v === 'heading' ? 'header' : undefined} style={[TYPE[v], { color: color ?? (muted ? c.muted : c.ink) }, style]} />;
}

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  return <Feather name={name} size={size} color={color ?? c.ink} accessible={false} />;
}

export function Button({ label, icon, onPress, kind = 'primary', loading, disabled, style }: { label: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const [bg, fg] = { primary: [c.accent, c.onAccent], secondary: [c.sunken, c.ink], danger: [c.badSoft, c.bad] }[kind] as [string, string];
  return (
    <Pressable accessibilityRole="button" aria-disabled={disabled || loading} aria-busy={loading} disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : icon && <Icon name={icon} size={18} color={fg} />}
      <Txt v="label" color={fg} style={{ flexShrink: 1, textAlign: 'center' }}>{label}</Txt>
    </Pressable>
  );
}

export function IconButton({ name, label, onPress, color, selected, style }: { name: IconName; label: string; onPress: () => void; color?: string; selected?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-selected={selected} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? c.sunken : 'transparent' }, style]}>
      <Icon name={name} color={color ?? c.muted} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" aria-checked={selected} accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.chip, { backgroundColor: selected ? c.accentSoft : c.surface, borderColor: selected ? c.accent : c.line, opacity: pressed ? 0.75 : 1 }]}>
      {(icon || selected) && <Icon name={icon ?? 'check'} size={15} color={selected ? c.accent : c.muted} />}
      <Txt v="label" color={selected ? c.accent : c.ink}>{label}</Txt>
    </Pressable>
  );
}

/** Onglets en haut d'un écran. Ils défilent s'ils ne tiennent pas en largeur. */
export function TopTabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 22 }} role="tablist">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <Pressable key={t.id} role="tab" aria-selected={on} onPress={() => onChange(t.id)} style={[styles.tab, { borderBottomColor: on ? c.accent : 'transparent' }]}>
            <Txt v="heading" color={on ? c.ink : c.muted}>{t.label}</Txt>
            {t.count !== undefined && <Txt v="label" color={on ? c.accent : c.muted}>{t.count}</Txt>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => {
  const { c } = useTheme();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, style]}>{children}</View>;
};

export function Row({ icon, label, detail, onPress, right, danger, last }: { icon?: IconName; label: string; detail?: string; onPress?: () => void; right?: ReactNode; danger?: boolean; last?: boolean }) {
  const { c } = useTheme();
  const content = (
    <>
      {icon && <Icon name={icon} color={danger ? c.bad : c.muted} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="label" color={danger ? c.bad : undefined}>{label}</Txt>
        {detail ? <Txt v="small" muted>{detail}</Txt> : null}
      </View>
      {right}
    </>
  );
  const box = [styles.row, { borderBottomColor: c.line, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth }];
  return onPress
    ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [...box, { backgroundColor: pressed ? c.sunken : 'transparent' }]}>{content}</Pressable>
    : <View style={box}>{content}</View>;
}

export type Tone = 'ok' | 'warn' | 'bad' | 'neutral';
export const toneColors = (c: Palette, tone: Tone): [string, string] => ({ ok: [c.ok, c.okSoft], warn: [c.warn, c.warnSoft], bad: [c.bad, c.badSoft], neutral: [c.muted, c.sunken] })[tone] as [string, string];

export function Tag({ label, icon, tone }: { label: string; icon: IconName; tone: Tone }) {
  const { c } = useTheme();
  const [fg, bg] = toneColors(c, tone);
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <Icon name={icon} size={14} color={fg} />
      <Txt v="small" color={fg} style={{ fontFamily: FONT.medium, flexShrink: 1 }}>{label}</Txt>
    </View>
  );
}

export function Notice({ tone, icon, title, children }: { tone: Tone; icon: IconName; title?: string; children: ReactNode }) {
  const { c } = useTheme();
  const [fg, bg] = toneColors(c, tone);
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <View style={{ paddingTop: 2 }}><Icon name={icon} size={18} color={fg} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        {title && <Txt v="label" color={tone === 'neutral' ? c.ink : fg}>{title}</Txt>}
        {typeof children === 'string' ? <Txt v="small" color={c.ink}>{children}</Txt> : children}
      </View>
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={30} color={c.accent} />
      <Txt v="heading" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt muted style={{ textAlign: 'center' }}>{text}</Txt>
      {action && <View style={{ marginTop: 8 }}>{action}</View>}
    </View>
  );
}

/** Panneau bas : confirmations et choix. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.sheetWrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: '#000000A0' }]} onPress={onClose} accessibilityLabel="Fermer" />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 20 }]}>
          <ScrollView contentContainerStyle={{ gap: 14 }} bounces={false}>
            <Txt v="title">{title}</Txt>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tab: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 7, borderBottomWidth: 3 },
  button: { minHeight: 48, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  iconButton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  notice: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 56, paddingHorizontal: 28 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, maxHeight: '85%', width: '100%', maxWidth: 640, alignSelf: 'center' },
});
