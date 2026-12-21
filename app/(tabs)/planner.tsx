import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
    ActivityIndicator,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { RepeatType, useTodos } from "@/context/TodoContext";
import { useThemeColors } from "@/hooks/use-theme-color";
import {
    requestScheduleProposal,
    ScheduleSuggestion,
} from "@/services/smartPlanner";
import {
    occursOnDate,
    recurrenceFromTask,
    scheduleSummary,
    WEEKDAY_NAMES,
} from "@/utils/recurrence";

// ─── date helpers ────────────────────────────────────────────────────────────

function startOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function addDays(date: Date, amount: number) {
  const value = new Date(date);
  value.setDate(value.getDate() + amount);
  return value;
}

function mondayOfWeek(date: Date) {
  const value = startOfDay(date);
  const daysSinceMonday = (value.getDay() + 6) % 7;
  return addDays(value, -daysSinceMonday);
}

// ─── repeat-pattern → human language ─────────────────────────────────────────

function humanRepeat(
  repeatType: string | undefined,
  repeatDays: number[] | undefined,
  repeatIntervalWeeks: number | undefined,
  startDate: string,
): string | null {
  if (!repeatType || repeatType === "none") return null;
  if (repeatType === "daily") return "Every day";
  if (repeatType === "weekdays") return "Every weekday";
  if (repeatType === "weekends") return "Every weekend";

  const dayNames = (repeatDays ?? [])
    .slice()
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_NAMES[d])
    .filter(Boolean);

  if (repeatType === "weekly") {
    const dayName = WEEKDAY_NAMES[new Date(startDate).getDay()];
    const interval = repeatIntervalWeeks ?? 1;
    if (interval === 1) return `Every ${dayName}`;
    return `Every ${interval} weeks on ${dayName}`;
  }

  if (repeatType === "custom") {
    const interval = repeatIntervalWeeks ?? 1;
    const joined =
      dayNames.length === 0
        ? "selected days"
        : dayNames.length === 1
          ? dayNames[0]
          : dayNames.length === 2
            ? `${dayNames[0]} & ${dayNames[1]}`
            : `${dayNames.slice(0, -1).join(", ")} & ${dayNames[dayNames.length - 1]}`;
    if (interval === 1) return `Every ${joined}`;
    return `Every ${interval} weeks on ${joined}`;
  }

  return null;
}

// ─── planner screen ───────────────────────────────────────────────────────────

export default function PlannerScreen() {
  const colors = useThemeColors();
  const { todos, setSelectedTask, setAutoStartPomodoro, addTodo } = useTodos();

  // ── calendar state ──────────────────────────────────────────────────────────
  const [selectedDate, setSelectedDate] = useState(() =>
    startOfDay(new Date()),
  );

  // ── smart planner state ─────────────────────────────────────────────────────
  const [smartPlannerVisible, setSmartPlannerVisible] = useState(false);
  const [plannerRequest, setPlannerRequest] = useState("");
  const [proposal, setProposal] = useState<ScheduleSuggestion[]>([]);
  const [plannerAssumptions, setPlannerAssumptions] = useState<string[]>([]);
  const [plannerQuestions, setPlannerQuestions] = useState<string[]>([]);
  const [isPlanning, setIsPlanning] = useState(false);
  const [plannerError, setPlannerError] = useState<string | null>(null);
  const [plannerImage, setPlannerImage] = useState<{
    uri: string;
    base64: string;
    mimeType?: string;
  } | null>(null);

  // ── follow-up refinement state ──────────────────────────────────────────────
  const [refinementRequest, setRefinementRequest] = useState("");
  const [isRefining, setIsRefining] = useState(false);

  // ── derived calendar data ───────────────────────────────────────────────────
  const weekStart = mondayOfWeek(selectedDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const isToday = selectedDate.toDateString() === new Date().toDateString();

  const scheduledTasks = useMemo(
    () =>
      todos
        .filter((todo) => occursOnDate(todo, selectedDate))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [todos, selectedDate],
  );

  // ── helpers ─────────────────────────────────────────────────────────────────

  function moveWeek(amount: number) {
    setSelectedDate((date) => addDays(date, amount * 7));
  }

  function focusTask(task: (typeof todos)[number]) {
    setSelectedTask(task);
    setAutoStartPomodoro(true);
    router.push("/pomodoro");
  }

  function clearProposalState() {
    setProposal([]);
    setPlannerAssumptions([]);
    setPlannerQuestions([]);
    setPlannerError(null);
    setRefinementRequest("");
  }

  function closePlanner() {
    Keyboard.dismiss();
    clearProposalState();
    setPlannerRequest("");
    setSmartPlannerVisible(false);
  }

  // ── initial plan request ────────────────────────────────────────────────────

  async function planSchedule() {
    Keyboard.dismiss();
    if (isPlanning) return;
    setIsPlanning(true);
    setPlannerError(null);

    const result = await requestScheduleProposal(
      plannerRequest,
      {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        busyDates: todos.map((todo) => todo.date),
      },
      plannerImage ?? undefined,
    );

    if (result.success) {
      setProposal(result.proposal.suggestions);
      setPlannerAssumptions(result.proposal.assumptions ?? []);
      setPlannerQuestions(result.proposal.questions ?? []);
    } else {
      setPlannerError(result.error);
    }
    setIsPlanning(false);
  }

  // ── follow-up refinement request ────────────────────────────────────────────

  async function refineSchedule() {
    Keyboard.dismiss();
    if (isRefining || !refinementRequest.trim()) return;
    setIsRefining(true);
    setPlannerError(null);

    const result = await requestScheduleProposal(
      refinementRequest.trim(),
      {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        busyDates: todos.map((todo) => todo.date),
        currentProposal: proposal,
      },
      plannerImage ?? undefined,
    );

    if (result.success) {
      setProposal(result.proposal.suggestions);
      setPlannerAssumptions(result.proposal.assumptions ?? []);
      setPlannerQuestions(result.proposal.questions ?? []);
      setRefinementRequest("");
    } else {
      setPlannerError(result.error);
    }
    setIsRefining(false);
  }

  // ── confirm: create tasks using existing system ─────────────────────────────

  function acceptProposal() {
    const proposalTimes = proposal.map((s) => s.startDate);
    const hasConflict = proposal.some(
      (suggestion, index) =>
        todos.some((todo) => todo.date === suggestion.startDate) ||
        proposalTimes.some(
          (date, dateIndex) => dateIndex !== index && date === suggestion.startDate,
        ),
    );
    if (hasConflict) {
      setPlannerError(
        "One or more suggestions conflict with an existing task. Try adjusting the times.",
      );
      return;
    }

    proposal.forEach((suggestion) => {
      const repeatType = (
        ["none", "daily", "weekly", "weekdays", "weekends", "custom"] as const
      ).includes(suggestion.repeatType as RepeatType)
        ? (suggestion.repeatType as RepeatType)
        : "none";

      addTodo(
        suggestion.title,
        suggestion.category ?? "Planned",
        suggestion.startDate,
        repeatType === "none" ? "None" : "Planned",
        repeatType,
        suggestion.repeatDays ?? [],
        suggestion.repeatIntervalWeeks ?? 1,
        suggestion.durationMinutes,
      );
    });

    closePlanner();
  }

  // ── image picker ────────────────────────────────────────────────────────────

  async function choosePlannerImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      base64: true,
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      setPlannerImage({
        uri: result.assets[0].uri,
        base64: result.assets[0].base64,
        mimeType: result.assets[0].mimeType,
      });
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── main calendar/schedule view ── */}
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.header}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.subText }]}>
              PLANNER
            </Text>
            <Text style={[styles.title, { color: colors.text }]}>
              Your schedule
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.todayButton, { borderColor: colors.border }]}
            onPress={() => setSelectedDate(startOfDay(new Date()))}
          >
            <Text style={[styles.todayText, { color: colors.text }]}>
              Today
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.weekHeader}>
          <TouchableOpacity
            style={styles.arrowButton}
            onPress={() => moveWeek(-1)}
          >
            <Text style={[styles.arrow, { color: colors.text }]}>‹</Text>
          </TouchableOpacity>
          <Text style={[styles.monthTitle, { color: colors.text }]}>
            {selectedDate.toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            })}
          </Text>
          <TouchableOpacity
            style={styles.arrowButton}
            onPress={() => moveWeek(1)}
          >
            <Text style={[styles.arrow, { color: colors.text }]}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.dayStrip}>
          {weekDays.map((day) => {
            const selected = day.toDateString() === selectedDate.toDateString();
            const today = day.toDateString() === new Date().toDateString();
            const count = todos.filter((todo) => occursOnDate(todo, day)).length;
            return (
              <TouchableOpacity
                key={day.toISOString()}
                style={[
                  styles.day,
                  selected && { backgroundColor: colors.tint },
                  !selected && { borderColor: colors.border },
                ]}
                onPress={() => setSelectedDate(day)}
              >
                <Text
                  style={[
                    styles.dayName,
                    { color: selected ? "white" : colors.subText },
                  ]}
                >
                  {day.toLocaleDateString(undefined, { weekday: "short" })}
                </Text>
                <Text
                  style={[
                    styles.dayNumber,
                    { color: selected ? "white" : colors.text },
                  ]}
                >
                  {day.getDate()}
                </Text>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: count
                        ? selected
                          ? "white"
                          : colors.tint
                        : "transparent",
                    },
                  ]}
                />
                {today && !selected ? (
                  <View
                    style={[styles.todayMark, { backgroundColor: colors.tint }]}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.dateHeading}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {isToday
                ? "Today"
                : selectedDate.toLocaleDateString(undefined, {
                    weekday: "long",
                  })}
            </Text>
            <Text style={[styles.subtitle, { color: colors.subText }]}>
              {selectedDate.toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: colors.tint }]}
            onPress={() =>
              router.push({
                pathname: "/create",
                params: { plannerDate: selectedDate.toISOString() },
              })
            }
          >
            <Text style={styles.addText}>+ Add task</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.planButton, { borderColor: colors.border }]}
          onPress={() => {
            setPlannerError(null);
            setSmartPlannerVisible(true);
          }}
        >
          <Text style={[styles.planButtonText, { color: colors.text }]}>
            Plan my week
          </Text>
        </TouchableOpacity>

        {scheduledTasks.length === 0 ? (
          <Text style={[styles.empty, { color: colors.subText }]}>
            Nothing scheduled for this day.
          </Text>
        ) : (
          scheduledTasks.map((task) => (
            <View
              key={task.id}
              style={[
                styles.taskCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.taskCopy}>
                <Text style={[styles.taskTitle, { color: colors.text }]}>
                  {task.text}
                </Text>
                <Text style={[styles.taskInfo, { color: colors.subText }]}>
                  {task.category} |{" "}
                  {new Date(task.date).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </Text>
                {recurrenceFromTask(task).repeatType !== "none" ? (
                  <Text style={[styles.repeat, { color: colors.tint }]}>
                    {scheduleSummary(
                      new Date(task.date),
                      recurrenceFromTask(task).repeatType,
                      recurrenceFromTask(task).repeatDays,
                      recurrenceFromTask(task).repeatIntervalWeeks,
                    )}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => focusTask(task)}>
                <Text style={[styles.focus, { color: colors.tint }]}>
                  Focus
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        <View style={styles.footerActions}>
          <TouchableOpacity onPress={() => moveWeek(-1)}>
            <Text style={[styles.link, { color: colors.text }]}>
              Previous week
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => moveWeek(1)}>
            <Text style={[styles.link, { color: colors.text }]}>Next week</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ── smart planner modal ── */}
      <Modal
        visible={smartPlannerVisible}
        transparent
        animationType="slide"
        onRequestClose={closePlanner}
      >
        {/* Pressing the dim overlay dismisses the keyboard */}
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable style={styles.modalBackdrop} onPress={Keyboard.dismiss} />

          <View style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Plan my week
            </Text>

            {/* ── loading state ── */}
            {isPlanning || isRefining ? (
              <View style={styles.loadingBlock}>
                <ActivityIndicator color={colors.tint} size="large" />
                <Text style={[styles.loadingText, { color: colors.subText }]}>
                  Planning your schedule…
                </Text>
              </View>
            ) : proposal.length === 0 ? (
              /* ── request input ── */
              <>
                <Text style={[styles.modalHint, { color: colors.subText }]}>
                  Describe what you need to schedule. Nothing changes until you
                  confirm.
                </Text>

                <TextInput
                  multiline
                  value={plannerRequest}
                  onChangeText={setPlannerRequest}
                  placeholder="E.g. study for three hours this week and exercise twice."
                  placeholderTextColor={colors.subText}
                  style={[
                    styles.plannerInput,
                    {
                      backgroundColor: colors.background,
                      color: colors.text,
                      borderColor: colors.border,
                    },
                  ]}
                  returnKeyType="default"
                  blurOnSubmit={false}
                />

                <TouchableOpacity
                  style={[styles.imageButton, { borderColor: colors.border }]}
                  onPress={choosePlannerImage}
                >
                  <Text style={[styles.imageButtonText, { color: colors.text }]}>
                    {plannerImage ? "Change timetable image" : "Add timetable image"}
                  </Text>
                </TouchableOpacity>

                {plannerImage ? (
                  <View style={styles.imagePreviewRow}>
                    <Image
                      source={{ uri: plannerImage.uri }}
                      style={styles.imagePreview}
                    />
                    <View>
                      <Text style={[styles.imageAttachedLabel, { color: colors.subText }]}>
                        Timetable attached
                      </Text>
                      <TouchableOpacity onPress={() => setPlannerImage(null)}>
                        <Text style={[styles.removeLinkText, { color: colors.danger }]}>
                          Remove
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                {plannerError ? (
                  <Text style={[styles.error, { color: colors.danger }]}>
                    {plannerError}
                  </Text>
                ) : null}

                <TouchableOpacity
                  style={[
                    styles.primaryAction,
                    { backgroundColor: colors.tint },
                  ]}
                  onPress={planSchedule}
                  disabled={isPlanning}
                >
                  <Text style={styles.primaryActionText}>
                    Suggest a schedule
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.ghostAction} onPress={closePlanner}>
                  <Text style={[styles.ghostActionText, { color: colors.subText }]}>
                    Close
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              /* ── proposal review ── */
              <ScrollView
                style={styles.proposalScroll}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
              >
                {/* section header */}
                <Text style={[styles.proposalHeading, { color: colors.text }]}>
                  Here’s the schedule I suggest
                </Text>

                {plannerError ? (
                  <Text style={[styles.error, { color: colors.danger }]}>
                    {plannerError}
                  </Text>
                ) : null}

                {/* suggestions */}
                {proposal.map((suggestion, index) => {
                  const start = new Date(suggestion.startDate);
                  const repeatLabel = humanRepeat(
                    suggestion.repeatType,
                    suggestion.repeatDays,
                    suggestion.repeatIntervalWeeks,
                    suggestion.startDate,
                  );
                  return (
                    <View
                      key={`${suggestion.startDate}-${index}`}
                      style={[
                        styles.suggestionCard,
                        {
                          backgroundColor: colors.background,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      {/* editable title */}
                      <TextInput
                        value={suggestion.title}
                        onChangeText={(title) =>
                          setProposal((items) =>
                            items.map((item, i) =>
                              i === index ? { ...item, title } : item,
                            ),
                          )
                        }
                        style={[
                          styles.suggestionTitle,
                          { color: colors.text, borderColor: colors.border },
                        ]}
                      />

                      {/* date + time */}
                      <Text style={[styles.suggestionMeta, { color: colors.subText }]}>
                        {start.toLocaleDateString(undefined, {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                        })}
                      </Text>
                      <Text style={[styles.suggestionMeta, { color: colors.subText }]}>
                        {start.toLocaleTimeString([], {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                        {suggestion.durationMinutes
                          ? ` · ${suggestion.durationMinutes} minutes`
                          : ""}
                      </Text>

                      {/* category */}
                      {suggestion.category ? (
                        <Text style={[styles.suggestionTag, { color: colors.tint }]}>
                          {suggestion.category}
                        </Text>
                      ) : null}

                      {/* repeat pattern in plain language */}
                      {repeatLabel ? (
                        <Text style={[styles.suggestionTag, { color: colors.tint }]}>
                          {repeatLabel}
                        </Text>
                      ) : null}

                      {/* reason */}
                      {suggestion.reason ? (
                        <Text style={[styles.suggestionReason, { color: colors.subText }]}>
                          Why: {suggestion.reason}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}

                {/* planning assumptions */}
                {plannerAssumptions.length > 0 ? (
                  <View style={[styles.infoBlock, { borderColor: colors.border }]}>
                    <Text style={[styles.infoBlockTitle, { color: colors.text }]}>
                      Planning assumptions
                    </Text>
                    {plannerAssumptions.map((item, i) => (
                      <Text key={i} style={[styles.infoBlockItem, { color: colors.subText }]}>
                        • {item}
                      </Text>
                    ))}
                  </View>
                ) : null}

                {/* clarifying questions */}
                {plannerQuestions.length > 0 ? (
                  <View style={[styles.infoBlock, { borderColor: colors.border }]}>
                    <Text style={[styles.infoBlockTitle, { color: colors.text }]}>
                      I need one more detail
                    </Text>
                    {plannerQuestions.map((item, i) => (
                      <Text key={i} style={[styles.infoBlockItem, { color: colors.subText }]}>
                        {item}
                      </Text>
                    ))}
                  </View>
                ) : null}

                {/* ── follow-up refinement ── */}
                <View style={[styles.refinementBlock, { borderColor: colors.border }]}>
                  <Text style={[styles.refinementLabel, { color: colors.text }]}>
                    Change something?
                  </Text>
                  <TextInput
                    multiline
                    value={refinementRequest}
                    onChangeText={setRefinementRequest}
                    placeholder="E.g. Move Wednesday to Friday and make it 2 hours."
                    placeholderTextColor={colors.subText}
                    style={[
                      styles.refinementInput,
                      {
                        backgroundColor: colors.card,
                        color: colors.text,
                        borderColor: colors.border,
                      },
                    ]}
                    returnKeyType="default"
                    blurOnSubmit={false}
                  />
                  <TouchableOpacity
                    style={[
                      styles.secondaryAction,
                      {
                        borderColor: colors.tint,
                        opacity: refinementRequest.trim() ? 1 : 0.4,
                      },
                    ]}
                    onPress={refineSchedule}
                    disabled={!refinementRequest.trim() || isRefining}
                  >
                    <Text style={[styles.secondaryActionText, { color: colors.tint }]}>
                      Update schedule
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* ── primary confirm ── */}
                <TouchableOpacity
                  style={[styles.primaryAction, { backgroundColor: colors.tint }]}
                  onPress={acceptProposal}
                >
                  <Text style={styles.primaryActionText}>Confirm schedule</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.ghostAction}
                  onPress={() => {
                    clearProposalState();
                  }}
                >
                  <Text style={[styles.ghostActionText, { color: colors.text }]}>
                    Back to request
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.ghostAction} onPress={closePlanner}>
                  <Text style={[styles.ghostActionText, { color: colors.subText }]}>
                    Close
                  </Text>
                </TouchableOpacity>

                {/* bottom padding so last button isn't cut off */}
                <View style={{ height: 16 }} />
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // ── screen ──
  container: { flex: 1 },
  content: { padding: 20, paddingTop: 62, paddingBottom: 120 },

  // ── header ──
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 2 },
  title: { fontSize: 30, fontWeight: "800", marginTop: 2 },
  todayButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  todayText: { fontWeight: "700" },

  // ── week strip ──
  weekHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  arrowButton: { paddingHorizontal: 10 },
  arrow: { fontSize: 30, lineHeight: 30 },
  monthTitle: { fontSize: 17, fontWeight: "700" },
  dayStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 26,
  },
  day: {
    width: 42,
    minHeight: 72,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  dayName: { fontSize: 11, fontWeight: "600" },
  dayNumber: { fontSize: 18, fontWeight: "800", marginTop: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 5 },
  todayMark: {
    position: "absolute",
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
  },

  // ── date heading ──
  dateHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 21, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: 3 },
  addButton: { borderRadius: 10, paddingHorizontal: 13, paddingVertical: 11 },
  addText: { color: "white", fontWeight: "700" },
  empty: { textAlign: "center", paddingVertical: 42, fontSize: 15 },

  // ── task cards ──
  taskCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  taskCopy: { flex: 1 },
  taskTitle: { fontSize: 16, fontWeight: "700" },
  taskInfo: { fontSize: 13, marginTop: 6 },
  repeat: { fontSize: 12, fontWeight: "700", marginTop: 6 },
  focus: { fontWeight: "700", marginLeft: 12 },

  // ── footer ──
  footerActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 16,
  },
  link: { fontWeight: "700", fontSize: 13 },

  // ── plan button ──
  planButton: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    alignItems: "center",
    marginBottom: 18,
  },
  planButtonText: { fontWeight: "700" },

  // ── modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    flex: 1,
  },
  modal: {
    maxHeight: "88%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    padding: 24,
    paddingBottom: 0,
  },
  modalTitle: { fontSize: 22, fontWeight: "800", marginBottom: 8 },
  modalHint: { fontSize: 13, lineHeight: 19, marginBottom: 14 },

  // ── loading ──
  loadingBlock: {
    alignItems: "center",
    paddingVertical: 40,
    gap: 16,
  },
  loadingText: { fontSize: 15, fontWeight: "600" },

  // ── request input ──
  plannerInput: {
    minHeight: 110,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    textAlignVertical: "top",
    marginBottom: 12,
    fontSize: 14,
    lineHeight: 20,
  },
  error: { fontSize: 13, marginBottom: 10, lineHeight: 18 },

  // ── image ──
  imageButton: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
    marginBottom: 12,
  },
  imageButtonText: { fontWeight: "600", fontSize: 14 },
  imagePreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  imagePreview: { width: 56, height: 56, borderRadius: 8 },
  imageAttachedLabel: { fontSize: 13, marginBottom: 2 },
  removeLinkText: { fontSize: 13, fontWeight: "600" },

  // ── actions ──
  primaryAction: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  primaryActionText: { color: "white", fontWeight: "700", fontSize: 15 },
  secondaryAction: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    marginTop: 8,
  },
  secondaryActionText: { fontWeight: "700", fontSize: 14 },
  ghostAction: { alignItems: "center", paddingVertical: 13 },
  ghostActionText: { fontWeight: "600", fontSize: 14 },

  // ── proposal review ──
  proposalScroll: { flexGrow: 0 },
  proposalHeading: {
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 14,
    marginTop: 4,
  },
  suggestionCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  suggestionTitle: {
    fontSize: 15,
    fontWeight: "700",
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
  },
  suggestionMeta: { fontSize: 13, lineHeight: 20 },
  suggestionTag: { fontSize: 12, fontWeight: "700", marginTop: 4 },
  suggestionReason: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
    fontStyle: "italic",
  },

  // ── assumptions / questions ──
  infoBlock: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  infoBlockTitle: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  infoBlockItem: { fontSize: 13, lineHeight: 19 },

  // ── refinement ──
  refinementBlock: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  refinementLabel: { fontSize: 14, fontWeight: "700", marginBottom: 8 },
  refinementInput: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    textAlignVertical: "top",
    fontSize: 13,
    lineHeight: 19,
  },
});
