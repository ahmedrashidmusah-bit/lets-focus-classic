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

import { router } from "expo-router";

import { useTodos } from "../../context/TodoContext";

import { useThemeColors } from "@/hooks/use-theme-color";

export default function CategoriesScreen() {
  const colors = useThemeColors();

  const { groupedTodos, deleteCategory } = useTodos();

  const [search, setSearch] = useState("");

  // CATEGORY LIST
  const categories = useMemo(() => {
    return Object.keys(groupedTodos).filter((category) =>
      category.toLowerCase().includes(search.toLowerCase()),
    );
  }, [groupedTodos, search]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      {/* TITLE */}
      <Text
        style={[
          styles.title,
          {
            color: colors.text,
          },
        ]}
      >
        Categories
      </Text>

      {/* SEARCH */}
      <TextInput
        style={[
          styles.searchInput,
          {
            backgroundColor: colors.card,

            color: colors.text,

            borderColor: colors.border,
          },
        ]}
        placeholder="Search category..."
        placeholderTextColor={colors.text + "99"}
        value={search}
        onChangeText={setSearch}
      />

      {/* EMPTY */}
      {categories.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text
            style={{
              color: colors.subText,

              fontSize: 18,
            }}
          >
            No categories found
          </Text>
        </View>
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(item) => item}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: 120,
          }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,

                  borderColor: colors.border,
                },
              ]}
              onPress={() =>
                router.push({
                  pathname: "/category/[name]",

                  params: {
                    name: item,
                  },
                })
              }
            >
              <View style={styles.row}>
                <View>
                  <Text
                    style={[
                      styles.categoryText,
                      {
                        color: colors.text,
                      },
                    ]}
                  >
                    {item}
                  </Text>

                  <Text
                    style={{
                      color: colors.subText,

                      marginTop: 6,
                    }}
                  >
                    {groupedTodos[item]?.length} tasks
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => {
                    Alert.alert(
                      "Delete Category",
                      `Delete "${item}" and all its tasks?`,
                      [
                        {
                          text: "Cancel",
                          style: "cancel",
                        },

                        {
                          text: "Delete",
                          style: "destructive",

                          onPress: () => {
                            deleteCategory(item);
                          },
                        },
                      ],
                    );
                  }}
                >
                  <Text style={styles.deleteText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,

    padding: 20,

    paddingTop: 60,
  },

  title: {
    fontSize: 32,

    fontWeight: "bold",

    marginBottom: 20,
  },

  searchInput: {
    borderWidth: 1.5,

    borderRadius: 16,

    padding: 15,

    fontSize: 16,

    marginBottom: 20,
  },

  card: {
    borderWidth: 1.5,

    borderRadius: 18,

    padding: 18,

    marginBottom: 16,
  },

  row: {
    flexDirection: "row",

    justifyContent: "space-between",

    alignItems: "center",
  },

  categoryText: {
    fontSize: 22,

    fontWeight: "bold",

    textTransform: "capitalize",
  },

  deleteButton: {
    backgroundColor: "crimson",

    paddingHorizontal: 14,

    paddingVertical: 10,

    borderRadius: 12,
  },

  deleteText: {
    color: "white",

    fontWeight: "bold",
  },

  emptyBox: {
    flex: 1,

    justifyContent: "center",

    alignItems: "center",
  },
});
