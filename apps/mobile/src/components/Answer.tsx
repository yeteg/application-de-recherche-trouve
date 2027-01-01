import { CRITERION_LABEL, encyclopediaSubject, encyclopediaUrl, GUIDE_DATE, readEncyclopedia, type CriterionId, type Encyclopedia, type GuideMatch, type ParsedQuery } from '@findit/core';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { openUrl } from '../links';
import { useTheme } from '../theme';
import { Button, Card, Icon, Txt } from './ui';

function AnswerCard({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.accentSoft, borderRadius: 20, padding: 18, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="message-circle" size={18} color={c.accent} /><Txt v="label" color={c.accent}>Réponse</Txt></View>
      <Txt v="heading">{title}</Txt>
      {children}
    </View>
  );
}

export const GuideAnswer = ({ guide }: { guide: GuideMatch }) => <AnswerCard title={guide.title}><Txt>{guide.answer}</Txt></AnswerCard>;

export function GuideSites({ guide, required }: { guide: GuideMatch; required: CriterionId[] }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Txt v="heading">Sites à ouvrir</Txt>
        <Txt v="small" muted>Repères notés le {GUIDE_DATE}, pas une vérification en direct : un site peut avoir changé.</Txt>
      </View>
      {guide.sites.map((s) => {
        const facts = (required.length ? required : s.yes).map((id) => ({ id, state: s.yes.includes(id) ? 'yes' : s.no.includes(id) ? 'no' : 'unknown' }));
        return (
          <Card key={s.url}>
            <Pressable accessibilityRole="link" accessibilityLabel={`${s.name}, ouvrir dans Chrome`} onPress={() => openUrl(s.url)} style={({ pressed }) => [{ padding: 16, gap: 10 }, pressed && { backgroundColor: c.sunken }]}>
              <View style={{ gap: 2 }}>
                <Txt v="heading">{s.name}</Txt>
                <Txt v="small" muted numberOfLines={1}>{s.url.replace(/^https:\/\/(?:www\.)?|\/$/g, '')}</Txt>
              </View>
              <Txt v="small">{s.text}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 }}>
                {facts.map((f) => (
                  <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Icon name={f.state === 'yes' ? 'check' : f.state === 'no' ? 'x' : 'help-circle'} size={16} color={f.state === 'yes' ? c.ok : f.state === 'no' ? c.bad : c.muted} />
                    <Txt v="small" muted={f.state !== 'yes'}>{CRITERION_LABEL[f.id]}{f.state === 'no' ? ' : non' : f.state === 'unknown' ? ' : à vérifier' : ''}</Txt>
                  </View>
                ))}
              </View>
            </Pressable>
            <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><Button icon="external-link" label={`Ouvrir ${s.name}`} onPress={() => openUrl(s.url)} /></View>
          </Card>
        );
      })}
    </View>
  );
}

/** Réponse tirée de Wikipédia par son API publique. Sans page pertinente, rien ne s'affiche. */
export function EncyclopediaAnswer({ parsed }: { parsed: ParsedQuery }) {
  const subject = encyclopediaSubject(parsed);
  const [found, setFound] = useState<Encyclopedia>();
  useEffect(() => {
    setFound(undefined);
    if (!subject) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10_000);
    fetch(encyclopediaUrl(subject), { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (!ctl.signal.aborted) setFound(readEncyclopedia(data, subject)); })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [subject]);
  if (!found) return null;
  return (
    <AnswerCard title={found.title}>
      <Txt>{found.text}</Txt>
      <Txt v="small" muted>Source : Wikipédia, licence CC BY-SA 4.0</Txt>
      <Button kind="secondary" icon="external-link" label="Lire la page Wikipédia" onPress={() => openUrl(found.url)} />
    </AnswerCard>
  );
}
