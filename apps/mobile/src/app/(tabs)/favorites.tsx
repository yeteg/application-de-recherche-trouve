import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { formatDate, ResultCard } from '../../components/results';
import { Screen } from '../../components/Screen';
import { Button, Empty, Txt } from '../../components/ui';
import { useStore } from '../../store';

export default function Favorites() {
  const router = useRouter();
  const { favorites } = useStore();
  return (
    <Screen title="Favoris">
      {favorites.length === 0
        ? <Empty icon="bookmark" title="Aucun favori" text="Touchez le marque-page d'un résultat pour le retrouver ici." action={<Button label="Lancer une recherche" onPress={() => router.navigate('/')} />} />
        : <Txt v="small" muted>Les vérifications affichées datent du jour de l'enregistrement.</Txt>}
      {favorites.map((f) => (
        <View key={f.result.url} style={{ gap: 6 }}>
          <Txt v="small" muted>Enregistré le {formatDate(f.savedAt)}</Txt>
          <ResultCard r={f.result} />
        </View>
      ))}
    </Screen>
  );
}
