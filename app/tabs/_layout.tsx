import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type TabConfig = {
  name: string;
  title: string;
  headerTitle: string;
  activeIcon: IconName;
  inactiveIcon: IconName;
};

const COLORS = {
  primary: '#0B3A6E',
  inactive: '#475569',
  surface: '#FFFFFF',
  border: '#CBD5E1',
} as const;

const LAYOUT = {
  tabBarBaseHeight: 60,
  tabBarTopPadding: 6,
  minBottomPadding: 8,
} as const;

const TABS: TabConfig[] = [
  {
    name: 'index',
    title: 'Beranda',
    headerTitle: 'Lapor TRC',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
  },
  {
    name: 'laporan',
    title: 'Laporan',
    headerTitle: 'Laporan Hari Ini',
    activeIcon: 'clipboard-text',
    inactiveIcon: 'clipboard-text-outline',
  },
  {
    name: 'akun',
    title: 'Akun',
    headerTitle: 'Akun',
    activeIcon: 'account',
    inactiveIcon: 'account-outline',
  },
];

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, LAYOUT.minBottomPadding);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: COLORS.surface,
        headerTitleStyle: {
          fontSize: 20,
          fontWeight: '700',
        },
        headerShadowVisible: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.inactive,
        tabBarLabelStyle: {
          fontSize: 13,
          fontWeight: '600',
        },
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: LAYOUT.tabBarBaseHeight + bottomPadding,
          paddingTop: LAYOUT.tabBarTopPadding,
          paddingBottom: bottomPadding,
        },
      }}
    >
      {TABS.map(({ name, title, headerTitle, activeIcon, inactiveIcon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            headerTitle,
            tabBarIcon: ({ focused, size }) => (
              <MaterialCommunityIcons
                name={focused ? activeIcon : inactiveIcon}
                size={size}
                color={focused ? COLORS.primary : COLORS.inactive}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}