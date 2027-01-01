import { View } from 'react-native';
import { Screen } from '../components/Screen';
import { Card, Icon, Notice, Row, Txt } from '../components/ui';
import { HISTORY_LIMIT } from '../store';
import { useTheme } from '../theme';

const FREE = ['Des recherches chaque jour', 'La vérification de vos critères', 'La protection contre les sites dangereux', 'La recherche de vidéos', `L'historique des ${HISTORY_LIMIT} dernières recherches`, 'Les favoris, sans limite'];
const LATER: [string, string][] = [
  ['Plus de recherches par jour', 'Une limite quotidienne plus haute'],
  ['Recherche approfondie', 'Plus de sites lus et vérifiés à chaque demande'],
  ['Vidéos en profondeur', 'Davantage de vidéos examinées'],
  ['Historique étendu', 'Retrouvez vos recherches plus anciennes'],
  ['Comparaison et filtres', 'Plusieurs résultats côte à côte'],
];
export default function Premium() {
  const { c } = useTheme();
  return (
    <Screen back title="Findit Premium">
      <Notice tone="neutral" icon="info" title="Pas encore en vente">Premium est en préparation. Aucun abonnement ne peut être souscrit pour l'instant, et rien ne vous sera facturé.</Notice>
      <View style={{ gap: 10 }}>
        <Txt v="title">Gratuit, aujourd'hui</Txt>
        <Card>{FREE.map((t, i) => <Row key={t} label={t} last={i === FREE.length - 1} right={<Icon name="check" color={c.ok} />} />)}</Card>
        <Txt v="small" muted>La protection contre les sites dangereux restera gratuite.</Txt>
      </View>
      <View style={{ gap: 10 }}>
        <Txt v="title">Prévu avec Premium</Txt>
        <Card>{LATER.map(([t, d], i) => <Row key={t} label={t} detail={d} last={i === LATER.length - 1} />)}</Card>
      </View>
    </Screen>
  );
}
