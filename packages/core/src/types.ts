export const CRITERIA = ['free', 'no_signup', 'no_subscription', 'french', 'no_download'] as const;
export type CriterionId = (typeof CRITERIA)[number];
export type Mode = 'web' | 'video';

export const CRITERION_LABEL: Record<CriterionId, string> = {
  free: 'Gratuit',
  no_signup: 'Sans inscription',
  no_subscription: 'Sans abonnement',
  french: 'En français',
  no_download: 'Sans téléchargement',
};

export interface ParsedQuery {
  raw: string;
  mode: Mode;
  /** La demande débarrassée des formules de politesse et des critères. */
  subject: string;
  required: CriterionId[];
  optional: CriterionId[];
  /** Requêtes à envoyer au moteur de recherche, de la plus précise à la plus large. */
  queries: string[];
}

/** yes : prouvé. partial : vrai avec des limites. no : contredit. unknown : aucune preuve. */
export type CheckStatus = 'yes' | 'partial' | 'no' | 'unknown';
export type Confidence = 'high' | 'medium' | 'low' | 'none';

export interface Evidence {
  quote: string;
  url: string;
}
export interface Check {
  criterion: CriterionId;
  status: CheckStatus;
  confidence: Confidence;
  note: string;
  evidence?: Evidence;
}
/** Informations données même quand elles ne sont pas demandées. */
export interface Facts {
  trialOnly: CheckStatus;
  paidFeatures: CheckStatus;
  /** « yes » : la page a répondu normalement à notre serveur, situé à l'endroit indiqué dans `reachableFrom`. */
  reachable: CheckStatus;
  reachableFrom?: string;
}

/** match : conforme. partial : partiellement. unverified : non vérifié. excluded : contredit un critère obligatoire. none : aucun critère demandé. */
export type Category = 'match' | 'partial' | 'unverified' | 'excluded' | 'none';

export type SafetyLevel = 'low' | 'suspicious' | 'high' | 'unavailable';
export interface SafetySignal {
  id: string;
  label: string;
  state: 'ok' | 'warn' | 'bad' | 'unknown';
}
export interface Safety {
  level: SafetyLevel;
  signals: SafetySignal[];
  checkedAt: string;
}

export interface WebResult {
  kind: 'web';
  id: string;
  title: string;
  description: string;
  url: string;
  domain: string;
  logoUrl?: string;
  serviceType?: string;
  category: Category;
  checks: Check[];
  facts: Facts;
  safety: Safety;
  verifiedAt?: string;
}
export interface VideoResult {
  kind: 'video';
  id: string;
  title: string;
  description: string;
  url: string;
  domain: string;
  channel?: string;
  thumbnailUrl?: string;
  publishedAt?: string;
  duration?: string;
  /** Existence confirmée par l'API officielle YouTube. */
  confirmed: boolean;
  safety: Safety;
  verifiedAt?: string;
}
export type Result = WebResult | VideoResult;

export interface Quota {
  plan: 'free' | 'premium';
  used: number;
  limit: number;
}
export interface SearchResponse {
  parsed: ParsedQuery;
  results: Result[];
  quota: Quota;
  /** Ce qui n'a pas pu être fait, à afficher tel quel. */
  warnings: string[];
}
export interface ServerStatus {
  webSearch: boolean;
  videoConfirm: boolean;
  ai: boolean;
  reputation: boolean;
  billing: boolean;
}
export interface ApiError {
  error: 'not_configured' | 'quota_exceeded' | 'busy' | 'invalid' | 'premium_required' | 'upstream' | 'internal';
  message: string;
}
export const REPORT_REASONS = {
  dead_link: 'Le lien ne fonctionne pas',
  wrong_criteria: 'Un critère affiché est faux',
  off_topic: 'Sans rapport avec ma recherche',
  dangerous: 'Le site me semble dangereux',
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
