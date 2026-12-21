import { router } from "expo-router";
import React, { useMemo } from "react";
import {
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import { useTodos } from "@/context/TodoContext";
import { useThemeColors } from "@/hooks/use-theme-color";

type Statistic = "upcoming" | "active" | "completed" | "focus";

export default function HomeScreen() {
  const colors = useThemeColors();
  const {
    todos,
    completedTodos,
    focusSessions,
    setSelectedTask,
    setAutoStartPomodoro,
  } = useTodos();
  const [activeStatistic, setActiveStatistic] =
    React.useState<Statistic | null>(null);
  const today = useMemo(() => new Date(), []);
  const todayKey = today.toDateString();
  const todayTimestamp = today.getTime();

  const dueToday = useMemo(
    () =>
      todos.filter((todo) => new Date(todo.date).toDateString() === todayKey),
    [todos, todayKey],
  );
  const upcomingTasks = useMemo(
    () =>
      todos
        .filter((todo) => new Date(todo.date).getTime() >= todayTimestamp)
        .sort(
          (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        ),
    [todos, todayTimestamp],
  );
  const upcoming = upcomingTasks.slice(0, 3);
  const completedToday = completedTodos.filter(
    (todo) =>
      todo.completedAt &&
      new Date(todo.completedAt).toDateString() === todayKey,
  ).length;
  const nextTask = upcoming[0];
  const allKnownTasks = [...todos, ...completedTodos];
  const statisticTitle = activeStatistic
    ? {
        upcoming: "Upcoming tasks",
        active: "Active tasks",
        completed: "Completed tasks",
        focus: "Focus sessions",
      }[activeStatistic]
    : "";
  const statisticRecords =
    activeStatistic === "upcoming"
      ? upcomingTasks
      : activeStatistic === "active"
        ? todos
        : activeStatistic === "completed"
          ? completedTodos
          : [];

  function focusTaskName(taskId?: string) {
    if (!taskId) return "General focus session";
    return (
      allKnownTasks.find((task) => task.id === taskId)?.text ?? "Completed task"
    );
  }

  function startFocus() {
    if (nextTask) {
      setSelectedTask(nextTask);
      setAutoStartPomodoro(true);
    }
    router.push("/pomodoro");
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.eyebrow, { color: colors.subText }]}>
        LET’S FOCUS
      </Text>
      <Text style={[styles.title, { color: colors.text }]}>
        Make today count.
      </Text>
      <Text style={[styles.subtitle, { color: colors.subText }]}>
        {today.toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </Text>

      <View
        style={[
          styles.progress,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.progressHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Today&apos;s progress
          </Text>
          <Text style={[styles.progressValue, { color: colors.tint }]}>
            {completedToday}/{dueToday.length}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.fill,
              {
                backgroundColor: colors.tint,
                width: `${dueToday.length ? Math.min(100, (completedToday / dueToday.length) * 100) : 0}%`,
              },
            ]}
          />
        </View>
        <Text style={[styles.caption, { color: colors.subText }]}>
          {dueToday.length
            ? "Keep your attention on the next useful step."
            : "No tasks are due today."}
        </Text>
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.primaryAction, { backgroundColor: colors.tint }]}
          onPress={() => router.push("/create")}
        >
          <Text style={styles.actionText}>Add task</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryAction, { borderColor: colors.border }]}
          onPress={startFocus}
        >
          <Text style={[styles.secondaryText, { color: colors.text }]}>
            Start focus
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={() => setActiveStatistic("upcoming")}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Up next
        </Text>
      </TouchableOpacity>
      {upcoming.length === 0 ? (
        <Text style={[styles.empty, { color: colors.subText }]}>
          Your next task will appear here.
        </Text>
      ) : (
        upcoming.map((todo) => (
          <TouchableOpacity
            key={todo.id}
            style={[
              styles.taskRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() =>
              router.push({ pathname: "/create", params: { editId: todo.id } })
            }
          >
            <View style={styles.taskCopy}>
              <Text
                style={[styles.taskTitle, { color: colors.text }]}
                numberOfLines={1}
              >
                {todo.text}
              </Text>
              <Text style={[styles.caption, { color: colors.subText }]}>
                {todo.category} |{" "}
                {new Date(todo.date).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </Text>
            </View>
            <Text style={[styles.chevron, { color: colors.subText }]}>
              {">"}
            </Text>
          </TouchableOpacity>
        ))
      )}

      <View style={styles.statRow}>
        <TouchableOpacity
          style={[styles.stat, { borderTopColor: colors.tint }]}
          onPress={() => setActiveStatistic("completed")}
        >
          <Text style={[styles.statValue, { color: colors.text }]}>
            {completedTodos.length}
          </Text>
          <Text style={[styles.caption, { color: colors.subText }]}>
            completed
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.stat, { borderTopColor: colors.success }]}
          onPress={() => setActiveStatistic("focus")}
        >
          <Text style={[styles.statValue, { color: colors.text }]}>
            {focusSessions.length}
          </Text>
          <Text style={[styles.caption, { color: colors.subText }]}>
            focus sessions
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.stat, { borderTopColor: colors.danger }]}
          onPress={() => setActiveStatistic("active")}
        >
          <Text style={[styles.statValue, { color: colors.text }]}>
            {todos.length}
          </Text>
          <Text style={[styles.caption, { color: colors.subText }]}>
            active tasks
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[
          styles.upcomingStat,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={() => setActiveStatistic("upcoming")}
      >
        <Text style={[styles.statValue, { color: colors.text }]}>
          {upcomingTasks.length}
        </Text>
        <Text style={[styles.caption, { color: colors.subText }]}>
          upcoming
        </Text>
      </TouchableOpacity>

      <Modal
        visible={activeStatistic !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveStatistic(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {statisticTitle}
            </Text>
            <ScrollView
              style={styles.modalList}
              contentContainerStyle={styles.modalListContent}
            >
              {activeStatistic === "focus" ? (
                focusSessions.length === 0 ? (
                  <Text style={[styles.empty, { color: colors.subText }]}>
                    No focus sessions yet.
                  </Text>
                ) : (
                  focusSessions.map((session) => (
                    <View
                      key={session.id}
                      style={[
                        styles.modalRecord,
                        { borderBottomColor: colors.border },
                      ]}
                    >
                      <Text
                        style={[styles.recordTitle, { color: colors.text }]}
                      >
                        {focusTaskName(session.taskId)}
                      </Text>
                      <Text style={[styles.caption, { color: colors.subText }]}>
                        {session.durationMinutes} minutes |{" "}
                        {new Date(session.completedAt).toLocaleString()}
                      </Text>
                    </View>
                  ))
                )
              ) : statisticRecords.length === 0 ? (
                <Text style={[styles.empty, { color: colors.subText }]}>
                  {activeStatistic === "completed"
                    ? "No completed tasks yet."
                    : activeStatistic === "active"
                      ? "No active tasks yet."
                      : "No upcoming tasks."}
                </Text>
              ) : (
                statisticRecords.map((task) => (
                  <View
                    key={task.id}
                    style={[
                      styles.modalRecord,
                      { borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.recordTitle, { color: colors.text }]}>
                      {task.text}
                    </Text>
                    <Text style={[styles.caption, { color: colors.subText }]}>
                      {task.category} |{" "}
                      {activeStatistic === "completed" && task.completedAt
                        ? `Completed ${new Date(task.completedAt).toLocaleString()}`
                        : new Date(task.date).toLocaleString()}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
            {activeStatistic === "focus" && focusSessions.length > 0 ? (
              <Text style={[styles.totalFocus, { color: colors.subText }]}>
                Total focus time:{" "}
                {focusSessions.reduce(
                  (total, session) => total + session.durationMinutes,
                  0,
                )}{" "}
                minutes
              </Text>
            ) : null}
            <TouchableOpacity
              style={[styles.closeButton, { backgroundColor: colors.tint }]}
              onPress={() => setActiveStatistic(null)}
            >
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 22, paddingTop: 64, paddingBottom: 120, gap: 16 },
  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 2 },
  title: { fontSize: 34, fontWeight: "800", marginTop: -8 },
  subtitle: { fontSize: 15, marginTop: -8 },
  progress: { borderWidth: 1, padding: 18, borderRadius: 14, marginTop: 8 },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 18, fontWeight: "700" },
  progressValue: { fontSize: 18, fontWeight: "700" },
  track: { height: 8, borderRadius: 4, overflow: "hidden", marginTop: 14 },
  fill: { height: "100%" },
  caption: { fontSize: 13, marginTop: 6 },
  actionRow: { flexDirection: "row", gap: 10 },
  primaryAction: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
  },
  secondaryAction: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  actionText: { color: "white", fontWeight: "700" },
  secondaryText: { fontWeight: "700" },
  empty: { paddingVertical: 14 },
  taskRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
  },
  taskCopy: { flex: 1 },
  taskTitle: { fontSize: 16, fontWeight: "600" },
  chevron: { fontSize: 22, marginLeft: 12 },
  statRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  stat: { flex: 1, borderTopWidth: 3, paddingTop: 10 },
  statValue: { fontSize: 24, fontWeight: "800" },
  upcomingStat: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 22,
  },
  modal: { maxHeight: "78%", borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  modalList: { minHeight: 80 },
  modalListContent: { paddingBottom: 8 },
  modalRecord: { paddingVertical: 13, borderBottomWidth: 1 },
  recordTitle: { fontSize: 16, fontWeight: "700" },
  totalFocus: { marginTop: 12, fontWeight: "600" },
  closeButton: {
    marginTop: 16,
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  closeText: { color: "white", fontWeight: "700" },
});
