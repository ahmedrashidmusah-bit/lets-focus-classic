import { router } from "expo-router";
import React from "react";
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useTodos } from "@/context/TodoContext";
import { useThemeColors } from "@/hooks/use-theme-color";

export default function TasksScreen() {
  const colors = useThemeColors();
  const { todos, deleteTodo, completeTodo, setSelectedTask, setAutoStartPomodoro } = useTodos();

  function focusTask(task: (typeof todos)[number]) {
    setSelectedTask(task);
    setAutoStartPomodoro(true);
    router.push("/pomodoro");
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View><Text style={[styles.title, { color: colors.text }]}>Tasks</Text><Text style={[styles.subtitle, { color: colors.subText }]}>{todos.length} active tasks</Text></View>
        <TouchableOpacity style={[styles.addButton, { backgroundColor: colors.tint }]} onPress={() => router.push("/create")}><Text style={styles.addText}>+ Add</Text></TouchableOpacity>
      </View>
      <TouchableOpacity style={[styles.categoryLink, { borderColor: colors.border }]} onPress={() => router.push("/categories")}><Text style={[styles.categoryText, { color: colors.text }]}>Browse categories</Text><Text style={{ color: colors.subText }}>{">"}</Text></TouchableOpacity>
      <FlatList
        data={todos}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={[styles.empty, { color: colors.subText }]}>No active tasks. Add one to get started.</Text>}
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.taskTitle, { color: colors.text }]}>{item.text}</Text>
            <Text style={[styles.info, { color: colors.subText }]}>{item.category}  |  {new Date(item.date).toLocaleString()}</Text>
            <View style={styles.actions}>
              <TouchableOpacity onPress={() => completeTodo(item.id)}><Text style={[styles.action, { color: colors.success }]}>Complete</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => focusTask(item)}><Text style={[styles.action, { color: colors.tint }]}>Focus</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => router.push({ pathname: "/create", params: { editId: item.id } })}><Text style={[styles.action, { color: colors.text }]}>Edit</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => Alert.alert("Delete task", "Move this task to History?", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => deleteTodo(item.id) }])}><Text style={[styles.action, { color: colors.danger }]}>Delete</Text></TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 62 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  title: { fontSize: 32, fontWeight: "800" },
  subtitle: { marginTop: 4 },
  addButton: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10 },
  addText: { color: "white", fontWeight: "700" },
  categoryLink: { borderWidth: 1, borderRadius: 10, padding: 14, flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
  categoryText: { fontWeight: "600" },
  list: { paddingBottom: 120, gap: 12 },
  card: { borderWidth: 1, borderRadius: 12, padding: 16 },
  taskTitle: { fontSize: 17, fontWeight: "700" },
  info: { marginTop: 7, fontSize: 13 },
  actions: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
  action: { fontWeight: "700", fontSize: 13 },
  empty: { textAlign: "center", marginTop: 50, fontSize: 16 },
});
