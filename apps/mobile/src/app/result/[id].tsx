import { CRITERION_LABEL, REPORT_REASONS, type Check, type Facts, type ReportReason, type Result } from '@findit/core';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { api, ApiFailure } from '../../api';
import { CATEGORY, CHECK, FavoriteButton, formatDate, SAFETY } from '../../components/results';
import { Screen } from '../../components/Screen';
import { toast } from '../../components/Toast';
import { Button, Card, Empty, Icon, IconButton, Notice, Row, Sheet, Tag, toneColors, Txt } from '../../components/ui';
import { copyUrl, openUrl, shareResult } from '../../links';
import { findResult } from '../../session';
import { useTheme } from '../../theme';

const CONFIDENCE = { high: 'Confiance élevée', medium: 'Confiance moyenne', low: 'Confiance faible', none: 'Aucune preuve' } as const;

export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Gardé en mémoire : retirer le favori pendant la lecture ne doit pas vider l'écran.
  const r = useMemo(() => findResult(id), [id]);
  if (!r) return <Screen back title="Détails"><Empty icon="search" title="Résultat introuvable" text="Relancez la recherche pour le retrouver." /></Screen>;
  return <Loaded r={r} />;
}

function Loaded({ r }: { r: Result }) {
  const [sheet, setSheet] = useState<'risk' | 'report'>();
  const risky = r.safety.level === 'high';
  const safety = SAFETY[r.safety.level];
  const { c } = useTheme();
  return (
    <Screen back title={r.domain} right={<FavoriteButton r={r} />}>
      {risky && <Notice tone="bad" icon="alert-octagon" title="N'ouvrez pas ce site">Un service de sécurité le signale comme dangereux. Il peut chercher à voler vos mots de passe ou à installer un logiciel malveillant.</Notice>}
      <View style={{ gap: 10 }}>
        <Txt v="title">{r.title}</Txt>
        {r.kind === 'web' && r.category !== 'none' && !risky && <Tag {...CATEGORY[r.category]} />}
        {r.description ? <Txt>{r.description}</Txt> : null}
        <Txt v="small" muted selectable>{r.url}</Txt>
      </View>
      {risky
        ? <Button kind="secondary" label="Ouvrir malgré le risque" onPress={() => setSheet('risk')} />
        : <Button icon={r.kind === 'video' ? 'play' : 'external-link'} label={r.kind === 'video' ? 'Voir la vidéo' : 'Ouvrir le site'} onPress={() => openUrl(r.url)} />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button kind="secondary" icon="copy" label="Copier" onPress={() => copyUrl(r.url)} style={{ flex: 1 }} />
        <Button kind="secondary" icon="share-2" label="Partager" onPress={() => shareResult(r)} style={{ flex: 1 }} />
      </View>

      {r.kind === 'web' && (
        <>
          <Section title="Vos critères">{r.checks.map((k, i) => <CheckDetail key={k.criterion} k={k} last={i === r.checks.length - 1} />)}</Section>
          <Section title="À savoir">{facts(r.facts).map(([label, detail], i, all) => <Row key={label} label={label} detail={detail} last={i === all.length - 1} />)}</Section>
        </>
      )}
      {r.kind === 'video' && (
        <Section title="La vidéo">
          <Row label="Chaîne" detail={r.channel ?? 'Inconnue'} />
          <Row label="Publiée le" detail={r.publishedAt ? formatDate(r.publishedAt) || 'Inconnu' : 'Inconnu'} />
          <Row label="Existence" detail={r.confirmed ? 'Confirmée par YouTube' : 'Non confirmée'} last />
        </Section>
      )}

      <Section title="Sécurité">
        <View style={{ padding: 16, gap: 12 }}>
          <Tag {...safety} />
          {r.safety.signals.map((s) => {
            const tone = ({ ok: 'ok', warn: 'warn', bad: 'bad', unknown: 'neutral' } as const)[s.state];
            return (
              <View key={s.id} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ paddingTop: 1 }}><Icon size={17} name={({ ok: 'check', warn: 'alert-triangle', bad: 'x', unknown: 'help-circle' } as const)[s.state]} color={toneColors(c, tone)[0]} /></View>
                <Txt v="small" style={{ flex: 1 }}>{s.label}</Txt>
              </View>
            );
          })}
          <Txt v="small" muted>Un site sans signalement n'est pas garanti sans danger. Ne donnez jamais un mot de passe en cas de doute.</Txt>
        </View>
      </Section>
      <Txt v="small" muted>{r.verifiedAt ? `Dernière vérification le ${formatDate(r.verifiedAt)}` : 'Le contenu de cette page n\'a pas pu être vérifié.'}</Txt>
      <Button kind="secondary" icon="flag" label="Signaler un résultat incorrect" onPress={() => setSheet('report')} />

      <Sheet visible={sheet === 'risk'} onClose={() => setSheet(undefined)} title="Ce site est signalé comme dangereux">
        <Txt>N'y entrez aucun mot de passe ni numéro de carte, et n'installez rien.</Txt>
        <Button label="Ne pas ouvrir" onPress={() => setSheet(undefined)} />
        <Button kind="danger" label="Ouvrir quand même" onPress={() => { setSheet(undefined); openUrl(r.url); }} />
      </Sheet>
      <ReportSheet visible={sheet === 'report'} onClose={() => setSheet(undefined)} url={r.url} />
    </Screen>
  );
}

function CheckDetail({ k, last }: { k: Check; last: boolean }) {
  const { c } = useTheme();
  const s = CHECK[k.status];
  const [fg, bg] = toneColors(c, s.tone);
  return (
    <View style={{ padding: 16, flexDirection: 'row', gap: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={s.icon} size={17} color={fg} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="label">{CRITERION_LABEL[k.criterion]}{s.suffix}</Txt>
        <Txt v="small">{k.note}</Txt>
        {k.evidence && <Txt v="small" muted selectable>Lu sur le site : « {k.evidence.quote} »</Txt>}
        {k.status !== 'unknown' && <Txt v="small" muted>{CONFIDENCE[k.confidence]}</Txt>}
      </View>
      {k.evidence && <IconButton name="external-link" label="Voir la page où ce texte a été lu" onPress={() => openUrl(k.evidence!.url)} />}
    </View>
  );
}

function facts(f: Facts): [string, string][] {
  return [
    ['Essai limité dans le temps', { yes: 'Oui, le site propose un essai à la place d\'un service gratuit', partial: 'Un essai est mentionné, en plus d\'une partie gratuite', no: 'Non', unknown: 'Aucun essai mentionné sur les pages lues' }[f.trialOnly]],
    ['Options payantes', f.paidFeatures === 'yes' ? 'Oui, des prix sont affichés' : 'Aucun prix trouvé sur les pages lues'],
    // Sans connaître le pays du serveur, on ne peut rien conclure pour la France.
    ['Accès depuis la France', f.reachable === 'yes' ? (f.reachableFrom?.toLowerCase() === 'france' ? 'La page s\'ouvre depuis la France' : `Non vérifié. La page s'ouvre depuis notre serveur${f.reachableFrom ? ` (${f.reachableFrom})` : ''}`) : 'Non vérifié'],
  ];
}

function ReportSheet({ visible, onClose, url }: { visible: boolean; onClose: () => void; url: string }) {
  const [sending, setSending] = useState<ReportReason>();
  const send = async (reason: ReportReason) => {
    setSending(reason);
    try {
      await api.report(url, reason);
      toast('Signalement envoyé, merci');
      onClose();
    } catch (err) {
      toast(err instanceof ApiFailure ? err.message : 'L\'envoi a échoué.');
    } finally {
      setSending(undefined);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Qu'est-ce qui ne va pas ?">
      {(Object.entries(REPORT_REASONS) as [ReportReason, string][]).map(([id, label]) => <Button key={id} kind="secondary" label={label} loading={sending === id} disabled={Boolean(sending)} onPress={() => send(id)} />)}
      <Txt v="small" muted>Seuls l'adresse du site et le motif sont envoyés, pas votre recherche.</Txt>
    </Sheet>
  );
}
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <View style={{ gap: 10, marginTop: 4 }}><Txt v="heading">{title}</Txt><Card>{children}</Card></View>;
