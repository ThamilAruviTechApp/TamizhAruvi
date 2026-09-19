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

function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>["name"];
  color: string;
}) {
  return <FontAwesome size={20} style={{ marginBottom: -2 }} {...props} />;
}

function TabLayout() {
  const { connectionStatus, pythonStatus } = useConnection();
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "#4f46e5",
        tabBarInactiveTintColor: "#64748b",
        tabBarStyle: {
          backgroundColor: "#ffffff",
          borderTopColor: "#e2e8f0",
          borderTopWidth: 1,
          paddingTop: 6,
          paddingBottom: Platform.OS === "android" ? 10 : 8,
          paddingHorizontal: 4,
          height: Platform.OS === "android" ? 68 : 60,
          elevation: 6,
          shadowColor: "#0f172a",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 6,
        },
        tabBarLabelStyle: {
          fontFamily: Theme.fonts.family.regular,
          fontSize: 10,
          fontWeight: "700",
          marginTop: 2,
        },
        headerStyle: {
          backgroundColor: "#ffffff",
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: "#e2e8f0",
        },
        headerTitleStyle: {
          fontFamily: Theme.fonts.family.bold,
          fontSize: 17,
          fontWeight: "800",
          color: "#0f172a",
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
            <ConnectionChip status={connectionStatus} dotOnly label="MQTT" />
            <TouchableOpacity
              onPress={() => router.push("/settings" as any)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="MQTT Settings"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                backgroundColor: "#f1f5f9",
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: "#e2e8f0",
              }}
            >
              <FontAwesome name="cog" size={18} color="#475569" />
            </TouchableOpacity>
          </View>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          headerShown: false,
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="home" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="photobooth"
        options={{
          title: "Photo",
          headerTitle: "Photo Booth Cue",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="camera" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="lamps"
        options={{
          title: "Lamps",
          headerTitle: "மங்கல விளக்கு • Lamps",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="lightbulb-o" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="motor"
        options={{
          title: "Book",
          headerTitle: "Book Launch",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="book" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="backstage"
        options={{
          title: "Backstage",
          headerTitle: "Backstage LED Array",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="sliders" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="kingcontrol"
        options={{
          title: "King",
          headerTitle: "மன்னர் காட்சி • King Cue",
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="star" color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="blcc"
        options={{
          title: "BLCC",
          headerTitle: "BLCC Backdrop Cue",
          headerRight: () => (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginRight: 15,
                gap: 12,
              }}
            >
              <ConnectionChip status={pythonStatus} dotOnly label="Python" />
              <TouchableOpacity
                onPress={() => router.push("/settings" as any)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Server Settings"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  backgroundColor: "#f1f5f9",
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: "#e2e8f0",
                }}
              >
                <FontAwesome
                  name="cog"
                  size={16}
                  color={Theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          ),
          tabBarIcon: ({ color }) => (
            <TabBarIcon name="music" color={String(color)} />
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
        style={{ flex: 1, backgroundColor: "#ffffff" }}
        edges={["bottom"]}
      >
        <TabLayout />
      </SafeAreaView>
    </ConnectionProvider>
  );
}
