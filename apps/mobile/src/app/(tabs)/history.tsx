import { fold } from '@findit/core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { searchHref } from '../../components/SearchBox';
import { Button, Card, Empty, Icon, IconButton, Row, Sheet, Txt } from '../../components/ui';
import { actions, HISTORY_LIMIT, useStore, type HistoryEntry } from '../../store';
import { FONT, useTheme } from '../../theme';

function groupByDay(items: HistoryEntry[]): [string, HistoryEntry[]][] {
  const start = new Date().setHours(0, 0, 0, 0);
  const DAY = 86_400_000;
  const groups = new Map<string, HistoryEntry[]>();
  for (const h of items) {
    const name = h.at >= start ? 'Aujourd\'hui' : h.at >= start - DAY ? 'Hier' : h.at >= start - 6 * DAY ? 'Cette semaine' : 'Plus ancien';
    groups.set(name, [...(groups.get(name) ?? []), h]);
  }
  return [...groups];
}

export default function History() {
  const { c } = useTheme();
  const router = useRouter();
  const { history, settings } = useStore();
  const [filter, setFilter] = useState('');
  const [confirm, setConfirm] = useState(false);
  const shown = history.filter((h) => fold(h.query).includes(fold(filter.trim())));

  return (
    <Screen title="Historique" right={history.length > 0 && <IconButton name="trash-2" label="Supprimer l'historique" onPress={() => setConfirm(true)} />}>
      {!settings.saveHistory && <Txt v="small" muted>L'enregistrement est désactivé. Vos nouvelles recherches ne sont pas gardées.</Txt>}
      {history.length === 0 ? (
        <Empty icon="clock" title="Aucune recherche" text="Vos recherches apparaîtront ici. Elles restent sur ce téléphone." action={<Button label="Lancer une recherche" onPress={() => router.navigate('/')} />} />
      ) : (
        <>
          {history.length > 5 && (
            <View style={[styles.filter, { backgroundColor: c.surface, borderColor: c.line }]}>
              <Icon name="search" size={18} color={c.muted} />
              <TextInput value={filter} onChangeText={setFilter} placeholder="Retrouver une recherche" placeholderTextColor={c.muted} accessibilityLabel="Filtrer l'historique" style={[styles.input, { color: c.ink }]} />
            </View>
          )}
          {shown.length === 0 && <Txt muted>Aucune recherche ne contient « {filter.trim()} ».</Txt>}
          {groupByDay(shown).map(([day, items]) => (
            <View key={day} style={{ gap: 8 }}>
              <Txt v="label" muted>{day}</Txt>
              <Card>
                {items.map((h, i) => <Row key={h.at} icon={h.mode === 'video' ? 'film' : 'search'} label={h.query} onPress={() => router.push(searchHref(h))} last={i === items.length - 1} right={<IconButton name="x" label={`Supprimer « ${h.query} »`} onPress={() => actions.forget(h.at)} />} />)}
              </Card>
            </View>
          ))}
          <Txt v="small" muted>Findit garde vos {HISTORY_LIMIT} dernières recherches, uniquement sur ce téléphone.</Txt>
        </>
      )}
      <Sheet visible={confirm} onClose={() => setConfirm(false)} title="Supprimer l'historique ?">
        <Txt>Vos {history.length} recherches seront effacées de ce téléphone. Vos favoris sont conservés.</Txt>
        <Button kind="danger" label="Supprimer l'historique" onPress={() => { actions.clearHistory(); setConfirm(false); }} />
        <Button kind="secondary" label="Annuler" onPress={() => setConfirm(false)} />
      </Sheet>
    </Screen>
  );
}
const styles = StyleSheet.create({
  filter: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  input: { flex: 1, minHeight: 48, fontFamily: FONT.regular, fontSize: 16, outlineWidth: 0 },
});
