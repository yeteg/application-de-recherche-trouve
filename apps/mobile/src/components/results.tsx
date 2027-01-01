import { CRITERION_LABEL, type Category, type Check, type Result, type Safety, type VideoResult, type WebResult } from '@findit/core';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copyUrl, openUrl, shareResult } from '../links';
import { actions, useStore } from '../store';
import { useTheme } from '../theme';
import { toast } from './Toast';
import { Button, Card, Icon, IconButton, Tag, toneColors, Txt, type IconName, type Tone } from './ui';

export const SAFETY: Record<Safety['level'], { label: string; tone: Tone; icon: IconName }> = {
  low: { label: 'Risque faible détecté', tone: 'ok', icon: 'shield' },
  suspicious: { label: 'Risque suspect', tone: 'warn', icon: 'alert-triangle' },
  high: { label: 'Risque élevé', tone: 'bad', icon: 'alert-octagon' },
  unavailable: { label: 'Sécurité : vérification impossible', tone: 'neutral', icon: 'help-circle' },
};
export const CATEGORY: Record<Exclude<Category, 'none'>, { label: string; title: string; text: string; tone: Tone; icon: IconName }> = {
  match: { label: 'Conforme aux critères', title: 'Conformes aux critères', text: 'Une preuve a été trouvée sur le site pour chaque critère.', tone: 'ok', icon: 'check-circle' },
  partial: { label: 'Partiellement conforme', title: 'Partiellement conformes', text: 'Certains critères sont limités ou sans preuve.', tone: 'warn', icon: 'minus-circle' },
  unverified: { label: 'Non vérifié', title: 'Non vérifiés', text: 'Aucune preuve trouvée, ni pour ni contre.', tone: 'neutral', icon: 'help-circle' },
  excluded: { label: 'Ne respecte pas vos critères', title: 'Écartés', text: 'Au moins un critère obligatoire n\'est pas respecté.', tone: 'bad', icon: 'x-circle' },
};
export const CHECK: Record<Check['status'], { icon: IconName; tone: Tone; suffix: string }> = {
  yes: { icon: 'check', tone: 'ok', suffix: '' },
  partial: { icon: 'minus', tone: 'warn', suffix: ' : en partie' },
  no: { icon: 'x', tone: 'bad', suffix: ' : non' },
  unknown: { icon: 'help-circle', tone: 'neutral', suffix: ' : non vérifié' },
};

function Logo({ r }: { r: WebResult }) {
  const { c } = useTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View style={[styles.logo, { backgroundColor: c.sunken }]}>
      {r.logoUrl && !failed
        ? <Image source={r.logoUrl} style={{ width: 24, height: 24, borderRadius: 4 }} onError={() => setFailed(true)} accessible={false} />
        : <Txt v="heading" muted accessible={false}>{r.domain[0]?.toUpperCase()}</Txt>}
    </View>
  );
}

function CheckLine({ check }: { check: Check }) {
  const { c } = useTheme();
  const { icon, tone, suffix } = CHECK[check.status];
  const [fg] = toneColors(c, tone);
  return (
    <View style={styles.checkLine}>
      <Icon name={icon} size={16} color={fg} />
      <Txt v="small" color={check.status === 'yes' ? c.ink : c.muted} style={{ flexShrink: 1 }}>{CRITERION_LABEL[check.criterion]}{suffix}</Txt>
    </View>
  );
}

export function FavoriteButton({ r }: { r: Result }) {
  const { c } = useTheme();
  const saved = useStore().favorites.some((f) => f.result.url === r.url);
  return <IconButton name="bookmark" selected={saved} label={saved ? 'Retirer des favoris' : 'Ajouter aux favoris'} color={saved ? c.accent : c.muted} style={saved && { backgroundColor: c.accentSoft }}
    onPress={() => toast(actions.toggleFavorite(r) ? 'Ajouté aux favoris' : 'Retiré des favoris')} />;
}

function Footer({ r }: { r: Result }) {
  const router = useRouter();
  const risky = r.safety.level === 'high';
  return (
    <View style={styles.footer}>
      {risky
        ? <Button kind="danger" icon="alert-octagon" label="Avertissement" onPress={() => router.push(`/result/${r.id}`)} style={{ flex: 1 }} />
        : <Button icon={r.kind === 'video' ? 'play' : 'external-link'} label={r.kind === 'video' ? 'Voir la vidéo' : 'Ouvrir le site'} onPress={() => openUrl(r.url)} style={{ flex: 1 }} />}
      <FavoriteButton r={r} />
      <IconButton name="copy" label="Copier le lien" onPress={() => copyUrl(r.url)} />
      <IconButton name="share-2" label="Partager" onPress={() => shareResult(r)} />
    </View>
  );
}

export function WebCard({ r }: { r: WebResult }) {
  const router = useRouter();
  const { c } = useTheme();
  const safety = SAFETY[r.safety.level];
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityHint="Affiche les détails de la vérification" onPress={() => router.push(`/result/${r.id}`)} style={({ pressed }) => [styles.body, pressed && { backgroundColor: c.sunken }]}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Logo r={r} />
          <View style={{ flex: 1 }}>
            <Txt v="heading" numberOfLines={2}>{r.title}</Txt>
            <Txt v="small" muted numberOfLines={1}>{r.domain}{r.serviceType ? `, ${r.serviceType[0]!.toLowerCase()}${r.serviceType.slice(1)}` : ''}</Txt>
          </View>
          <Icon name="chevron-right" color={c.muted} />
        </View>
        {r.description ? <Txt v="small" numberOfLines={3}>{r.description}</Txt> : null}
        <View style={styles.checks}>{r.checks.map((k) => <CheckLine key={k.criterion} check={k} />)}</View>
        <Tag {...safety} />
      </Pressable>
      <Footer r={r} />
    </Card>
  );
}

export const formatDate = (iso: string | number) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

export function VideoCard({ r }: { r: VideoResult }) {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityHint="Affiche les détails" onPress={() => router.push(`/result/${r.id}`)} style={({ pressed }) => pressed && { opacity: 0.85 }}>
        <View style={{ aspectRatio: 16 / 9, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="film" size={28} color={c.muted} />
          {r.thumbnailUrl && <Image source={r.thumbnailUrl} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessible={false} />}
          {r.duration && <View style={styles.duration}><Txt v="small" color="#FFFFFF">{r.duration}</Txt></View>}
        </View>
        <View style={styles.body}>
          <View style={{ gap: 3 }}>
            <Txt v="heading" numberOfLines={2}>{r.title}</Txt>
            <Txt v="small" muted>{[r.channel ?? r.domain, r.publishedAt && formatDate(r.publishedAt)].filter(Boolean).join(', ')}</Txt>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Tag tone={r.confirmed ? 'ok' : 'neutral'} icon={r.confirmed ? 'check-circle' : 'help-circle'} label={r.confirmed ? 'Confirmée par YouTube' : 'Existence non confirmée'} />
            {r.safety.level !== 'low' && <Tag {...SAFETY[r.safety.level]} />}
          </View>
        </View>
      </Pressable>
      <Footer r={r} />
    </Card>
  );
}
export const ResultCard = ({ r }: { r: Result }) => (r.kind === 'web' ? <WebCard r={r} /> : <VideoCard r={r} />);

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  logo: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  checks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 7 },
  checkLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 12, paddingBottom: 12 },
  duration: { position: 'absolute', right: 8, bottom: 8, backgroundColor: '#000000C0', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
});
