import type { ServerStatus } from '@findit/core';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { api, ApiFailure, normalizeServerUrl, serverUrl } from '../../api';
import { Screen } from '../../components/Screen';
import { toast } from '../../components/Toast';
import { Button, Card, Chip, Icon, Notice, Row, Sheet, Txt } from '../../components/ui';
import { clearSession } from '../../session';
import { actions, useStore, type Settings } from '../../store';
import { ACCENTS, FONT, useTheme, type Accent } from '../../theme';

const THEMES: [Settings['theme'], string][] = [['dark', 'Sombre'], ['light', 'Clair'], ['system', 'Comme le téléphone']];
const SERVICES: [keyof ServerStatus, string][] = [['webSearch', 'Recherche sur le Web'], ['videoConfirm', 'Confirmation des vidéos'], ['ai', 'Analyse avancée'], ['reputation', 'Réputation des sites']];

export default function SettingsScreen() {
  const { c, dark } = useTheme();
  const router = useRouter();
  const { settings } = useStore();
  const [sheet, setSheet] = useState<'erase' | 'server'>();
  const [busy, setBusy] = useState(false);
  const chevron = <Icon name="chevron-right" color={c.muted} />;
  const toggle = (key: 'saveHistory' | 'skipSensitive', label: string) => (
    <Switch accessibilityLabel={label} value={settings[key]} onValueChange={(v) => actions.settings({ [key]: v })} trackColor={{ true: c.accent, false: c.line }} thumbColor={settings[key] ? c.onAccent : c.surface} />
  );

  const erase = async () => {
    setBusy(true);
    let remote = true;
    if (serverUrl()) remote = await api.eraseMe().then(() => true, () => false);
    setBusy(false);
    if (!remote) return toast('Le serveur n\'a pas répondu. Rien n\'a été effacé, réessayez.');
    clearSession();
    actions.eraseAll();
    setSheet(undefined);
    toast('Toutes vos données ont été effacées');
  };

  return (
    <Screen title="Réglages">
      <Card><Row icon="star" label="Findit Premium" detail="Ce qui est gratuit, ce qui est prévu" onPress={() => router.push('/premium')} right={chevron} last /></Card>

      <Group title="Apparence">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{THEMES.map(([id, label]) => <Chip key={id} label={label} selected={settings.theme === id} onPress={() => actions.settings({ theme: id })} />)}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} role="radiogroup" aria-label="Couleur principale">
          {(Object.keys(ACCENTS) as Accent[]).map((id) => {
            const on = settings.accent === id;
            const [fill, mark] = ACCENTS[id][dark ? 'dark' : 'light'];
            return (
              <Pressable key={id} role="radio" aria-checked={on} aria-label={ACCENTS[id].label} onPress={() => actions.settings({ accent: id })} style={styles.swatchWrap}>
                <View style={[styles.swatchRing, { borderColor: on ? fill : 'transparent' }]}><View style={[styles.swatch, { backgroundColor: fill }]}>{on && <Icon name="check" size={18} color={mark} />}</View></View>
                <Txt v="small" muted={!on}>{ACCENTS[id].label}</Txt>
              </Pressable>
            );
          })}
        </View>
      </Group>

      <Group title="Confidentialité">
        <Card>
          <Row label="Garder l'historique" detail="Sur ce téléphone uniquement" right={toggle('saveHistory', 'Garder l\'historique')} />
          <Row label="Ignorer les recherches sensibles" detail="Santé, vie intime, justice : elles ne sont pas gardées" right={toggle('skipSensitive', 'Ignorer les recherches sensibles')} />
          <Row icon="lock" label="Vos données, en clair" onPress={() => router.push('/privacy')} right={chevron} />
          <Row icon="trash-2" label="Effacer toutes mes données" danger onPress={() => setSheet('erase')} last />
        </Card>
      </Group>

      <Group title="Moteur de recherche">
        <Card><Row icon="server" label="Serveur Findit" detail={serverUrl(settings.serverUrl) || 'Pas encore relié'} onPress={() => setSheet('server')} right={chevron} last /></Card>
      </Group>
      <Txt v="small" muted style={{ textAlign: 'center' }}>Findit {Constants.expoConfig?.version}</Txt>

      <Sheet visible={sheet === 'erase'} onClose={() => setSheet(undefined)} title="Effacer toutes mes données ?">
        <Txt>L'historique, les favoris et les réglages de ce téléphone seront supprimés, ainsi que les signalements que vous avez envoyés. C'est définitif.</Txt>
        <Button kind="danger" label="Tout effacer" loading={busy} onPress={erase} />
        <Button kind="secondary" label="Annuler" onPress={() => setSheet(undefined)} />
      </Sheet>
      {sheet === 'server' && <ServerSheet onClose={() => setSheet(undefined)} />}
    </Screen>
  );
}

function ServerSheet({ onClose }: { onClose: () => void }) {
  const { c } = useTheme();
  const { settings } = useStore();
  const [value, setValue] = useState(settings.serverUrl);
  const [state, setState] = useState<{ busy?: boolean; error?: string; status?: ServerStatus }>({});

  const connect = async () => {
    const url = normalizeServerUrl(value);
    if (url === null) return setState({ error: 'Cette adresse n\'est pas valide. Elle doit commencer par https://' });
    if (!url) {
      actions.settings({ serverUrl: '' });
      return onClose();
    }
    setState({ busy: true });
    try {
      const status = await api.status(url);
      if (typeof status.webSearch !== 'boolean') throw new ApiFailure('internal', '');
      actions.settings({ serverUrl: url });
      setValue(url);
      setState({ status });
    } catch (err) {
      setState({ error: err instanceof ApiFailure && ['network', 'timeout'].includes(err.code) ? 'Ce serveur ne répond pas. Vérifiez l\'adresse et votre connexion.' : 'Un site répond à cette adresse, mais ce n\'est pas un serveur Findit.' });
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Serveur Findit">
      <Txt>C'est lui qui cherche sur le Web et vérifie les sites. Collez son adresse ici.</Txt>
      <TextInput value={value} onChangeText={setValue} placeholder="https://…" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="Adresse du serveur" onSubmitEditing={connect} style={[styles.input, { color: c.ink, borderColor: state.error ? c.bad : c.line, backgroundColor: c.bg }]} />
      {state.error && <Notice tone="bad" icon="alert-circle">{state.error}</Notice>}
      {state.status && (
        <Notice tone={state.status.webSearch ? 'ok' : 'warn'} icon="server" title={state.status.webSearch ? 'Serveur relié' : 'Serveur relié, mais la recherche n\'est pas configurée'}>
          {SERVICES.map(([id, label]) => <Txt key={id} v="small">{label} : {state.status![id] ? 'active' : 'non configurée'}</Txt>)}
        </Notice>
      )}
      <Button label={state.status ? 'Terminé' : 'Relier'} loading={state.busy} onPress={state.status ? onClose : connect} />
    </Sheet>
  );
}
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <View style={{ gap: 10 }}><Txt v="heading">{title}</Txt>{children}</View>;
const styles = StyleSheet.create({
  swatchWrap: { alignItems: 'center', gap: 4, minWidth: 60, paddingVertical: 4 },
  swatchRing: { borderWidth: 2, borderRadius: 16, padding: 3 },
  swatch: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: FONT.regular, fontSize: 16, outlineWidth: 0 },
});
