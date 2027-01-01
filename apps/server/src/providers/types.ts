export interface WebHit {
  title: string;
  url: string;
  snippet: string;
  logoUrl?: string;
}
export interface VideoHit {
  title: string;
  url: string;
  snippet: string;
  channel?: string;
  thumbnailUrl?: string;
  publishedAt?: string;
  duration?: string;
}
/** À implémenter pour brancher un autre moteur de recherche. Rien d'autre n'est à modifier. */
export interface SearchProvider {
  readonly name: string;
  web(query: string, count: number): Promise<WebHit[]>;
  videos(query: string, count: number): Promise<VideoHit[]>;
}
/** Confirme des vidéos auprès de leur plateforme. Les identifiants absents de la réponse n'existent pas. */
export interface VideoDirectory {
  lookup(ids: string[]): Promise<Map<string, VideoHit>>;
  search(query: string, count: number): Promise<string[]>;
}
/** Vrai si l'adresse est signalée. Lève une erreur si le service ne répond pas. */
export interface ReputationProvider {
  readonly name: string;
  check(url: string): Promise<{ threats: string[] }>;
}
