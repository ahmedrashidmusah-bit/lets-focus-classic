import React from "react";

import {
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from "react-native";

import { BackButton } from "@/components/BackButton";
import { useThemeColors } from "@/hooks/use-theme-color";
import { useTodos } from "../../context/TodoContext";

export default function HistoryScreen() {
  const { deletedTodos, completedTodos, clearHistory } = useTodos();
  const colors = useThemeColors();

  // CLEAR HISTORY
  function handleClearHistory() {
    Alert.alert("Clear History", "Delete all deleted tasks permanently?", [
      {
        text: "Cancel",
        style: "cancel",
      },

      {
        text: "Delete",
        style: "destructive",

        onPress: () => {
          clearHistory();
        },
      },
    ]);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <BackButton />
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Task History</Text>

        {deletedTodos.length > 0 && (
          <TouchableOpacity
            style={[styles.clearButton, { backgroundColor: colors.danger }]}
            onPress={handleClearHistory}
          >
            <Text style={[styles.clearButtonText, { color: colors.text }]}>
              Clear Deleted
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* EMPTY */}
      {completedTodos.length > 0 && (
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Completed
        </Text>
      )}
      {completedTodos.length > 0 && (
        <FlatList
          data={completedTodos}
          keyExtractor={(item) => `completed-${item.id}`}
          scrollEnabled={false}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Text style={[styles.task, { color: colors.text }]}>
                {item.text}
              </Text>
              <Text style={[styles.info, { color: colors.text }]}>
                Completed:{" "}
                {item.completedAt
                  ? new Date(item.completedAt).toLocaleString()
                  : "Unknown"}
              </Text>
              <Text style={[styles.info, { color: colors.text }]}>
                Category: {item.category}
              </Text>
            </View>
          )}
        />
      )}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Deleted</Text>
      {deletedTodos.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyText, { color: colors.text }]}>
            No deleted tasks
          </Text>
        </View>
      ) : (
        <FlatList
          data={deletedTodos}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingBottom: 120,
          }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Text style={[styles.task, { color: colors.text }]}>
                {item.text}
              </Text>

              <Text style={[styles.info, { color: colors.text }]}>
                Category: {item.category}
              </Text>

              <Text style={[styles.info, { color: colors.text }]}>
                Date: {new Date(item.date).toLocaleDateString()}
              </Text>

              <Text style={[styles.info, { color: colors.text }]}>
                Time: {new Date(item.date).toLocaleTimeString()}
              </Text>

              <Text style={[styles.deletedText, { color: colors.text }]}>
                Deleted: {item.deletedAt}
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f4f4f4",
    paddingHorizontal: 20,
    paddingTop: 60,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    paddingLeft: 44,
  },

  title: {
    fontSize: 32,

    fontWeight: "bold",
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
    marginTop: 8,
  },

  clearButton: {
    backgroundColor: "crimson",

    paddingHorizontal: 16,

    paddingVertical: 10,

    borderRadius: 12,
  },

  clearButtonText: {
    color: "white",

    fontWeight: "bold",
  },

  card: {
    backgroundColor: "#ffe5e5",

    padding: 18,

    borderRadius: 16,

    marginBottom: 16,
  },

  task: {
    fontSize: 20,

    fontWeight: "bold",

    marginBottom: 10,
  },

  info: {
    color: "#444",

    marginBottom: 5,
  },

  deletedText: {
    color: "crimson",

    marginTop: 10,

    fontWeight: "600",
  },

  emptyBox: {
    flex: 1,

    justifyContent: "center",

    alignItems: "center",
  },

  emptyText: {
    fontSize: 18,

    color: "#777",
  },
});
