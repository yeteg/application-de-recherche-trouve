import type { Result } from '@findit/core';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Platform, Share } from 'react-native';
import { toast } from './components/Toast';

const isWeb = (url: string) => /^https?:\/\//i.test(url);

export async function openUrl(url: string) {
  if (!isWeb(url)) return toast('Ce lien ne peut pas être ouvert.');
  try {
    // YouTube s'ouvre dans son application si elle est installée.
    if (Platform.OS === 'web' || /^https:\/\/(?:www\.)?youtu(?:be\.com|\.be)\//.test(url)) await Linking.openURL(url);
    else await WebBrowser.openBrowserAsync(url, { showTitle: true });
  } catch {
    toast('Impossible d\'ouvrir ce lien.');
  }
}
export async function copyUrl(url: string) {
  toast((await Clipboard.setStringAsync(url).catch(() => false)) ? 'Lien copié' : 'La copie a échoué');
}
export async function shareResult(r: Result) {
  try {
    await Share.share({ message: `${r.title}\n${r.url}` });
  } catch {
    toast('Le partage n\'est pas disponible ici.');
  }
}
