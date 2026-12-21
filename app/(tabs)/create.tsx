import { BackButton } from "@/components/BackButton";
import { useColorScheme } from "@/hooks/use-color-scheme";
import DateTimePicker from "@react-native-community/datetimepicker";

import * as Notifications from "expo-notifications";

import { router, useLocalSearchParams } from "expo-router";

import React, { useEffect, useMemo, useRef, useState } from "react";

import {
    Alert,
    Animated,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { RepeatType, useTodos } from "@/context/TodoContext";
import {
    cancelTaskNotifications,
    scheduleTaskNotifications,
} from "@/services/notifications";
import {
    recurrenceFromTask,
    scheduleSummary,
    WEEKDAY_NAMES,
} from "@/utils/recurrence";

// NOTIFICATION HANDLER
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function CreateScreen() {
  const { editId, plannerDate } = useLocalSearchParams<{
    editId?: string;
    plannerDate?: string;
  }>();

  const colorScheme = useColorScheme();

  const isDark = colorScheme === "dark";

  const colors = {
    background: isDark ? "#111" : "#f2f2f2",

    card: isDark ? "#1e1e1e" : "white",

    text: isDark ? "white" : "#111",

    subText: isDark ? "#aaa" : "#666",

    input: isDark ? "#2a2a2a" : "white",
  };

  const { todos, addTodo, updateTodo, setTaskNotificationIds } = useTodos();

  // FIND TASK BEING EDITED
  const editingTask = useMemo(() => {
    return todos.find((todo) => todo.id === editId);
  }, [editId, todos]);

  // STATES
  const [text, setText] = useState("");

  const [category, setCategory] = useState("");

  const [repeatType, setRepeatType] = useState<RepeatType>("none");

  const [repeatDays, setRepeatDays] = useState<number[]>([]);

  const [repeatIntervalWeeks, setRepeatIntervalWeeks] = useState(1);

  const [durationMinutes, setDurationMinutes] = useState("");

  const [selectedDate, setSelectedDate] = useState(() =>
    plannerDate ? new Date(plannerDate) : new Date(),
  );

  const [showDatePicker, setShowDatePicker] = useState(false);

  const [showTimePicker, setShowTimePicker] = useState(false);

  const [showToast, setShowToast] = useState(false);

  const [notificationsAllowed, setNotificationsAllowed] = useState(false);

  const toastOpacity = useRef(new Animated.Value(0)).current;

  // PREFILL EDIT DATA
  useEffect(() => {
    if (editingTask) {
      setText(editingTask.text);

      setCategory(editingTask.category);

      const savedRecurrence = recurrenceFromTask(editingTask);
      setRepeatType(savedRecurrence.repeatType);
      setRepeatDays(savedRecurrence.repeatDays);
      setRepeatIntervalWeeks(savedRecurrence.repeatIntervalWeeks);
      setDurationMinutes(editingTask.durationMinutes?.toString() ?? "");

      setSelectedDate(new Date(editingTask.date));
    }
  }, [editingTask]);

  // TOAST ANIMATION
  function triggerToast() {
    setShowToast(true);
    toastOpacity.setValue(0);
    Animated.sequence([
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.delay(2000),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start(() => setShowToast(false));
  }

  function toggleRepeatDay(day: number) {
    setRepeatDays((previous) =>
      previous.includes(day)
        ? previous.filter((value) => value !== day)
        : [...previous, day],
    );
  }

  const repeatOptions: { label: string; value: RepeatType }[] = [
    { label: "Does not repeat", value: "none" },
    { label: "Every day", value: "daily" },
    { label: "Every week", value: "weekly" },
    { label: "Weekdays", value: "weekdays" },
    { label: "Weekends", value: "weekends" },
    { label: "Custom", value: "custom" },
  ];

  function legacyRepeatValue() {
    if (repeatType === "none") return "None";
    if (repeatType === "daily") return "Everyday";
    if (repeatType === "weekly") return WEEKDAY_NAMES[selectedDate.getDay()];
    if (repeatType === "weekdays") return "Weekdays";
    if (repeatType === "weekends") return "Weekends";
    return repeatDays.map((day) => WEEKDAY_NAMES[day]).join(",");
  }

  // NOTIFICATION SETUP
  useEffect(() => {
    async function setupNotifications() {
      const { status } = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });

      if (status !== "granted") {
        return;
      }

      setNotificationsAllowed(true);

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "default",

          importance: Notifications.AndroidImportance.MAX,

          sound: "default",
        });
      }
    }

    setupNotifications();
  }, []);

  // SAVE TASK
  async function handleSaveTask() {
    Keyboard.dismiss();

    if (
      !text.trim() ||
      !category.trim() ||
      (repeatType === "custom" && repeatDays.length === 0)
    ) {
      Alert.alert(
        "Missing details",
        !text.trim()
          ? "Please enter a task name."
          : !category.trim()
            ? "Please enter a category."
            : "Please pick at least one day for a custom repeat.",
      );
      return;
    }

    const repeat = legacyRepeatValue();

    // EDIT
    if (editingTask) {
      await cancelTaskNotifications(editingTask.notificationIds);
      updateTodo(
        editingTask.id,
        text,
        category,
        selectedDate.toISOString(),
        repeat,
        repeatType,
        repeatDays,
        repeatIntervalWeeks,
        Number(durationMinutes) || undefined,
      );

      const notificationIds = await scheduleTaskNotifications(
        editingTask.id,
        text.trim(),
        selectedDate,
        notificationsAllowed,
        { repeatType, repeatDays, repeatIntervalWeeks },
      );
      setTaskNotificationIds(editingTask.id, notificationIds);

      router.back();

      return;
    }

    // CREATE
    const taskId = addTodo(
      text,
      category,
      selectedDate.toISOString(),
      repeat,
      repeatType,
      repeatDays,
      repeatIntervalWeeks,
      Number(durationMinutes) || undefined,
    );

    const notificationIds = await scheduleTaskNotifications(
      taskId,
      text.trim(),
      selectedDate,
      notificationsAllowed,
      { repeatType, repeatDays, repeatIntervalWeeks },
    );
    setTaskNotificationIds(taskId, notificationIds);

    // SHOW TOAST
    triggerToast();

    // CLEAR FORM
    setText("");

    setCategory("");

    setRepeatType("none");

    setRepeatDays([]);

    setRepeatIntervalWeeks(1);

    setDurationMinutes("");

    setSelectedDate(new Date());
  }

  return (
    <View style={{ flex: 1 }}>
      <BackButton />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={[
            styles.container,
            {
              backgroundColor: colors.background,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            style={[
              styles.title,
              {
                color: colors.text,
                paddingLeft: 44,
              },
            ]}
          >
            {editingTask ? "Edit Task" : "Create Task"}
          </Text>

          {/* TASK */}
          <TextInput
            placeholder="Task name..."
            placeholderTextColor={colors.subText}
            value={text}
            onChangeText={setText}
            style={[
              styles.input,
              {
                backgroundColor: colors.input,

                color: colors.text,
              },
            ]}
          />

          {/* CATEGORY */}
          <TextInput
            placeholder="Category..."
            placeholderTextColor={colors.subText}
            value={category}
            onChangeText={setCategory}
            style={[
              styles.input,
              {
                backgroundColor: colors.input,

                color: colors.text,
              },
            ]}
          />

          <TextInput
            placeholder="Duration in minutes (optional)..."
            placeholderTextColor={colors.subText}
            value={durationMinutes}
            onChangeText={(value) =>
              setDurationMinutes(value.replace(/[^0-9]/g, ""))
            }
            keyboardType="number-pad"
            style={[
              styles.input,
              { backgroundColor: colors.input, color: colors.text },
            ]}
          />

          {/* REPEAT */}
          <Text
            style={[
              styles.label,
              {
                color: colors.text,
              },
            ]}
          >
            Repeat
          </Text>

          <View style={styles.repeatRow}>
            {repeatOptions.map((option) => {
              const isSelected = repeatType === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.repeatBtn,
                    isSelected && {
                      backgroundColor: "royalblue",
                    },
                  ]}
                  onPress={() => {
                    setRepeatType(option.value);
                    if (option.value !== "custom") setRepeatDays([]);
                  }}
                >
                  <Text
                    style={{
                      color: isSelected ? "white" : colors.text,
                    }}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {repeatType === "custom" && (
            <View style={styles.repeatRow}>
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const isSelected = repeatDays.includes(day);
                return (
                  <TouchableOpacity
                    key={day}
                    style={[
                      styles.repeatBtn,
                      isSelected && { backgroundColor: "royalblue" },
                    ]}
                    onPress={() => toggleRepeatDay(day)}
                  >
                    <Text style={{ color: isSelected ? "white" : colors.text }}>
                      {WEEKDAY_NAMES[day]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {(repeatType === "weekly" || repeatType === "custom") && (
            <View style={styles.intervalSection}>
              <Text style={[styles.intervalLabel, { color: colors.text }]}>
                Repeats every
              </Text>
              <View style={styles.repeatRow}>
                {[1, 2, 3, 4].map((weeks) => {
                  const isSelected = repeatIntervalWeeks === weeks;
                  return (
                    <TouchableOpacity
                      key={weeks}
                      style={[
                        styles.repeatBtn,
                        isSelected && { backgroundColor: "royalblue" },
                      ]}
                      onPress={() => setRepeatIntervalWeeks(weeks)}
                    >
                      <Text
                        style={{ color: isSelected ? "white" : colors.text }}
                      >
                        {weeks === 1 ? "Every week" : `Every ${weeks} weeks`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* DATE */}
          <TouchableOpacity
            style={[
              styles.dateBtn,
              {
                backgroundColor: colors.input,
              },
            ]}
            onPress={() => setShowDatePicker(true)}
          >
            <Text
              style={{
                color: colors.text,
              }}
            >
              Date: {selectedDate.toLocaleDateString()}
            </Text>
          </TouchableOpacity>

          <View style={[styles.summaryBox, { backgroundColor: colors.input }]}>
            <Text style={[styles.summaryLabel, { color: colors.subText }]}>
              Schedule summary
            </Text>
            <Text style={[styles.summaryText, { color: colors.text }]}>
              {scheduleSummary(
                selectedDate,
                repeatType,
                repeatDays,
                repeatIntervalWeeks,
              )}
            </Text>
          </View>

          {/* TIME */}
          <TouchableOpacity
            style={[
              styles.dateBtn,
              {
                backgroundColor: colors.input,
              },
            ]}
            onPress={() => setShowTimePicker(true)}
          >
            <Text
              style={{
                color: colors.text,
              }}
            >
              Time: {selectedDate.toLocaleTimeString()}
            </Text>
          </TouchableOpacity>

          {/* DATE PICKER */}
          {showDatePicker &&
            (Platform.OS === "android" ? (
              <Modal
                transparent
                animationType="fade"
                visible={showDatePicker}
                onRequestClose={() => setShowDatePicker(false)}
              >
                <View style={styles.pickerOverlay}>
                  <View
                    style={[
                      styles.pickerCard,
                      { backgroundColor: colors.card },
                    ]}
                  >
                    <Text style={[styles.pickerTitle, { color: colors.text }]}>
                      Select Date
                    </Text>
                    <DateTimePicker
                      value={selectedDate}
                      mode="date"
                      display="spinner"
                      textColor={colors.text}
                      onChange={(event, date) => {
                        if (event.type === "set" && date) setSelectedDate(date);
                      }}
                    />
                    <View style={styles.pickerActions}>
                      <TouchableOpacity
                        onPress={() => setShowDatePicker(false)}
                        style={styles.pickerCancel}
                      >
                        <Text
                          style={{ color: colors.subText, fontWeight: "600" }}
                        >
                          Cancel
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setShowDatePicker(false)}
                        style={[
                          styles.pickerConfirm,
                          { backgroundColor: "royalblue" },
                        ]}
                      >
                        <Text style={{ color: "white", fontWeight: "700" }}>
                          Done
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </Modal>
            ) : Platform.OS === "web" ? (
              <View
                style={[
                  styles.pickerCard,
                  { backgroundColor: colors.card, marginBottom: 16 },
                ]}
              >
                <Text style={[styles.pickerTitle, { color: colors.text }]}>
                  Select Date
                </Text>
                {/* Web fallback: datetimepicker does not support web */}
                <input
                  type="date"
                  value={selectedDate.toISOString().slice(0, 10)}
                  onChange={(event) => {
                    const [year, month, day] = event.target.value
                      .split("-")
                      .map(Number);
                    if (!year) return;
                    const next = new Date(selectedDate);
                    next.setFullYear(year, month - 1, day);
                    setSelectedDate(next);
                  }}
                  style={styles.webInput}
                />
                <TouchableOpacity
                  onPress={() => setShowDatePicker(false)}
                  style={[
                    styles.pickerConfirm,
                    {
                      backgroundColor: "royalblue",
                      alignSelf: "flex-end",
                      marginTop: 10,
                      paddingHorizontal: 20,
                    },
                  ]}
                >
                  <Text style={{ color: "white", fontWeight: "700" }}>
                    Done
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display="default"
                onChange={(event, date) => {
                  setShowDatePicker(false);
                  if (date) setSelectedDate(date);
                }}
              />
            ))}

          {/* TIME PICKER */}
          {showTimePicker &&
            (Platform.OS === "android" ? (
              <Modal
                transparent
                animationType="fade"
                visible={showTimePicker}
                onRequestClose={() => setShowTimePicker(false)}
              >
                <View style={styles.pickerOverlay}>
                  <View
                    style={[
                      styles.pickerCard,
                      { backgroundColor: colors.card },
                    ]}
                  >
                    <Text style={[styles.pickerTitle, { color: colors.text }]}>
                      Select Time
                    </Text>
                    <DateTimePicker
                      value={selectedDate}
                      mode="time"
                      display="spinner"
                      textColor={colors.text}
                      onChange={(event, date) => {
                        if (event.type === "set" && date) setSelectedDate(date);
                      }}
                    />
                    <View style={styles.pickerActions}>
                      <TouchableOpacity
                        onPress={() => setShowTimePicker(false)}
                        style={styles.pickerCancel}
                      >
                        <Text
                          style={{ color: colors.subText, fontWeight: "600" }}
                        >
                          Cancel
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setShowTimePicker(false)}
                        style={[
                          styles.pickerConfirm,
                          { backgroundColor: "royalblue" },
                        ]}
                      >
                        <Text style={{ color: "white", fontWeight: "700" }}>
                          Done
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </Modal>
            ) : Platform.OS === "web" ? (
              <View
                style={[
                  styles.pickerCard,
                  { backgroundColor: colors.card, marginBottom: 16 },
                ]}
              >
                <Text style={[styles.pickerTitle, { color: colors.text }]}>
                  Select Time
                </Text>
                {/* Web fallback: datetimepicker does not support web */}
                <input
                  type="time"
                  value={`${String(selectedDate.getHours()).padStart(2, "0")}:${String(selectedDate.getMinutes()).padStart(2, "0")}`}
                  onChange={(event) => {
                    const [hours, minutes] = event.target.value
                      .split(":")
                      .map(Number);
                    if (Number.isNaN(hours)) return;
                    const next = new Date(selectedDate);
                    next.setHours(hours, minutes, 0, 0);
                    setSelectedDate(next);
                  }}
                  style={styles.webInput}
                />
                <TouchableOpacity
                  onPress={() => setShowTimePicker(false)}
                  style={[
                    styles.pickerConfirm,
                    {
                      backgroundColor: "royalblue",
                      alignSelf: "flex-end",
                      marginTop: 10,
                      paddingHorizontal: 20,
                    },
                  ]}
                >
                  <Text style={{ color: "white", fontWeight: "700" }}>
                    Done
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <DateTimePicker
                value={selectedDate}
                mode="time"
                display="default"
                onChange={(event, date) => {
                  setShowTimePicker(false);
                  if (date) setSelectedDate(date);
                }}
              />
            ))}

          {/* SAVE */}
          <TouchableOpacity style={styles.saveBtn} onPress={handleSaveTask}>
            <Text style={styles.saveText}>
              {editingTask ? "Save Changes" : "Create Task"}
            </Text>
          </TouchableOpacity>

          {/* TOAST */}
          {showToast && (
            <Animated.View style={[styles.toast, { opacity: toastOpacity }]}>
              <Text style={styles.toastText}>
                {editingTask ? "✓ Task updated" : "✓ Task created"}
              </Text>
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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

    marginBottom: 25,
  },

  input: {
    padding: 16,

    borderRadius: 14,

    marginBottom: 16,

    fontSize: 16,
  },

  label: {
    fontSize: 18,

    fontWeight: "bold",

    marginBottom: 12,
  },

  repeatRow: {
    flexDirection: "row",

    flexWrap: "wrap",

    gap: 10,

    marginBottom: 25,
  },

  repeatBtn: {
    paddingVertical: 10,

    paddingHorizontal: 14,

    borderRadius: 12,

    backgroundColor: "#ddd",
  },

  intervalSection: {
    marginBottom: 8,
  },

  intervalLabel: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },

  dateBtn: {
    padding: 16,

    borderRadius: 14,

    marginBottom: 16,
  },

  summaryBox: {
    padding: 16,
    borderRadius: 14,
    marginTop: 4,
  },

  summaryLabel: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
  },

  summaryText: {
    fontSize: 16,
    fontWeight: "700",
    marginTop: 6,
  },

  saveBtn: {
    backgroundColor: "royalblue",

    padding: 18,

    borderRadius: 16,

    alignItems: "center",

    marginTop: 20,

    marginBottom: 50,
  },

  saveText: {
    color: "white",

    fontWeight: "bold",

    fontSize: 18,
  },

  toast: {
    position: "absolute",
    bottom: 110,
    alignSelf: "center",
    backgroundColor: "#222",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },

  toastText: {
    color: "white",
    fontSize: 15,
    fontWeight: "600",
  },

  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  pickerCard: {
    width: "100%",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
  },

  pickerTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },

  pickerActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },

  pickerCancel: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "rgba(128,128,128,0.15)",
  },

  pickerConfirm: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },

  webInput: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(128,128,128,0.4)",
    fontSize: 16,
    width: "100%",
    outlineWidth: "none" as unknown as number,
  } as any,
});
