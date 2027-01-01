import { detectMode, fold } from '@findit/core';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Logo } from '../../components/Logo';
import { Screen } from '../../components/Screen';
import { SearchBox, searchHref } from '../../components/SearchBox';
import { Card, Icon, Row, TopTabs, Txt, type IconName } from '../../components/ui';
import { useStore } from '../../store';
import { useTheme } from '../../theme';

const IDEAS: { title: string; icon: IconName; items: string[] }[] = [
  { title: 'Études et travail', icon: 'book-open', items: ['Un site gratuit pour créer un CV sans inscription', 'Un site pour apprendre l\'anglais sans payer', 'Un site pour apprendre à coder gratuitement en français'] },
  { title: 'Documents', icon: 'file-text', items: ['Un outil gratuit pour modifier un PDF sans téléchargement', 'Un convertisseur de fichiers gratuit sans inscription'] },
  { title: 'Photo et vidéo', icon: 'image', items: ['Un site pour retoucher une photo sans inscription', 'Un logiciel de montage vidéo gratuit en français'] },
  { title: 'Sorties', icon: 'map-pin', items: ['Un site pour acheter des places de concert'] },
  { title: 'Retrouver une vidéo', icon: 'film', items: ['Une vidéo où un homme conduit une Ferrari rouge sur un circuit', 'Une vidéo qui explique comment changer une roue de vélo'] },
];
const ALL_IDEAS = IDEAS.flatMap((g) => g.items);
type Tab = 'web' | 'video' | 'ideas';
const TABS: { id: Tab; label: string }[] = [{ id: 'web', label: 'Sites' }, { id: 'video', label: 'Vidéos' }, { id: 'ideas', label: 'Idées' }];

export default function Home() {
  const { c } = useTheme();
  const router = useRouter();
  const { history } = useStore();
  const [tab, setTab] = useState<Tab>('web');
  const [text, setText] = useState('');

  const typed = fold(text.trim());
  const matches = useMemo(() => {
    if (typed.length < 2) return [];
    const words = typed.split(' ');
    return [...new Set([...history.map((h) => h.query), ...ALL_IDEAS])]
      .filter((s) => (detectMode(s) === 'video') === (tab === 'video') && fold(s) !== typed && words.every((w) => fold(s).includes(w))).slice(0, 4);
  }, [typed, history, tab]);
  const recent = history.filter((h) => (h.mode === 'video') === (tab === 'video')).slice(0, 4);
  const pick = (idea: string) => {
    setText(idea);
    setTab(detectMode(idea) === 'video' ? 'video' : 'web');
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={28} />
        <Txt v="title">Findit</Txt>
      </View>
      <TopTabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'ideas' ? IDEAS.map((g) => (
        <Section key={g.title} title={g.title} icon={g.icon}>
          {g.items.map((s, i) => <Row key={s} label={s} onPress={() => pick(s)} last={i === g.items.length - 1} right={<Icon name="arrow-up-right" color={c.accent} />} />)}
        </Section>
      )) : (
        <>
          <Txt v="hero" style={{ marginTop: 10, marginBottom: 4 }}>{tab === 'video' ? 'Retrouvez une vidéo oubliée' : 'Que cherchez-vous ?'}</Txt>
          <SearchBox key={tab} video={tab === 'video'} text={text} onChange={setText} />
          {matches.length > 0 ? (
            <Section title="Suggestions">{matches.map((s, i) => <Row key={s} icon="arrow-up-left" label={s} onPress={() => pick(s)} last={i === matches.length - 1} />)}</Section>
          ) : recent.length > 0 ? (
            <Section title="Relancer">{recent.map((h, i) => <Row key={h.at} icon="clock" label={h.query} onPress={() => router.push(searchHref(h))} last={i === recent.length - 1} right={<Icon name="chevron-right" color={c.muted} />} />)}</Section>
          ) : tab === 'video' ? (
            <Txt muted>Un lieu, une couleur, un mot du titre ou le nom approximatif de la chaîne : chaque détail aide.</Txt>
          ) : null}
        </>
      )}
    </Screen>
  );
}
function Section({ title, icon, children }: { title: string; icon?: IconName; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 10, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>{icon && <Icon name={icon} size={18} color={c.accent} />}<Txt v="heading">{title}</Txt></View>
      <Card>{children}</Card>
    </View>
  );
}
