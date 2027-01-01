import { CRITERIA, CRITERION_LABEL, externalSearchLinks, findGuide, firstResultLink, parseQuery, type Category, type CriterionId, type Mode, type Result, type SearchResponse, type WebResult } from '@findit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { ApiFailure } from '../api';
import { EncyclopediaAnswer, GuideAnswer, GuideSites } from '../components/Answer';
import { CATEGORY, ResultCard } from '../components/results';
import { Screen } from '../components/Screen';
import { Button, Card, Empty, Icon, Notice, Row, TopTabs, Txt } from '../components/ui';
import { openUrl } from '../links';
import { cached, runSearch } from '../session';
import { actions } from '../store';
import { useTheme } from '../theme';

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
type TabId = Exclude<Category, 'none'> | 'all' | 'risky';
const ORDER: Exclude<Category, 'none'>[] = ['match', 'partial', 'unverified', 'excluded'];

export default function Results() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const query = (one(params.q) ?? '').slice(0, 400);
  const modeParam = one(params.mode);
  const criteriaParam = one(params.criteria);
  const req = useMemo(() => ({
    query,
    mode: modeParam === 'web' || modeParam === 'video' ? (modeParam as Mode) : undefined,
    criteria: criteriaParam ? (criteriaParam.split(',').filter((x) => (CRITERIA as readonly string[]).includes(x)) as CriterionId[]) : undefined,
  }), [query, modeParam, criteriaParam]);
  const local = useMemo(() => parseQuery(req.query, { mode: req.mode, criteria: req.criteria }), [req]);

  const [data, setData] = useState<SearchResponse | undefined>(() => cached(req));
  const [error, setError] = useState<ApiFailure>();
  const controller = useRef<AbortController>(undefined);

  const run = useCallback(async () => {
    controller.current?.abort();
    const ctl = (controller.current = new AbortController());
    setError(undefined);
    try {
      const res = await runSearch(req, ctl.signal);
      if (!ctl.signal.aborted) setData(res);
    } catch (err) {
      if (!ctl.signal.aborted) setError(err instanceof ApiFailure ? err : new ApiFailure('internal', 'Une erreur est survenue.'));
    }
  }, [req]);
  useEffect(() => {
    if (!req.query) return;
    actions.remember({ query: req.query, mode: local.mode, criteria: req.criteria });
    if (!cached(req)) run();
    return () => controller.current?.abort();
  }, [req, run, local.mode]);

  const parsed = data?.parsed ?? local;
  const guide = findGuide(local);
  return (
    <Screen back title={parsed.mode === 'video' ? 'Vidéos' : 'Résultats'}>
      <View style={{ gap: 6 }}>
        <Txt v="title">{req.query}</Txt>
        {parsed.required.length > 0 && <Txt v="small" muted>Obligatoire : {parsed.required.map((x) => CRITERION_LABEL[x].toLowerCase()).join(', ')}</Txt>}
        {parsed.optional.length > 0 && <Txt v="small" muted>Si possible : {parsed.optional.map((x) => CRITERION_LABEL[x].toLowerCase()).join(', ')}</Txt>}
      </View>
      {req.query && !(guide && !data) ? <EncyclopediaAnswer parsed={local} /> : null}
      {!req.query ? <Empty icon="search" title="Recherche vide" text="Décrivez ce que vous cherchez." action={<Button label="Revenir à la recherche" onPress={() => router.replace('/')} />} />
        : error ? <Failure error={error} retry={run} parsed={local} />
        : data ? <Found data={data} />
        : <Loading video={local.mode === 'video'} />}
    </Screen>
  );
}

function Found({ data }: { data: SearchResponse }) {
  const { results, parsed, warnings, quota } = data;
  const [picked, setPicked] = useState<TabId>();
  const notes = warnings.map((w) => <Notice key={w} tone="warn" icon="info">{w}</Notice>);
  if (!results.length) {
    return (
      <>
        {notes}
        <Empty icon="search" title="Aucun résultat fiable" text={parsed.mode === 'video' ? 'Essayez avec un autre détail : un lieu, une année, un mot du titre ou le nom de la chaîne.' : 'Essayez avec d\'autres mots, ou retirez un critère.'} />
        <External parsed={parsed} />
      </>
    );
  }
  // Un site signalé n'est jamais une recommandation, même s'il respecte tous les critères.
  const risky = results.filter((r) => r.safety.level === 'high');
  const safe = results.filter((r) => r.safety.level !== 'high');
  const web = safe.filter((r): r is WebResult => r.kind === 'web');
  const grouped = parsed.mode === 'web' && parsed.required.length > 0;
  const tabs: { id: TabId; label: string; text?: string; list: Result[] }[] = [
    ...(grouped ? ORDER.map((id) => ({ id, label: CATEGORY[id].title, text: CATEGORY[id].text, list: web.filter((r) => r.category === id) as Result[] })) : [{ id: 'all' as const, label: 'Résultats', list: safe }]),
    { id: 'risky' as const, label: 'Dangereux', text: 'Signalés par un service de sécurité. Findit déconseille de les ouvrir.', list: risky },
  ].filter((t) => t.list.length > 0);
  const current = tabs.find((t) => t.id === picked) ?? tabs[0]!;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={{ gap: 16 }}>
      {notes}
      {grouped && !web.some((r) => r.category === 'match') && <Notice tone="neutral" icon="info" title="Aucun site entièrement conforme">Aucun site n'apporte la preuve de tous vos critères. Voici les plus proches.</Notice>}
      {tabs.length > 1 && <TopTabs tabs={tabs.map((t) => ({ id: t.id, label: t.label, count: t.list.length }))} value={current.id} onChange={setPicked} />}
      {current.text && <Txt v="small" muted>{current.text}</Txt>}
      {current.list.map((r) => <ResultCard key={r.id} r={r} />)}
      <External parsed={parsed} />
      <Txt v="small" muted style={{ textAlign: 'center' }}>{quota.used} recherche{quota.used > 1 ? 's' : ''} sur {quota.limit} aujourd'hui</Txt>
    </Animated.View>
  );
}

/** Sortie de secours toujours réelle : la même recherche, ouverte dans un moteur public. */
function External({ parsed, primary }: { parsed: SearchResponse['parsed']; primary?: boolean }) {
  const { c } = useTheme();
  const links = externalSearchLinks(parsed.mode, parsed.queries[0]!);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Txt v="heading">{primary ? 'Voir toute la liste' : 'Chercher ailleurs'}</Txt>
        <Txt v="small" muted>Findit ne vérifie pas les sites affichés par ces moteurs.</Txt>
      </View>
      <Card>{links.map((l, i) => <Row key={l.label} label={l.label} detail={primary ? parsed.queries[0] : undefined} onPress={() => openUrl(l.url)} last={i === links.length - 1} right={<Icon name="external-link" size={18} color={c.muted} />} />)}</Card>
    </View>
  );
}

function Failure({ error, retry, parsed }: { error: ApiFailure; retry: () => void; parsed: SearchResponse['parsed'] }) {
  const router = useRouter();
  if (error.code === 'no_server' || error.code === 'not_configured') {
    const guide = findGuide(parsed);
    return (
      <>
        {guide && <><GuideAnswer guide={guide} /><GuideSites guide={guide} required={parsed.required} /></>}
        {!guide && parsed.mode === 'web' && (
          <View style={{ gap: 8 }}>
            <Button label="Ouvrir le premier site trouvé" icon="external-link" onPress={() => openUrl(firstResultLink(parsed.queries[0]!))} style={{ minHeight: 56, borderRadius: 18 }} />
            <Txt v="small" muted>DuckDuckGo choisit le site. Findit ne l'a pas vérifié : n'y entrez pas de mot de passe sans être sûr de l'adresse.</Txt>
          </View>
        )}
        <External parsed={parsed} primary={!guide} />
        <Notice tone="neutral" icon="info" title="Recherche vérifiée pas encore disponible">{error.message}</Notice>
      </>
    );
  }
  const offline = error.code === 'network';
  return (
    <>
      <Empty icon={offline ? 'wifi-off' : error.code === 'quota_exceeded' ? 'clock' : 'alert-circle'}
        title={offline ? 'Pas de connexion' : error.code === 'quota_exceeded' ? 'Limite du jour atteinte' : 'La recherche a échoué'} text={error.message}
        action={error.code === 'quota_exceeded' ? <Button kind="secondary" label="Voir les limites" onPress={() => router.push('/premium')} /> : <Button label="Réessayer" icon="refresh-cw" onPress={retry} />} />
      {!offline && <External parsed={parsed} />}
    </>
  );
}

function Loading({ video }: { video: boolean }) {
  const { c } = useTheme();
  const pulse = useSharedValue(0.45);
  useEffect(() => { pulse.value = withRepeat(withTiming(1, { duration: 850 }), -1, true); }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const bar = (width: `${number}%`, height = 13) => <View style={{ width, height, borderRadius: 6, backgroundColor: c.sunken }} />;
  return (
    <View style={{ gap: 14 }} accessibilityLiveRegion="polite">
      <Txt muted>{video ? 'Recherche des vidéos en cours.' : 'Findit cherche, puis lit chaque site pour vérifier vos critères. Comptez quelques dizaines de secondes.'}</Txt>
      <Animated.View style={[{ gap: 14 }, style]}>
        {[0, 1, 2].map((i) => <Card key={i} style={{ padding: 16, gap: 12 }}>{video && <View style={{ aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: c.sunken }} />}{bar('62%', 18)}{bar('95%')}{bar('40%')}</Card>)}
      </Animated.View>
    </View>
  );
}
