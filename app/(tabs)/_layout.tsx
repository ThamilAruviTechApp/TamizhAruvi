import { ConnectionChip } from '@/src/components/ConnectionChip';
import { useMqtt } from '@/src/hooks/useMqtt';
import { Theme } from '@/src/utils/theme';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// You can explore the built-in icon families and icons on the web at https://icons.expo.fyi/
function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
}) {
  return <FontAwesome size={22} style={{ marginBottom: -3 }} {...props} />;
}

export default function TabLayout() {
  const { connectionStatus } = useMqtt();

  return (
    <SafeAreaView 
      style={{ flex: 1, backgroundColor: Theme.colors.surface }} 
      edges={Platform.OS === 'android' ? ['bottom'] : ['top', 'bottom']}
    >
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Theme.colors.primary,
          tabBarInactiveTintColor: Theme.colors.textSecondary,
          tabBarStyle: {
            backgroundColor: Theme.colors.surface,
            borderTopColor: Theme.colors.border,
            borderTopWidth: 1,
            paddingTop: 8,
            paddingBottom: Platform.OS === 'android' ? 12 : 8,
            paddingHorizontal: 8,
            height: Platform.OS === 'android' ? 75 : 65,
            elevation: 8,
            shadowColor: Theme.colors.shadow,
            shadowOffset: { width: 0, height: -2 },
            shadowOpacity: 0.1,
            shadowRadius: 8,
          },
          tabBarLabelStyle: {
            fontFamily: Theme.fonts.family.regular,
            fontSize: Theme.fonts.size.xs,
            fontWeight: Theme.fonts.weight.medium,
            marginTop: 4,
          },
          headerStyle: {
            backgroundColor: Theme.colors.surface,
            elevation: 0,
            shadowOpacity: 0,
            borderBottomWidth: 1,
            borderBottomColor: Theme.colors.border,
          },
          headerTintColor: Theme.colors.text,
          headerTitleStyle: {
            fontFamily: Theme.fonts.family.regular,
            fontWeight: Theme.fonts.weight.semibold,
            fontSize: Theme.fonts.size.lg,
          },
          headerShown: true,
        }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
          headerRight: () => (
            <View style={{ marginRight: 15 }}>
              <ConnectionChip status={connectionStatus} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="lamps"
        options={{
          title: 'Oil Lamps',
          tabBarIcon: ({ color }) => <TabBarIcon name="lightbulb-o" color={color} />,
          headerRight: () => (
            <View style={{ marginRight: 15 }}>
              <ConnectionChip status={connectionStatus} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="backstage"
        options={{
          title: 'Backstage',
          tabBarIcon: ({ color }) => <TabBarIcon name="adjust" color={color} />,
          headerRight: () => (
            <View style={{ marginRight: 15 }}>
              <ConnectionChip status={connectionStatus} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="motor"
        options={{
          title: 'Motor',
          tabBarIcon: ({ color }) => <TabBarIcon name="cog" color={color} />,
          headerRight: () => (
            <View style={{ marginRight: 15 }}>
              <ConnectionChip status={connectionStatus} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="photobooth"
        options={{
          title: 'Photo Booth',
          tabBarIcon: ({ color }) => <TabBarIcon name="camera" color={color} />,
          headerRight: () => (
            <View style={{ marginRight: 15 }}>
              <ConnectionChip status={connectionStatus} />
            </View>
          ),
        }}
      />
    </Tabs>
    </SafeAreaView>
  );
}
