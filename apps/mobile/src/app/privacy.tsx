import { View } from 'react-native';
import { Screen } from '../components/Screen';
import { Txt } from '../components/ui';

const PARTS: [string, string[]][] = [
  ['Ce qui reste sur ce téléphone', ['Votre historique, vos favoris et vos réglages. Findit ne les envoie nulle part. Ils ne sont pas inclus dans les sauvegardes du téléphone.']],
  ['Ce qui part quand vous cherchez', [
    'Le texte de votre recherche est envoyé au serveur Findit, qui le transmet à un moteur de recherche (Tavily ou Brave Search) et, si l\'analyse avancée est active, à un service d\'intelligence artificielle (Claude, d\'Anthropic). Aucun d\'eux ne reçoit l\'identifiant de votre installation ni votre adresse IP de la part de Findit. Anthropic peut conserver ces textes jusqu\'à 30 jours pour des raisons de sécurité.',
    'Quand vous posez une question, son sujet est aussi envoyé directement à Wikipédia pour afficher une réponse. Wikipédia voit alors votre adresse IP, comme lors de toute visite. Les sites du guide, eux, sont choisis sur votre téléphone, sans rien envoyer.',
    'Pour la sécurité, l\'adresse des sites trouvés peut être vérifiée auprès de Google Web Risk et d\'URLhaus. Pour les vidéos, Findit interroge YouTube.',
    'Les logos et les miniatures sont chargés directement chez ceux qui les hébergent. Ceux-ci voient alors votre adresse IP, comme lors de toute visite d\'un site.',
  ]],
  ['Ce que le serveur garde', [
    'Un compteur de recherches par jour, lié à une empreinte d\'un identifiant aléatoire et non à votre nom. Il est supprimé au bout de deux jours.',
    'Vos signalements : l\'adresse du site et le motif. Le texte de vos recherches n\'est pas enregistré.',
  ]],
  ['La dictée', ['Le micro ne sert que lorsque vous touchez le bouton. C\'est le service vocal de votre téléphone qui transforme votre voix en texte, selon ses propres règles.']],
  ['Ce que Findit ne fait pas', ['Pas de compte, pas de publicité, pas de suivi, pas de vente de données.']],
  ['Effacer vos données', ['Dans Réglages, « Effacer toutes mes données » vide ce téléphone et supprime vos signalements du serveur. Le compteur du jour disparaît de lui-même.']],
];
export default function Privacy() {
  return (
    <Screen back title="Vos données, en clair">
      {PARTS.map(([title, texts]) => <View key={title} style={{ gap: 6 }}><Txt v="heading">{title}</Txt>{texts.map((t) => <Txt key={t}>{t}</Txt>)}</View>)}
    </Screen>
  );
}
