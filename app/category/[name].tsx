import { router, Stack, useLocalSearchParams } from "expo-router";

import React, { useMemo, useState } from "react";

import {
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { BackButton } from "@/components/BackButton";
import { useTodos } from "@/context/TodoContext";
import { useColorScheme } from "@/hooks/use-color-scheme";

export default function CategoryScreen() {
  const { name } = useLocalSearchParams();

  const colorScheme = useColorScheme();

  const isDark = colorScheme === "dark";

  const colors = {
    background: isDark ? "#111" : "#f2f2f2",

    card: isDark ? "#1e1e1e" : "white",

    text: isDark ? "white" : "#111",

    subText: isDark ? "#aaa" : "#555",

    input: isDark ? "#2a2a2a" : "white",
  };

  const {
    todos,
    deleteTodo,
    deleteCategory,
    setSelectedTask,
    setAutoStartPomodoro,
  } = useTodos();

  const [search, setSearch] = useState("");

  // FILTER TASKS
  const categoryTodos = useMemo(() => {
    return todos.filter((todo) => {
      const matchesCategory =
        todo.category.trim().toLowerCase() ===
        decodeURIComponent(String(name)).trim().toLowerCase();

      const matchesSearch = todo.text
        .toLowerCase()
        .includes(search.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [todos, name, search]);

  // DELETE CATEGORY
  function handleDeleteCategory() {
    Alert.alert(
      "Delete Category",
      `Are you sure you want to delete "${String(name)}" and all its tasks?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },

        {
          text: "Delete",
          style: "destructive",

          onPress: () => {
            deleteCategory(String(name));

            router.back();
          },
        },
      ],
    );
  }
  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />

      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.background,
          },
        ]}
      >
        <BackButton />
        {/* HEADER */}
        <View style={styles.header}>
          <Text
            style={[
              styles.title,
              {
                color: colors.text,
                paddingLeft: 44,
              },
            ]}
          >
            {String(name)}
          </Text>

          <TouchableOpacity
            style={styles.deleteCategoryBtn}
            onPress={handleDeleteCategory}
          >
            <Text style={styles.deleteCategoryText}>Delete Category</Text>
          </TouchableOpacity>
        </View>

        {/* SEARCH */}
        <TextInput
          placeholder="Search tasks..."
          placeholderTextColor={colors.subText}
          value={search}
          onChangeText={setSearch}
          style={[
            styles.searchInput,
            {
              backgroundColor: colors.input,

              color: colors.text,
            },
          ]}
        />

        {/* TASKS */}
        <FlatList
          data={categoryTodos}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Text
              style={{
                color: colors.subText,

                marginTop: 40,

                textAlign: "center",

                fontSize: 16,
              }}
            >
              No tasks found
            </Text>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                },
              ]}
            >
              {/* TASK */}
              <Text
                style={[
                  styles.taskTitle,
                  {
                    color: colors.text,
                  },
                ]}
              >
                {item.text}
              </Text>

              {/* DATE */}
              <Text
                style={[
                  styles.info,
                  {
                    color: colors.subText,
                  },
                ]}
              >
                Date: {new Date(item.date).toLocaleDateString()}
              </Text>

              {/* TIME */}
              <Text
                style={[
                  styles.info,
                  {
                    color: colors.subText,
                  },
                ]}
              >
                Time: {new Date(item.date).toLocaleTimeString()}
              </Text>

              {/* REPEAT */}
              <Text
                style={[
                  styles.info,
                  {
                    color: colors.subText,
                  },
                ]}
              >
                Repeat: {item.repeat}
              </Text>

              {/* BUTTONS */}
              <View style={styles.row}>
                {/* EDIT */}
                <TouchableOpacity
                  style={styles.editBtn}
                  onPress={() => {
                    router.push({
                      pathname: "/create",

                      params: {
                        editId: item.id,
                      },
                    });
                  }}
                >
                  <Text style={styles.btnText}>Edit</Text>
                </TouchableOpacity>

                {/* DELETE */}
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => deleteTodo(item.id)}
                >
                  <Text style={styles.btnText}>Delete</Text>
                </TouchableOpacity>

                {/* FOCUS */}
                <TouchableOpacity
                  style={styles.focusBtn}
                  onPress={() => {
                    setSelectedTask(item);

                    setAutoStartPomodoro(true);

                    router.push("/pomodoro");
                  }}
                >
                  <Text style={styles.btnText}>Focus</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,

    padding: 20,

    paddingTop: 60,
  },

  header: {
    marginBottom: 20,
  },

  title: {
    fontSize: 32,

    fontWeight: "bold",

    marginBottom: 12,
  },

  deleteCategoryBtn: {
    backgroundColor: "crimson",

    padding: 12,

    borderRadius: 12,

    alignSelf: "flex-start",
  },

  deleteCategoryText: {
    color: "white",

    fontWeight: "bold",
  },

  searchInput: {
    padding: 14,

    borderRadius: 14,

    marginBottom: 20,

    fontSize: 16,
  },

  card: {
    padding: 18,

    borderRadius: 18,

    marginBottom: 16,
  },

  taskTitle: {
    fontSize: 22,

    fontWeight: "bold",

    marginBottom: 10,
  },

  info: {
    marginBottom: 5,

    fontSize: 15,
  },

  row: {
    flexDirection: "row",

    gap: 10,

    marginTop: 16,

    flexWrap: "wrap",
  },

  editBtn: {
    backgroundColor: "orange",

    paddingVertical: 10,

    paddingHorizontal: 16,

    borderRadius: 10,
  },

  deleteBtn: {
    backgroundColor: "crimson",

    paddingVertical: 10,

    paddingHorizontal: 16,

    borderRadius: 10,
  },

  focusBtn: {
    backgroundColor: "green",

    paddingVertical: 10,

    paddingHorizontal: 16,

    borderRadius: 10,
  },

  btnText: {
    color: "white",

    fontWeight: "bold",
  },
});
