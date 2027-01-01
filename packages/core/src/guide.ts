import { fold } from './parse.ts';
import type { CriterionId, ParsedQuery } from './types.ts';

/**
 * Petit guide de sites connus, utilisable sans serveur. Ce n'est pas une vérification :
 * `yes` et `no` sont des repères relevés dans des sources publiques le 1er janvier 2027,
 * et un critère sans source reste absent. L'écran doit toujours le dire.
 */
export interface GuideSite {
  name: string;
  url: string;
  text: string;
  yes: CriterionId[];
  no: CriterionId[];
}
export interface GuideMatch { title: string; answer: string; sites: GuideSite[] }
export const GUIDE_DATE = '1er janvier 2027';

const site = (name: string, url: string, text: string, yes: CriterionId[] = [], no: CriterionId[] = []): GuideSite => ({ name, url, text, yes, no });
/** L'ordre compte : le premier sujet reconnu l'emporte. */
const TOPICS: { title: string; match: RegExp; answer: string; sites: GuideSite[] }[] = [
  {
    title: 'Créer un CV', match: /\b(?:cv|curriculum)\b/,
    answer: 'Pour un CV simple et reconnu partout en Europe, prenez Europass, le service gratuit de l\'Union européenne. Pour un CV plus graphique, prenez Canva, qui demande un compte.',
    sites: [
      site('Europass', 'https://europass.europa.eu/fr/create-your-europass-cv', 'L\'éditeur de CV officiel de l\'Union européenne.', ['free', 'french', 'no_download']),
      site('Canva', 'https://www.canva.com/fr_fr/creer/cv/', 'Des modèles de CV à personnaliser. Certaines images sont payantes.', ['free', 'french', 'no_download'], ['no_signup']),
    ],
  },
  {
    title: 'Convertir un fichier', match: /\bconver(?:tir|tisseur|sion|ter)\b/,
    answer: 'Convertio convertit la plupart des fichiers dans le navigateur, sans compte pour un besoin ponctuel. La version gratuite limite la taille des fichiers.',
    sites: [
      site('Convertio', 'https://convertio.co/fr/', 'Plus de 300 formats. Taille limitée en gratuit.', ['free', 'no_signup', 'french', 'no_download']),
      site('FreeConvert', 'https://www.freeconvert.com/fr/document-converter', 'Convertisseur de documents en ligne.', ['french', 'no_download']),
      site('CloudConvert', 'https://cloudconvert.com/', 'Plus de 200 formats. Une partie du site est en anglais.', ['no_download']),
    ],
  },
  {
    title: 'Modifier un PDF', match: /\bpdf\b/,
    answer: 'Essayez d\'abord PDF24 : il est présenté comme gratuit et sans limites, et permet d\'ajouter du texte, des images et des dessins. Évitez d\'y envoyer des papiers très personnels.',
    sites: [
      site('PDF24', 'https://tools.pdf24.org/fr/modifier-pdf', 'Ajouter du texte, des images et des formes.', ['free', 'french', 'no_download']),
      site('Canva', 'https://www.canva.com/fr_fr/outils/modifier-pdf/', 'Transforme le PDF en document modifiable.', ['free', 'french', 'no_download']),
      site('Smallpdf', 'https://smallpdf.com/fr/modifier-pdf', 'Annoter un PDF. Changer le texte existant passe par un essai limité à 7 jours.', ['french', 'no_download']),
    ],
  },
  {
    title: 'Enlever le fond d\'une photo', match: /\b(?:detour(?:er|age)|(?:enlever|supprimer|retirer|effacer|changer) (?:le |l'|un )?(?:arriere[- ]plan|fond))\b/,
    answer: 'remove.bg enlève le fond d\'une photo automatiquement. Certaines options sont payantes.',
    sites: [
      site('remove.bg', 'https://www.remove.bg/fr', 'Enlève le fond tout seul. Options payantes.', ['french', 'no_download']),
      site('Pixlr', 'https://pixlr.com/fr/remove-background/', 'Enlève le fond, avec des outils pour corriger à la main.', ['free', 'french', 'no_download']),
    ],
  },
  {
    title: 'Retoucher une photo', match: /\b(?:retouch\w*|modifier|editer|ameliorer|recadrer)\b.*\b(?:photos?|images?)\b|\bediteur (?:de )?(?:photos?|images?)\b|\bretouche\b|\bphotoshop\b/,
    answer: 'Photopea ressemble à Photoshop et marche dans le navigateur, sans compte. Il affiche de la publicité. Pour quelque chose de plus simple, essayez Pixlr.',
    sites: [
      site('Photopea', 'https://www.photopea.com/', 'Éditeur complet, proche de Photoshop, avec publicité.', ['free', 'no_signup', 'no_download']),
      site('Pixlr', 'https://pixlr.com/fr/', 'Retouche rapide ou avancée.', ['free', 'french', 'no_download']),
    ],
  },
  {
    title: 'Monter une vidéo', match: /\bmont(?:age|er)\b.*\bvideos?\b|\bediteur (?:de )?videos?\b/,
    answer: 'Shotcut, OpenShot et Kdenlive sont trois logiciels gratuits. Ils s\'installent sur un ordinateur, pas sur un téléphone.',
    sites: [
      site('Shotcut', 'https://www.shotcut.org/', 'Logiciel gratuit pour Windows, Mac et Linux.', ['free'], ['no_download']),
      site('OpenShot', 'https://www.openshot.org/', 'Logiciel gratuit pour Windows, Mac et Linux.', ['free'], ['no_download']),
      site('Kdenlive', 'https://kdenlive.org/', 'Logiciel gratuit, plus complet.', ['free'], ['no_download']),
    ],
  },
  {
    title: 'Traduire un texte', match: /\btradu(?:ire|cteur|ction|is)\b/,
    answer: 'DeepL traduit un texte dans le navigateur, et sa version de base est gratuite.',
    sites: [
      site('DeepL', 'https://www.deepl.com/fr/translator', 'Collez le texte, choisissez la langue.', ['free', 'french', 'no_download']),
      site('Reverso', 'https://www.reverso.net/', 'Traducteur, dictionnaire et correcteur.', ['no_download']),
    ],
  },
  {
    title: 'Corriger un texte', match: /\b(?:orthographe|correcteur|grammaire)\b|\bcorriger\b.*\btexte\b/,
    answer: 'Scribens corrige le français et explique la règle pour chaque faute. LanguageTool fait la même chose dans plus de 20 langues.',
    sites: [
      site('Scribens', 'https://www.scribens.fr/', 'Corrige et explique chaque faute.', ['free', 'french', 'no_download']),
      site('LanguageTool', 'https://languagetool.org/fr', 'Corrige dans plus de 20 langues.', ['free', 'french', 'no_download']),
    ],
  },
  {
    title: 'Apprendre à coder', match: /\bapprendre\b.*\b(?:cod(?:er|age)|programm(?:er|ation)|python|html|javascript|informatique)\b|\bcours (?:de |d')?(?:programmation|python|html|javascript|code)\b/,
    answer: 'Pour débuter en français, prenez les cours en accès libre d\'OpenClassrooms. freeCodeCamp est entièrement gratuit, mais demande plus d\'autonomie.',
    sites: [
      site('OpenClassrooms', 'https://openclassrooms.com/fr/courses', 'Cours en accès libre, dont Python et HTML. Les diplômes sont payants.', ['free', 'french', 'no_download']),
      site('freeCodeCamp', 'https://www.freecodecamp.org/', 'Exercices et projets, financé par des dons.', ['free', 'no_download']),
    ],
  },
  {
    title: 'Apprendre l\'anglais', match: /\banglais\b/,
    answer: 'Pour commencer doucement, essayez Duolingo. Pour de vrais exercices et de l\'écoute, prenez LearnEnglish, le site gratuit du British Council.',
    sites: [
      site('LearnEnglish', 'https://learnenglish.britishcouncil.org/', 'Plus de 2 000 exercices du British Council. Le site est en anglais.', ['free', 'no_download'], ['french']),
      site('Duolingo', 'https://www.duolingo.com/', 'Leçons courtes, sur le site ou dans l\'application.'),
      site('BBC Learning English', 'https://www.bbc.co.uk/learningenglish', 'Vidéos et podcasts. Le site est en anglais.', ['no_download'], ['french']),
    ],
  },
  {
    title: 'Trouver des places de concert', match: /\b(?:concerts?|festivals?|billetterie)\b/,
    answer: 'Cherchez l\'artiste ou la ville sur Fnac Spectacles ou Ticketmaster, puis comparez le prix total avec les frais. InfoConcert aide à trouver les dates, mais ne vend pas les billets.',
    sites: [
      site('Fnac Spectacles', 'https://www.fnacspectacles.com/events/concerts-festivals-93/', 'Billetterie de concerts et de festivals.', ['french']),
      site('Ticketmaster', 'https://www.ticketmaster.fr/', 'Billetterie de concerts et de spectacles.', ['french']),
      site('InfoConcert', 'https://www.infoconcert.com/', 'Les dates de concerts en France.', ['french']),
    ],
  },
  {
    title: 'Réviser ses cours', match: /\b(?:revis(?:er|ions?)|brevet|soutien scolaire|exercices de maths?|cours de (?:maths?|mathematiques|francais|physique|histoire|svt))\b/,
    answer: 'Lumni propose des vidéos et des jeux classés par niveau. Khan Academy est surtout utile pour s\'entraîner en maths.',
    sites: [
      site('Lumni', 'https://www.lumni.fr/', 'Le site éducatif de France Télévisions et de l\'INA.', ['free', 'french', 'no_download']),
      site('Khan Academy', 'https://fr.khanacademy.org/', 'Leçons et exercices, surtout en maths.', ['free', 'french', 'no_download']),
    ],
  },
];

/** Sites du guide pour cette demande, ceux qui contredisent un critère obligatoire en dernier. */
export function findGuide(parsed: ParsedQuery): GuideMatch | undefined {
  if (parsed.mode !== 'web') return undefined;
  const text = fold(parsed.raw);
  const topic = TOPICS.find((t) => t.match.test(text));
  if (!topic) return undefined;
  const score = (s: GuideSite) => parsed.required.reduce((n, c) => n + (s.yes.includes(c) ? 1 : s.no.includes(c) ? -10 : 0), 0);
  return { title: topic.title, answer: topic.answer, sites: [...topic.sites].sort((a, b) => score(b) - score(a)) };
}
export const guideUrls = (): string[] => TOPICS.flatMap((t) => t.sites.map((s) => s.url));
