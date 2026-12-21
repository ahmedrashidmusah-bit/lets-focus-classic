import { RepeatType, Todo } from "@/context/TodoContext";

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type RecurrenceSelection = {
  repeatType: RepeatType;
  repeatDays: number[];
  repeatIntervalWeeks: number;
};

const weekdayNumbers: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export function recurrenceFromTask(task: Todo): RecurrenceSelection {
  if (task.repeatType) {
    return {
      repeatType: task.repeatType,
      repeatDays: task.repeatDays ?? [],
      repeatIntervalWeeks: task.repeatIntervalWeeks ?? 1,
    };
  }

  const legacy = (task.repeat || "None")
    .split(",")
    .map((value) => value.trim());
  if (legacy.includes("Everyday"))
    return { repeatType: "daily", repeatDays: [], repeatIntervalWeeks: 1 };
  if (legacy.includes("Weekdays"))
    return { repeatType: "weekdays", repeatDays: [], repeatIntervalWeeks: 1 };
  if (legacy.includes("Weekends"))
    return { repeatType: "weekends", repeatDays: [], repeatIntervalWeeks: 1 };
  const days = legacy
    .map((value) => weekdayNumbers[value.toLowerCase()])
    .filter((value): value is number => value !== undefined);
  if (days.length === 0)
    return { repeatType: "none", repeatDays: [], repeatIntervalWeeks: 1 };
  return days.length === 7
    ? { repeatType: "daily", repeatDays: [], repeatIntervalWeeks: 1 }
    : {
        repeatType: days.length === 1 ? "weekly" : "custom",
        repeatDays: days,
        repeatIntervalWeeks: 1,
      };
}

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function joinDays(days: string[]) {
  if (days.length <= 1) return days[0] ?? "";
  if (days.length === 2) return `${days[0]} & ${days[1]}`;
  return `${days.slice(0, -1).join(", ")} & ${days[days.length - 1]}`;
}

function calendarDayNumber(date: Date) {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) /
      (24 * 60 * 60 * 1000),
  );
}

export function scheduleSummary(
  date: Date,
  repeatType: RepeatType,
  repeatDays: number[],
  repeatIntervalWeeks = 1,
) {
  const time = formatTime(date);
  if (repeatType === "daily") return `Every day at ${time}`;
  if (repeatType === "weekdays") return `Every Monday–Friday at ${time}`;
  if (repeatType === "weekends") return `Every Saturday & Sunday at ${time}`;
  if (repeatType === "weekly")
    return `${repeatIntervalWeeks === 1 ? "Every" : `Every ${repeatIntervalWeeks} weeks on`} ${WEEKDAY_NAMES[date.getDay()]} at ${time}`;
  if (repeatType === "custom") {
    const names = [...repeatDays]
      .sort((a, b) => a - b)
      .map((day) => WEEKDAY_NAMES[day]);
    const cadence =
      repeatIntervalWeeks === 1
        ? "Every"
        : `Every ${repeatIntervalWeeks} weeks on`;
    return names.length
      ? `${cadence} ${joinDays(names)} at ${time}`
      : "Choose one or more weekdays";
  }
  return `This ${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} at ${time}`;
}

export function occursOnDate(task: Todo, date: Date) {
  const taskDate = new Date(task.date);
  const selectedDate = new Date(date);
  const taskDay = new Date(taskDate);
  taskDay.setHours(0, 0, 0, 0);
  selectedDate.setHours(0, 0, 0, 0);

  if (selectedDate < taskDay) return false;

  const { repeatType, repeatDays, repeatIntervalWeeks } =
    recurrenceFromTask(task);
  if (repeatType === "none")
    return selectedDate.getTime() === taskDay.getTime();
  if (repeatType === "daily") return true;
  if (repeatType === "weekly")
    return (
      selectedDate.getDay() === taskDate.getDay() &&
      Math.floor(
        (calendarDayNumber(selectedDate) - calendarDayNumber(taskDay)) / 7,
      ) %
        Math.max(1, repeatIntervalWeeks) ===
        0
    );
  if (repeatType === "weekdays")
    return selectedDate.getDay() >= 1 && selectedDate.getDay() <= 5;
  if (repeatType === "weekends")
    return selectedDate.getDay() === 0 || selectedDate.getDay() === 6;
  return (
    repeatDays.includes(selectedDate.getDay()) &&
    Math.floor(
      (calendarDayNumber(selectedDate) - calendarDayNumber(taskDay)) / 7,
    ) %
      Math.max(1, repeatIntervalWeeks) ===
      0
  );
}
