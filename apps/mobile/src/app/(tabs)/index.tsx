import { fold } from '@findit/core';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Screen } from '../../components/Screen';
import { SearchBox, searchHref } from '../../components/SearchBox';
import { Card, Icon, Row, Txt } from '../../components/ui';
import { useStore } from '../../store';
import { useTheme } from '../../theme';

const IDEAS = [
  'Un site gratuit pour créer un CV sans inscription',
  'Un outil gratuit pour modifier un PDF sans téléchargement',
  'Un site pour apprendre l\'anglais sans payer',
  'Une vidéo où un homme conduit une Ferrari rouge sur un circuit',
  'Un site pour acheter des places de concert',
  'Un logiciel de montage vidéo gratuit en français',
  'Un site pour retoucher une photo sans inscription',
  'Un convertisseur de fichiers gratuit sans inscription',
  'Un site pour apprendre à coder gratuitement en français',
  'Une vidéo qui explique comment changer une roue de vélo',
];

export default function Home() {
  const { c } = useTheme();
  const router = useRouter();
  const { history } = useStore();
  const [text, setText] = useState('');

  const typed = fold(text.trim());
  const matches = useMemo(() => {
    if (typed.length < 2) return [];
    const words = typed.split(' ');
    const past = history.map((h) => h.query);
    return [...new Set([...past, ...IDEAS])].filter((s) => fold(s) !== typed && words.every((w) => fold(s).includes(w))).slice(0, 5);
  }, [typed, history]);
  const fill = (s: string) => setText(s);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Image source={require('../../../assets/logo.png')} style={{ width: 30, height: 30 }} tintColor={c.accent} accessible={false} />
        <Txt v="title" style={{ fontSize: 21 }}>Findit</Txt>
      </View>
      <Txt v="hero" style={{ marginTop: 10 }}>Que cherchez-vous ?</Txt>
      <SearchBox text={text} onChange={setText} />

      {matches.length > 0 ? (
        <Section title="Suggestions">
          {matches.map((s, i) => <Row key={s} icon="arrow-up-left" label={s} onPress={() => fill(s)} last={i === matches.length - 1} />)}
        </Section>
      ) : (
        <>
          {history.length > 0 && (
            <Section title="Relancer">
              {history.slice(0, 3).map((h, i, all) => (
                <Row key={h.at} icon="clock" label={h.query} onPress={() => router.push(searchHref(h))} last={i === all.length - 1} right={<Icon name="chevron-right" color={c.muted} />} />
              ))}
            </Section>
          )}
          <Section title="Quelques idées">
            {IDEAS.slice(0, history.length ? 3 : 5).map((s, i, all) => <Row key={s} label={s} onPress={() => fill(s)} last={i === all.length - 1} right={<Icon name="arrow-up-left" color={c.muted} />} />)}
          </Section>
        </>
      )}
    </Screen>
  );
}
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={{ gap: 10, marginTop: 6 }}>
    <Txt v="heading">{title}</Txt>
    <Card>{children}</Card>
  </View>
);
