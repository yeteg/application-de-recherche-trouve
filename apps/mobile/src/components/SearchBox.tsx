import { CRITERIA, CRITERION_LABEL, parseQuery, type CriterionId, type Mode } from '@findit/core';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { FONT, useTheme } from '../theme';
import { toast } from './Toast';
import { Button, Chip, IconButton, Txt } from './ui';

export const MAX_QUERY = 400;
export function searchHref(s: { query: string; mode?: Mode; criteria?: CriterionId[] }) {
  return { pathname: '/results' as const, params: { q: s.query, ...(s.mode && { mode: s.mode }), ...(s.criteria && { criteria: s.criteria.join(',') || 'none' }) } };
}

function voiceAvailable() {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** La grande barre de recherche. Les critères reconnus dans la phrase s'allument pendant la saisie. */
export function SearchBox({ text, onChange, video }: { text: string; onChange: (t: string) => void; video?: boolean }) {
  const { c, dark } = useTheme();
  const router = useRouter();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [listening, setListening] = useState(false);
  // Choix faits à la main : ils priment sur ce qui est reconnu dans la phrase.
  const [forced, setForced] = useState<Partial<Record<CriterionId, boolean>>>({});
  const voice = useMemo(voiceAvailable, []);

  const parsed = useMemo(() => parseQuery(text || ' '), [text]);
  const mode: Mode = video ? 'video' : parsed.mode;
  const active = CRITERIA.filter((id) => forced[id] ?? parsed.required.includes(id));

  useSpeechRecognitionEvent('result', (e) => onChange((e.results[0]?.transcript ?? '').slice(0, MAX_QUERY)));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    if (e.error !== 'aborted') toast(e.error === 'no-speech' ? 'Je n\'ai rien entendu.' : e.error === 'network' ? 'La dictée a besoin d\'Internet.' : 'La dictée n\'a pas fonctionné.');
  });

  const dictate = async () => {
    if (listening) return ExpoSpeechRecognitionModule.stop();
    try {
      const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!granted) return toast('Autorisez le micro dans les réglages du téléphone pour dicter.');
      input.current?.blur();
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: 'fr-FR', interimResults: true, continuous: false });
    } catch {
      setListening(false);
      toast('La dictée n\'est pas disponible sur ce téléphone.');
    }
  };
  const submit = () => {
    const query = text.replace(/\s+/g, ' ').trim();
    if (query.length < 2) {
      input.current?.focus();
      return toast('Décrivez ce que vous cherchez.');
    }
    if (listening) ExpoSpeechRecognitionModule.abort();
    input.current?.blur();
    router.push(searchHref({ query, mode: video ? 'video' : undefined, criteria: Object.keys(forced).length ? active : undefined }));
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.box, { backgroundColor: c.surface, borderColor: focused || listening ? c.accent : c.line }]}>
        <TextInput
          ref={input} value={text} onChangeText={(t) => onChange(t.replace(/\n/g, ' '))} multiline maxLength={MAX_QUERY}
          placeholder={mode === 'video' ? 'Décrivez la vidéo : la scène, le sujet, une couleur, un mot du titre…' : 'Décrivez ce que vous cherchez, avec vos mots'}
          placeholderTextColor={c.muted} keyboardAppearance={dark ? 'dark' : 'light'} accessibilityLabel="Votre recherche"
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} returnKeyType="search" submitBehavior="blurAndSubmit" onSubmitEditing={submit}
          style={[styles.input, { color: c.ink }]} />
        <View style={styles.tools}>
          {voice && <IconButton name="mic" label={listening ? 'Arrêter la dictée' : 'Dicter la recherche'} onPress={dictate} color={listening ? c.onAccent : c.muted} style={listening && { backgroundColor: c.accent }} />}
          {text ? <IconButton name="x" label="Effacer le texte" onPress={() => { onChange(''); input.current?.focus(); }} /> : null}
          {listening && <Txt v="small" color={c.accent}>Je vous écoute</Txt>}
        </View>
      </View>
      <Button label={video ? 'Retrouver la vidéo' : 'Chercher'} icon="search" onPress={submit} style={{ minHeight: 56, borderRadius: 18 }} />
      {mode === 'web' && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CRITERIA.map((id) => <Chip key={id} label={CRITERION_LABEL[id]} selected={active.includes(id)} onPress={() => setForced({ ...forced, [id]: !active.includes(id) })} />)}
        </View>
      )}
      {!video && mode === 'video' && <Txt v="small" color={c.accent}>Findit va chercher une vidéo.</Txt>}
    </View>
  );
}
const styles = StyleSheet.create({
  box: { borderWidth: 1.5, borderRadius: 22, padding: 8 },
  input: { fontFamily: FONT.regular, fontSize: 19, lineHeight: 27, minHeight: 104, maxHeight: 180, paddingHorizontal: 12, paddingTop: 12, textAlignVertical: 'top', outlineWidth: 0 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
