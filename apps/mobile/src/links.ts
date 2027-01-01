import type { Result } from '@findit/core';
import * as Clipboard from 'expo-clipboard';
import { startActivityAsync } from 'expo-intent-launcher';
import { Linking, Platform, Share } from 'react-native';
import { toast } from './components/Toast';

const isWeb = (url: string) => /^https?:\/\//i.test(url);

export async function openUrl(url: string) {
  if (!isWeb(url)) return toast('Ce lien ne peut pas être ouvert.');
  try {
    // YouTube s'ouvre dans son application si elle est installée.
    if (Platform.OS === 'android' && !/^https:\/\/(?:www\.)?youtu(?:be\.com|\.be)\//.test(url) && (await openInChrome(url))) return;
    await Linking.openURL(url);
  } catch {
    toast('Impossible d\'ouvrir ce lien.');
  }
}
/** Ouvre la page dans l'application Chrome. Renvoie false si Chrome est absent : le navigateur du téléphone prend le relais. */
async function openInChrome(url: string): Promise<boolean> {
  try {
    await startActivityAsync('android.intent.action.VIEW', {
      data: url,
      packageName: 'com.android.chrome',
      className: 'com.google.android.apps.chrome.IntentDispatcher',
      category: 'android.intent.category.BROWSABLE',
      flags: 0x10000000, // FLAG_ACTIVITY_NEW_TASK : Chrome s'ouvre à part, sans bloquer Findit.
    });
    return true;
  } catch {
    return false;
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
