import { ConnectionChip } from "@/src/components/ConnectionChip";
import {
  ConnectionProvider,
  useConnection,
} from "@/src/context/ConnectionContext";
import { Theme } from "@/src/utils/theme";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Tabs, useRouter } from "expo-router";
import React from "react";
import { Platform, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// You can explore the built-in icon families and icons on the web at https://icons.expo.fyi/
function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>["name"];
  color: string;
}) {
  return <FontAwesome size={22} style={{ marginBottom: -3 }} {...props} />;
}

function TabLayout() {
  const { connectionStatus } = useConnection();
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Theme.colors.primary,
        tabBarInactiveTintColor: Theme.colors.textSecondary,
        tabBarStyle: {
          backgroundColor: Theme.colors.surface,
          borderTopColor: Theme.colors.border,
          borderTopWidth: 1,
          paddingTop: 8,
          paddingBottom: Platform.OS === "android" ? 12 : 8,
          paddingHorizontal: 8,
          height: Platform.OS === "android" ? 75 : 65,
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
        headerTitleStyle: {
          fontFamily: Theme.fonts.family.bold,
          fontSize: Theme.fonts.size.lg,
          color: Theme.colors.text,
        },
        headerRight: () => (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginRight: 15,
              gap: 12,
            }}
          >
            <ConnectionChip status={connectionStatus} />
            <TouchableOpacity
              onPress={() => router.push("/settings" as any)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="MQTT Settings"
            >
              <FontAwesome
                name="cog"
                size={20}
                color={Theme.colors.textSecondary}
              />
            </TouchableOpacity>
          </View>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="photobooth"
        options={{
          title: "Photobooth",
          tabBarIcon: ({ color }) => <TabBarIcon name="camera" color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="lamps"
        options={{
          title: "Lamps",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="lightbulb-o" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="motor"
        options={{
          title: "Motor",
          tabBarIcon: ({ color }) => <TabBarIcon name="gears" color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="backstage"
        options={{
          title: "Backstage",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="sliders" color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabLayoutWithProvider() {
  return (
    <ConnectionProvider>
      <SafeAreaView
        style={{ flex: 1, backgroundColor: Theme.colors.surface }}
        edges={["top", "bottom"]}
      >
        <TabLayout />
      </SafeAreaView>
    </ConnectionProvider>
  );
}
