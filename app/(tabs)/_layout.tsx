import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TAB_ACTIVE_COLOR = '#0B3A6E';
const TAB_INACTIVE_COLOR = '#475569';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#0B3A6E' },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: {
          fontSize: 20,
          fontWeight: '700',
        },
        headerShadowVisible: false,
        tabBarActiveTintColor: TAB_ACTIVE_COLOR,
        tabBarInactiveTintColor: TAB_INACTIVE_COLOR,
        tabBarLabelStyle: {
          fontSize: 13,
          fontWeight: '600',
        },
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#CBD5E1',
          borderTopWidth: 1,
          height: 60 + bottomPadding,
          paddingTop: 6,
          paddingBottom: bottomPadding,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Beranda',
          headerTitle: 'Lapor TRC',
          tabBarIcon: ({ size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'home' : 'home-outline'}
              size={size}
              color={focused ? TAB_ACTIVE_COLOR : TAB_INACTIVE_COLOR}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="laporan"
        options={{
          title: 'Laporan',
          headerTitle: 'Laporan Hari Ini',
          tabBarIcon: ({ size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'clipboard-text' : 'clipboard-text-outline'}
              size={size}
              color={focused ? TAB_ACTIVE_COLOR : TAB_INACTIVE_COLOR}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="akun"
        options={{
          title: 'Akun',
          headerTitle: 'Akun',
          tabBarIcon: ({ size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'account' : 'account-outline'}
              size={size}
              color={focused ? TAB_ACTIVE_COLOR : TAB_INACTIVE_COLOR}
            />
          ),
        }}
      />
    </Tabs>
  );
}