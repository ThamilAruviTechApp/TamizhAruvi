import { useConnection } from "@/src/context/ConnectionContext";
import { connect, disconnect } from "@/src/services/api";
import blccWs, { BlccWsStatus } from "@/src/services/blccWebSocket";
import { FirebaseService } from "@/src/services/firebase";
import { SettingsService } from "@/src/services/settings";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Link, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function HomeScreen() {
  const { connectionStatus, isFirebaseSyncEnabled } = useConnection();
  const router = useRouter();

  const [pyStatus, setPyStatus] = useState<BlccWsStatus>(blccWs.getStatus());
  const [mqttHost, setMqttHost] = useState<string>("broker.hivemq.com");
  const [pyHost, setPyHost] = useState<string>("localhost:8765");

  useEffect(() => {
    const unsub = blccWs.addStatusListener((status) => {
      setPyStatus(status);
    });
    SettingsService.getSettings().then((s) => {
      if (s.brokerUrl) {
        const clean =
          s.brokerUrl.replace(/^(ws|wss|mqtt|mqtts):\/\//, "").split("/")[0] ||
          s.brokerUrl;
        setMqttHost(clean);
      }
      if (s.pythonWsUrl) {
        const clean =
          s.pythonWsUrl.replace(/^(ws|wss):\/\//, "").split("/")[0] ||
          s.pythonWsUrl;
        setPyHost(clean);
      }
    });
    return () => {
      unsub();
    };
  }, []);

  const handleConnectAll = async () => {
    try {
      await connect();
      FirebaseService.enableSync();
    } catch (error) {
      console.log("Connect attempt failed:", error);
    }
    try {
      blccWs.connect();
    } catch (error) {
      console.log("Python WS connect attempt failed:", error);
    }
  };

  const handleDisconnectAll = async () => {
    try {
      await disconnect();
    } catch (error) {
      console.log("MQTT disconnect attempt notice:", error);
    }
    try {
      blccWs.disconnect();
    } catch (error) {
      console.log("Python WS disconnect attempt notice:", error);
    }
    // Shut down Firebase sync immediately when MQTT disconnects to avoid passive updates from disconnected nodes
    FirebaseService.disableSync();
  };

  const isMqttOnline = connectionStatus === "connected";
  const isPyOnline = pyStatus === "connected";
  const isAnyOnline = isMqttOnline || isPyOnline || isFirebaseSyncEnabled;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "connected":
        return {
          bg: "#ecfdf5",
          border: "#a7f3d0",
          dot: "#059669",
          text: "#047857",
          label: "CONNECTED",
        };
      case "connecting":
        return {
          bg: "#fffbeb",
          border: "#fde68a",
          dot: "#d97706",
          text: "#b45309",
          label: "CONNECTING",
        };
      default:
        return {
          bg: "#fff1f2",
          border: "#fecdd3",
          dot: "#e11d48",
          text: "#be123c",
          label: "DISCONNECTED",
        };
    }
  };

  const mqttBadge = getStatusBadge(connectionStatus);
  const pyBadge = getStatusBadge(pyStatus);
  const fbBadge = isFirebaseSyncEnabled
    ? {
        bg: "#ecfdf5",
        border: "#a7f3d0",
        dot: "#059669",
        text: "#047857",
        label: "SYNCED",
      }
    : {
        bg: "#fff1f2",
        border: "#fecdd3",
        dot: "#e11d48",
        text: "#be123c",
        label: "DISABLED",
      };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <StatusBar style="dark" />

      {/* Sticky Top Header Bar */}
      <View style={styles.topHeaderBar}>
        {/* Mobile System Tray Simulation */}
        <View style={styles.systemTray}>
          <View style={styles.timeCluster}>
            <Text style={styles.timeText}>09:41</Text>
            <Text style={styles.boltEmoji}>⚡</Text>
          </View>
          <View style={styles.trayRight}>
            <View
              style={[
                styles.pingBadge,
                {
                  backgroundColor: isMqttOnline ? "#ecfdf5" : "#fff1f2",
                  borderColor: isMqttOnline ? "#a7f3d0" : "#fecdd3",
                },
              ]}
            >
              <View
                style={[
                  styles.pingDot,
                  { backgroundColor: isMqttOnline ? "#059669" : "#e11d48" },
                ]}
              />
              <Text
                style={[
                  styles.pingText,
                  { color: isMqttOnline ? "#047857" : "#be123c" },
                ]}
              >
                {isMqttOnline ? "12ms ping" : "offline"}
              </Text>
            </View>
            <FontAwesome name="wifi" size={13} color="#64748b" />
            <Text style={styles.batteryText}>100%</Text>
          </View>
        </View>

        {/* App Title & Settings Bar */}
        <View style={styles.appBar}>
          <View style={styles.appBarLeft}>
            <View style={styles.logoBadgeContainer}>
              <Image
                source={require("@/assets/images/Thamizharuvi_logo.png")}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
            <View>
              <View style={styles.titleRow}>
                <Text style={styles.appTitle}>தமிழருவி</Text>
                <View style={styles.yearBadge}>
                  <Text style={styles.yearBadgeText}>2026</Text>
                </View>
              </View>
              <Text style={styles.appSubtitle}>
                அன்பே உலக மொழி • Stage Controller
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.settingsIconButton}
            onPress={() => router.push("/settings" as any)}
            accessibilityLabel="Settings"
          >
            <FontAwesome name="cog" size={20} color="#334155" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Cultural Hero Banner */}
        <View style={styles.heroBanner}>
          <Image
            source={require("@/assets/images/Thamizharuvi_logo.png")}
            style={styles.heroBgImage}
            resizeMode="cover"
          />
        </View>

        {/* Server Connections Hub */}
        <View style={styles.statusCard}>
          <View style={styles.statusCardHeader}>
            <View style={styles.statusTitleCluster}>
              <View style={styles.routerIconBox}>
                <FontAwesome name="server" size={17} color="#4338ca" />
              </View>
              <View>
                <Text style={styles.statusCardTitle}>Server Connections</Text>
                <Text style={styles.statusCardSubtitle}>
                  Stage mesh & Python cue engines
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.configLink}
              onPress={() => router.push("/settings" as any)}
              accessibilityLabel="Configure Servers"
            >
              <Text style={styles.configLinkText}>Settings</Text>
              <FontAwesome name="cog" size={13} color="#4f46e5" />
            </TouchableOpacity>
          </View>

          {/* MQTT Broker Status Row */}
          <View style={styles.serverRow}>
            <View style={styles.serverLeft}>
              <View
                style={[
                  styles.serverIconCircle,
                  { backgroundColor: "#eef2ff", borderColor: "#c7d2fe" },
                ]}
              >
                <FontAwesome name="wifi" size={13} color="#4338ca" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serverName}>MQTT Broker</Text>
                <Text style={styles.serverDetails} numberOfLines={1}>
                  ESP32 Mesh • {mqttHost}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.statusBadgePill,
                {
                  backgroundColor: mqttBadge.bg,
                  borderColor: mqttBadge.border,
                },
              ]}
            >
              <View
                style={[
                  styles.statusBadgeDot,
                  { backgroundColor: mqttBadge.dot },
                ]}
              />
              <Text style={[styles.statusBadgeText, { color: mqttBadge.text }]}>
                {mqttBadge.label}
              </Text>
            </View>
          </View>

          {/* Python Server Status Row */}
          <View style={styles.serverRow}>
            <View style={styles.serverLeft}>
              <View
                style={[
                  styles.serverIconCircle,
                  { backgroundColor: "#f5f3ff", borderColor: "#ddd6fe" },
                ]}
              >
                <FontAwesome name="music" size={13} color="#7c3aed" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serverName}>Python Server (BLCC)</Text>
                <Text style={styles.serverDetails} numberOfLines={1}>
                  Audio Engine • {pyHost}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.statusBadgePill,
                {
                  backgroundColor: pyBadge.bg,
                  borderColor: pyBadge.border,
                },
              ]}
            >
              <View
                style={[
                  styles.statusBadgeDot,
                  { backgroundColor: pyBadge.dot },
                ]}
              />
              <Text style={[styles.statusBadgeText, { color: pyBadge.text }]}>
                {pyBadge.label}
              </Text>
            </View>
          </View>

          {/* Firebase Cloud Sync Status Row */}
          <View style={styles.serverRow}>
            <View style={styles.serverLeft}>
              <View
                style={[
                  styles.serverIconCircle,
                  { backgroundColor: "#fff7ed", borderColor: "#fed7aa" },
                ]}
              >
                <FontAwesome name="database" size={13} color="#ea580c" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serverName}>Firebase Cloud Sync</Text>
                <Text style={styles.serverDetails} numberOfLines={1}>
                  {isFirebaseSyncEnabled
                    ? "Live Mesh Mirror • Active"
                    : "Passive Updates Blocked • Disabled"}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.statusBadgePill,
                {
                  backgroundColor: fbBadge.bg,
                  borderColor: fbBadge.border,
                },
              ]}
            >
              <View
                style={[
                  styles.statusBadgeDot,
                  { backgroundColor: fbBadge.dot },
                ]}
              />
              <Text style={[styles.statusBadgeText, { color: fbBadge.text }]}>
                {fbBadge.label}
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.syncButtonsRow}>
            <TouchableOpacity
              style={styles.liveSyncButton}
              onPress={handleConnectAll}
              activeOpacity={0.85}
            >
              <FontAwesome name="refresh" size={13} color="#ffffff" />
              <Text style={styles.liveSyncText}>Connect / Sync All</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.safeDisconnectButton}
              onPress={handleDisconnectAll}
              disabled={
                connectionStatus === "disconnected" &&
                pyStatus === "disconnected" &&
                !isFirebaseSyncEnabled
              }
              activeOpacity={0.85}
            >
              <FontAwesome name="ban" size={13} color="#e11d48" />
              <Text style={styles.safeDisconnectText}>Disconnect</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Section Header */}
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Stage & Device Controls</Text>
            <Text style={styles.sectionSubtitle}>
              Direct channel triggers and DMX lighting units
            </Text>
          </View>
          <View style={styles.modulesBadge}>
            <Text style={styles.modulesBadgeText}>6 Modules</Text>
          </View>
        </View>

        {/* 2-Column Device Controls Grid */}
        <View style={styles.devicesGrid}>
          {/* Tile 1: Lamps */}
          <Link href="/lamps" asChild>
            <TouchableOpacity style={styles.lampsCard}>
              <View style={styles.deviceTopRow}>
                <View
                  style={[styles.iconSquare, { backgroundColor: "#f59e0b" }]}
                >
                  <Text style={styles.customEmoji}>🪔</Text>
                </View>
              </View>
              <Text style={styles.deviceTitle}>Lamps</Text>
              <View style={styles.deviceFooter}>
                <View style={styles.sliderHeader}>
                  <Text style={styles.sliderLabel}>Intensity</Text>
                  <Text style={[styles.sliderValue, { color: "#d97706" }]}>
                    85%
                  </Text>
                </View>
                <View style={styles.sliderTrack}>
                  <View
                    style={[
                      styles.sliderFill,
                      { width: "85%", backgroundColor: "#f59e0b" },
                    ]}
                  />
                </View>
              </View>
            </TouchableOpacity>
          </Link>

          {/* Tile 2: Backstage LEDs */}
          <Link href="/backstage" asChild>
            <TouchableOpacity style={styles.backstageCard}>
              <View style={styles.deviceTopRow}>
                <View
                  style={[styles.iconSquare, { backgroundColor: "#0284c7" }]}
                >
                  <FontAwesome name="th-large" size={24} color="#ffffff" />
                </View>
              </View>
              <Text style={styles.deviceTitle}>Backstage LEDs</Text>
              <View style={styles.deviceFooter}>
                <View style={styles.swatchRow}>
                  <View style={styles.dotsRow}>
                    <View
                      style={[styles.colorDot, { backgroundColor: "#22d3ee" }]}
                    />
                    <View
                      style={[styles.colorDot, { backgroundColor: "#a855f7" }]}
                    />
                    <View
                      style={[styles.colorDot, { backgroundColor: "#fbbf24" }]}
                    />
                  </View>
                  <View style={styles.presetTag}>
                    <Text style={styles.presetTagText}>Ceremony Teal</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          </Link>

          {/* Tile 3: Book Launch */}
          <Link href="/motor" asChild>
            <TouchableOpacity style={styles.motorCard}>
              <View style={styles.deviceTopRow}>
                <View
                  style={[styles.iconSquare, { backgroundColor: "#059669" }]}
                >
                  <FontAwesome name="book" size={26} color="#ffffff" />
                </View>
              </View>
              <Text style={styles.deviceTitle}>Book Launch</Text>
              <View style={styles.deviceFooter}>
                <View style={styles.sliderHeader}>
                  <Text style={styles.sliderLabel}>Pos: Open</Text>
                  <Text style={[styles.sliderValue, { color: "#047857" }]}>
                    100% Retracted
                  </Text>
                </View>
                <View style={styles.sliderTrack}>
                  <View
                    style={[
                      styles.sliderFill,
                      { width: "100%", backgroundColor: "#059669" },
                    ]}
                  />
                </View>
              </View>
            </TouchableOpacity>
          </Link>

          {/* Tile 4: Photo Booth */}
          <Link href="/photobooth" asChild>
            <TouchableOpacity style={styles.photoboothCard}>
              <View style={styles.deviceTopRow}>
                <View
                  style={[styles.iconSquare, { backgroundColor: "#ea580c" }]}
                >
                  <FontAwesome name="camera" size={24} color="#ffffff" />
                </View>
              </View>
              <Text style={styles.deviceTitle}>Photo Booth</Text>
              <View style={styles.deviceFooter}>
                <View style={styles.triggerButton}>
                  <Text style={styles.triggerButtonText}>Trigger Capture</Text>
                </View>
              </View>
            </TouchableOpacity>
          </Link>

          {/* Tile 5: King Control */}
          <Link href="/kingcontrol" asChild>
            <TouchableOpacity style={styles.kingCard}>
              <View style={styles.deviceTopRow}>
                <View
                  style={[styles.iconSquare, { backgroundColor: "#d97706" }]}
                >
                  <FontAwesome name="star" size={26} color="#ffffff" />
                </View>
              </View>
              <Text style={styles.deviceTitle}>King Control</Text>
              <View style={styles.deviceFooter}>
                <View style={styles.fireRoyalButton}>
                  <FontAwesome name="play-circle" size={14} color="#ffffff" />
                  <Text style={styles.fireRoyalText}>Fire Royal Cue</Text>
                </View>
              </View>
            </TouchableOpacity>
          </Link>

          {/* Tile 6: BLCC Cue */}
          <Link href="/blcc" asChild>
            <TouchableOpacity style={styles.blccCard}>
              <View style={styles.deviceTopRow}>
                <View
                  style={[styles.iconSquare, { backgroundColor: "#7c3aed" }]}
                >
                  <FontAwesome name="music" size={24} color="#ffffff" />
                </View>
              </View>
              <Text style={styles.deviceTitle}>BLCC Cue</Text>
              <View style={styles.deviceFooter}>
                <View style={styles.executeButton}>
                  <Text style={styles.executeButtonText}>Execute Cue 04</Text>
                </View>
              </View>
            </TouchableOpacity>
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 16,
  },

  // Sticky Top Bar
  topHeaderBar: {
    backgroundColor: "#ffffff",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  systemTray: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  timeCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1e293b",
  },
  boltEmoji: {
    fontSize: 11,
  },
  trayRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  pingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pingText: {
    fontSize: 10,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontWeight: "700",
  },
  batteryText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },

  // App Bar
  appBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  appBarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBadgeContainer: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#4338ca",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#4338ca",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  logoImage: {
    width: 32,
    height: 32,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  appTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  yearBadge: {
    backgroundColor: "#eef2ff",
    borderWidth: 1,
    borderColor: "#c7d2fe",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  yearBadgeText: {
    color: "#4338ca",
    fontSize: 11,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  appSubtitle: {
    fontSize: 10,
    color: "#64748b",
    fontWeight: "600",
    letterSpacing: 0.4,
    marginTop: 1,
  },
  settingsIconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },

  // Cultural Hero Banner
  heroBanner: {
    height: 125,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#2e2b6b",
    marginBottom: 14,
    position: "relative",
    borderWidth: 1,
    borderColor: "rgba(129, 140, 248, 0.35)",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  heroBgImage: {
    width: "100%",
    height: "100%",
    opacity: 1,
  },

  // Server Connections Card
  statusCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statusCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  statusTitleCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  routerIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#eef2ff",
    borderWidth: 1,
    borderColor: "#e0e7ff",
    alignItems: "center",
    justifyContent: "center",
  },
  statusCardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  statusCardSubtitle: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "500",
  },
  configLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  configLinkText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#4f46e5",
  },

  // Server Rows
  serverRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 8,
  },
  serverLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  serverIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  serverName: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 1,
  },
  serverDetails: {
    fontSize: 10,
    color: "#64748b",
    fontWeight: "500",
  },
  statusBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusBadgeText: {
    fontSize: 9.5,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  // Sync / Action Buttons
  syncButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
  liveSyncButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#059669",
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  liveSyncText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  safeDisconnectButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#fecdd3",
    paddingVertical: 10,
    borderRadius: 12,
  },
  safeDisconnectText: {
    color: "#be123c",
    fontSize: 12,
    fontWeight: "700",
  },

  // Section Header
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "500",
  },
  modulesBadge: {
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#fde68a",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  modulesBadgeText: {
    color: "#92400e",
    fontSize: 11,
    fontWeight: "800",
  },

  // 2-Column Grid
  devicesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  lampsCard: {
    width: "48%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: "#fde68a",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: "space-between",
  },
  backstageCard: {
    width: "48%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: "#bae6fd",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: "space-between",
  },
  motorCard: {
    width: "48%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: "#a7f3d0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: "space-between",
  },
  photoboothCard: {
    width: "48%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: "#fed7aa",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: "space-between",
  },
  kingCard: {
    width: "48%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: "#fde68a",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: "space-between",
  },
  blccCard: {
    width: "48%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: "#ddd6fe",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: "space-between",
  },

  deviceTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  iconSquare: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  customEmoji: {
    fontSize: 28,
  },
  deviceTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.2,
    marginTop: 2,
    marginBottom: 8,
  },

  // Card Controls & Footers
  deviceFooter: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  sliderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  sliderLabel: {
    fontSize: 10,
    color: "#64748b",
    fontWeight: "500",
  },
  sliderValue: {
    fontSize: 10,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  sliderTrack: {
    height: 6,
    backgroundColor: "#e2e8f0",
    borderRadius: 999,
    overflow: "hidden",
  },
  sliderFill: {
    height: "100%",
    borderRadius: 999,
  },

  pillToggleActive: {
    width: 36,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#f59e0b",
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: 2,
  },
  pillToggleDotActive: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#ffffff",
  },

  swatchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dotsRow: {
    flexDirection: "row",
    gap: 4,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#ffffff",
  },
  presetTag: {
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  presetTagText: {
    fontSize: 9,
    fontWeight: "700",
    color: "#334155",
  },

  readyBadge: {
    backgroundColor: "#d1fae5",
    borderWidth: 1,
    borderColor: "#6ee7b7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  readyBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#065f46",
    letterSpacing: 0.5,
  },

  stbBadge: {
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stbBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#475569",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  triggerButton: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: "center",
  },
  triggerButtonText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },

  pingAmberDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#f59e0b",
  },
  fireRoyalButton: {
    backgroundColor: "#d97706",
    paddingVertical: 6,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    shadowColor: "#d97706",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  fireRoyalText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "800",
  },

  chBadge: {
    backgroundColor: "#f5f3ff",
    borderWidth: 1,
    borderColor: "#ddd6fe",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  chBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#6d28d9",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  executeButton: {
    backgroundColor: "#f5f3ff",
    borderWidth: 1,
    borderColor: "#ddd6fe",
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: "center",
  },
  executeButtonText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#6d28d9",
  },
});
