import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/ui';
import { FONT, useTheme } from '../../theme';

const TABS: [string, string, IconName][] = [['index', 'Recherche', 'search'], ['history', 'Historique', 'clock'], ['favorites', 'Favoris', 'bookmark'], ['settings', 'Réglages', 'sliders']];

export default function TabsLayout() {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.muted, tabBarHideOnKeyboard: true,
      tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line, height: 64 + bottom, paddingTop: 6, paddingBottom: bottom + 6 }, tabBarLabelStyle: { fontFamily: FONT.medium, fontSize: 12 }, sceneStyle: { backgroundColor: c.bg },
    }}>
      {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} size={22} color={color as string} /> }} />)}
    </Tabs>
  );
}
