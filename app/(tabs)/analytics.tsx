import React, { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { useTodos } from "@/context/TodoContext";
import { useThemeColors } from "@/hooks/use-theme-color";

export default function AnalyticsScreen() {
  const colors = useThemeColors();
  const { todos, completedTodos, deletedTodos, focusSessions } = useTodos();
  const totalTasks = todos.length + completedTodos.length + deletedTodos.length;
  const completionRate = totalTasks ? Math.round((completedTodos.length / totalTasks) * 100) : 0;
  const focusMinutes = focusSessions.reduce((total, session) => total + session.durationMinutes, 0);
  const categoryCounts = useMemo(() => completedTodos.reduce<Record<string, number>>((counts, todo) => { counts[todo.category] = (counts[todo.category] ?? 0) + 1; return counts; }, {}), [completedTodos]);
  const categoryRows = Object.entries(categoryCounts).sort(([, a], [, b]) => b - a).slice(0, 5);

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <BackButton />
      <Text style={[styles.title, { color: colors.text, paddingLeft: 44 }]}>Analytics</Text>
      <Text style={[styles.subtitle, { color: colors.subText }]}>Based on your saved tasks and completed focus sessions.</Text>
      <View style={styles.grid}>
        <Metric label="Completed tasks" value={String(completedTodos.length)} colors={colors} />
        <Metric label="Completion rate" value={`${completionRate}%`} colors={colors} />
        <Metric label="Focus sessions" value={String(focusSessions.length)} colors={colors} />
        <Metric label="Focus minutes" value={String(focusMinutes)} colors={colors} />
      </View>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Completed by category</Text>
      {categoryRows.length === 0 ? <Text style={[styles.empty, { color: colors.subText }]}>Complete a task to see category patterns.</Text> : categoryRows.map(([category, count]) => <View key={category} style={[styles.row, { borderBottomColor: colors.border }]}><Text style={[styles.rowText, { color: colors.text }]}>{category}</Text><Text style={[styles.rowValue, { color: colors.tint }]}>{count}</Text></View>)}
      <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 24 }]}>Data snapshot</Text>
      <Text style={[styles.note, { color: colors.subText }]}>{todos.length} active, {deletedTodos.length} deleted, and {completedTodos.length} completed task records are currently stored on this device.</Text>
    </ScrollView>
  );
}

function Metric({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useThemeColors> }) {
  return <View style={[styles.metric, { backgroundColor: colors.card, borderColor: colors.border }]}><Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text><Text style={[styles.metricLabel, { color: colors.subText }]}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 22, paddingTop: 64, paddingBottom: 120 },
  title: { fontSize: 32, fontWeight: "800" },
  subtitle: { fontSize: 14, marginTop: 6, marginBottom: 22 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 28 },
  metric: { width: "48%", borderWidth: 1, borderRadius: 12, padding: 16 },
  metricValue: { fontSize: 28, fontWeight: "800" },
  metricLabel: { fontSize: 13, marginTop: 5 },
  sectionTitle: { fontSize: 18, fontWeight: "700", marginBottom: 10 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 14, borderBottomWidth: 1 },
  rowText: { fontSize: 15 },
  rowValue: { fontSize: 16, fontWeight: "700" },
  empty: { paddingVertical: 12 },
  note: { lineHeight: 21 },
});
