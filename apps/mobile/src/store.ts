import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSensitive, type CriterionId, type Mode, type Result } from '@findit/core';
import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import type { Accent } from './theme';

/** Tout ce que l'application garde. Ces données restent sur le téléphone. */
export interface HistoryEntry {
  query: string;
  mode?: Mode;
  criteria?: CriterionId[];
  at: number;
}
export interface Favorite {
  result: Result;
  savedAt: number;
}
export interface Settings {
  theme: 'system' | 'light' | 'dark';
  accent: Accent;
  saveHistory: boolean;
  skipSensitive: boolean;
  /** Adresse saisie par l'utilisateur. Vide : celle fournie à la fabrication de l'application. */
  serverUrl: string;
}
interface State {
  ready: boolean;
  deviceId: string;
  settings: Settings;
  history: HistoryEntry[];
  favorites: Favorite[];
}
export const HISTORY_LIMIT = 50;
const KEY = 'findit.v1';
const fresh = (): State => ({
  ready: true, deviceId: randomUUID(), history: [], favorites: [],
  settings: { theme: 'dark', accent: 'blue', saveHistory: true, skipSensitive: true, serverUrl: '' },
});

let state: State = { ...fresh(), ready: false };
const listeners = new Set<() => void>();
let writing: Promise<unknown> = Promise.resolve();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  const { ready: _ready, ...saved } = state;
  const json = JSON.stringify(saved);
  // Écritures l'une après l'autre, pour que la dernière gagne toujours.
  writing = writing.then(() => AsyncStorage.setItem(KEY, json)).catch(() => {});
  listeners.forEach((l) => l());
}

export async function loadStore() {
  const base = fresh();
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<State>;
      const settings = { ...base.settings, ...saved.settings };
      // Version 1.0 : thème jamais choisi, on passe au nouveau thème sombre.
      if (!saved.settings?.accent && settings.theme === 'system') settings.theme = 'dark';
      set({ ...base, ...saved, ready: true, settings });
      return;
    }
  } catch { /* données illisibles : on repart de zéro */ }
  set(base);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useStore = () => useSyncExternalStore(subscribe, () => state, () => state);
export const getStore = () => state;

export const actions = {
  settings: (patch: Partial<Settings>) => set({ settings: { ...state.settings, ...patch } }),
  remember(entry: Omit<HistoryEntry, 'at'>) {
    const { saveHistory, skipSensitive } = state.settings;
    if (!saveHistory || (skipSensitive && isSensitive(entry.query))) return;
    const same = (h: HistoryEntry) => h.query.toLowerCase() === entry.query.toLowerCase();
    set({ history: [{ ...entry, at: Date.now() }, ...state.history.filter((h) => !same(h))].slice(0, HISTORY_LIMIT) });
  },
  forget: (at: number) => set({ history: state.history.filter((h) => h.at !== at) }),
  clearHistory: () => set({ history: [] }),
  toggleFavorite(result: Result) {
    const saved = state.favorites.some((f) => f.result.url === result.url);
    set({ favorites: saved ? state.favorites.filter((f) => f.result.url !== result.url) : [{ result, savedAt: Date.now() }, ...state.favorites] });
    return !saved;
  },
  eraseAll: () => set({ ...fresh(), settings: { ...fresh().settings, serverUrl: state.settings.serverUrl } }),
};
