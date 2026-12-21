import { router } from "expo-router";
import React from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useTodos } from "@/context/TodoContext";
import { useThemeColors } from "@/hooks/use-theme-color";

export default function SettingsScreen() {
  const colors = useThemeColors();
  const { resetData } = useTodos();

  function confirmReset() {
    Alert.alert("Reset local data", "This permanently removes active, completed, deleted, and focus-session records from this device.", [{ text: "Cancel", style: "cancel" }, { text: "Reset", style: "destructive", onPress: resetData }]);
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
      <Text style={[styles.subtitle, { color: colors.subText }]}>Simple controls for this device.</Text>
      <Text style={[styles.heading, { color: colors.text }]}>Focus and music</Text>
      <TouchableOpacity style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => router.push("/pomodoro")}><View><Text style={[styles.rowTitle, { color: colors.text }]}>Focus settings</Text><Text style={[styles.rowInfo, { color: colors.subText }]}>Timer controls and Spotify connection</Text></View><Text style={{ color: colors.subText }}>{">"}</Text></TouchableOpacity>
      <Text style={[styles.heading, { color: colors.text }]}>Reminders</Text>
      <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}><View><Text style={[styles.rowTitle, { color: colors.text }]}>Task reminders</Text><Text style={[styles.rowInfo, { color: colors.subText }]}>Permission is requested when a reminder is scheduled.</Text></View></View>
      <Text style={[styles.heading, { color: colors.text }]}>Data management</Text>
      <TouchableOpacity style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={confirmReset}><View><Text style={[styles.rowTitle, { color: colors.danger }]}>Reset local data</Text><Text style={[styles.rowInfo, { color: colors.subText }]}>Delete all records stored on this device</Text></View></TouchableOpacity>
      <Text style={[styles.heading, { color: colors.text }]}>About</Text>
      <Text style={[styles.about, { color: colors.subText }]}>Let’s Focus stores task and productivity data locally. Spotify access is optional and can be disconnected from Focus.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 22, paddingTop: 64, paddingBottom: 120 },
  title: { fontSize: 32, fontWeight: "800" },
  subtitle: { marginTop: 6, marginBottom: 28 },
  heading: { fontSize: 14, fontWeight: "700", marginTop: 18, marginBottom: 10, textTransform: "uppercase" },
  row: { borderWidth: 1, borderRadius: 12, padding: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowTitle: { fontSize: 16, fontWeight: "700" },
  rowInfo: { fontSize: 13, marginTop: 5, maxWidth: 280 },
  about: { lineHeight: 21 },
});
