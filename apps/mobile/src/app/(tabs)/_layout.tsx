import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { type ColorValue, Pressable, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, themedStyles } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (on: IconName, off: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={22} color={color as string} />;
  };

export default function TabsLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.link,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          height: 68 + insets.bottom,
          paddingTop: 6,
          paddingBottom: 8 + insets.bottom,
        },
        sceneStyle: { backgroundColor: colors.ground },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen
        name="wallet"
        options={{ title: 'Wallet', tabBarIcon: icon('wallet', 'wallet-outline') }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: 'Quick add',
          // The centre slot is an action, not a tab: it opens Quick Add on top.
          tabBarButton: () => (
            <View style={styles.addSlot}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quick add"
                onPress={() => router.push('/quick-add')}
                style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.7 }]}>
                <Ionicons name="add" size={28} color={colors.white} />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="life"
        options={{ title: 'Life', tabBarIcon: icon('calendar', 'calendar-outline') }}
      />
      <Tabs.Screen
        name="insights"
        options={{ title: 'Insights', tabBarIcon: icon('bar-chart', 'bar-chart-outline') }}
      />
    </Tabs>
  );
}

const styles = themedStyles(() => ({
  addSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  addButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
