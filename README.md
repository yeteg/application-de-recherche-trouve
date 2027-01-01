# Findit

Assistant de recherche : on décrit ce qu'on cherche, Findit cherche sur le Web, lit les sites trouvés et montre la preuve de chaque critère (gratuit, sans inscription, sans abonnement, en français, sans téléchargement).

| Dossier | Rôle |
|---|---|
| `apps/mobile` | Application Android (Expo, React Native) |
| `apps/server` | Serveur : recherche, lecture des pages, sécurité, limites. Seul à connaître les clés API |
| `packages/core` | Compréhension des demandes, classement, types partagés |

## Lancer

```bash
npm install
cp apps/server/.env.example apps/server/.env   # puis remplir les clés
npm run server
cd apps/mobile && npx expo start
```

Node 22 ou plus. Sans `BRAVE_API_KEY`, le serveur répond « non configuré » : il n'invente jamais de résultat. Sans serveur, l'application propose d'ouvrir la requête préparée dans un moteur public.

## Tester

```bash
npm run typecheck
npm test                       # TEST_DATABASE_URL=postgres://… pour inclure PostgreSQL (la base de test est vidée)
```

Les tests du serveur utilisent de faux serveurs locaux au format des API. Ils ne prouvent pas que les vraies API répondent comme prévu.

## Fabriquer l'APK

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=https://votre-serveur npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```

L'APK est signé avec la clé de test d'Expo. Une publication sur Google Play demande une clé privée à vous et un `.aab` (`bundleRelease`).

## Règles du moteur

- **Un « oui » exige une citation** retrouvée mot pour mot dans la page lue. Une citation inventée par l'IA est rejetée (`verify.ts`).
- **Un extrait de moteur de recherche ne prouve rien** : au mieux un indice, affiché « en partie ».
- **Un critère obligatoire contredit écarte le site** (`rank.ts`).
- **« Risque faible » exige la réponse d'un service de réputation.** Sinon : « vérification impossible » (`safety.ts`).
- Le serveur respecte `robots.txt` et ne peut pas atteindre un réseau privé (`net.ts`).
- Le texte des recherches n'est ni journalisé ni enregistré par le serveur.

Pour remplacer Brave, implémentez `SearchProvider` (`providers/types.ts`) et changez une ligne de `main.ts`.

## Pas encore fait

- **Premium** : la table des abonnements et les limites par formule existent, mais rien ne peut accorder Premium. Il reste à brancher Google Play Billing dans l'application et la vérification des achats côté serveur (`/v1/billing/google-play` répond 501).
- Comparaison, filtres avancés et historique étendu.
- Vérifier, avant commercialisation, les conditions de Brave (conservation des résultats) et d'URLhaus (usage commercial).

## Sans serveur

- `packages/core/src/guide.ts` : petit guide de vrais sites par sujet, avec une réponse courte. Repères relevés dans des sources publiques le 1er janvier 2027, à relire régulièrement ; ce ne sont pas des vérifications.
- `packages/core/src/encyclopedia.ts` : réponse tirée de l'API publique de Wikipédia, appelée depuis le téléphone.
- Les liens s'ouvrent dans Chrome s'il est installé, sinon dans le navigateur par défaut (`apps/mobile/src/links.ts`).

## Mettre le serveur en ligne

[![Mettre en ligne chez Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yeteg/application-de-recherche-trouve)

Render demande seulement `TAVILY_API_KEY`. Collez ensuite l'adresse `https://….onrender.com` dans Findit, Réglages, Serveur Findit.
