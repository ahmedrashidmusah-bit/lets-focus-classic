import type { RepeatType } from "@/context/TodoContext";
import * as Notifications from "expo-notifications";

const REMINDER_OFFSETS = [30, 10, 2, 0];
const RECURRING_OFFSETS = [30, 0];
const RECURRING_WINDOW_DAYS = 21;
const MAX_SCHEDULED_NOTIFICATIONS = 48;

type Recurrence = {
  repeatType?: RepeatType;
  repeatDays?: number[];
  repeatIntervalWeeks?: number;
};

function startOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function occursOnDate(date: Date, startDate: Date, recurrence: Recurrence) {
  if (date < startOfDay(startDate)) return false;
  const repeatType = recurrence.repeatType ?? "none";
  if (repeatType === "none")
    return date.toDateString() === startDate.toDateString();
  if (repeatType === "daily") return true;
  if (repeatType === "weekdays")
    return date.getDay() >= 1 && date.getDay() <= 5;
  if (repeatType === "weekends")
    return date.getDay() === 0 || date.getDay() === 6;
  if (repeatType === "custom")
    return (
      (recurrence.repeatDays?.includes(date.getDay()) ?? false) &&
      Math.floor(
        (startOfDay(date).getTime() - startOfDay(startDate).getTime()) /
          (7 * 86400000),
      ) %
        Math.max(1, recurrence.repeatIntervalWeeks ?? 1) ===
        0
    );
  if (repeatType === "weekly") {
    const daysSinceStart = Math.floor(
      (startOfDay(date).getTime() - startOfDay(startDate).getTime()) / 86400000,
    );
    return (
      date.getDay() === startDate.getDay() &&
      Math.floor(daysSinceStart / 7) %
        Math.max(1, recurrence.repeatIntervalWeeks ?? 1) ===
        0
    );
  }
  return false;
}

function occurrenceDates(startDate: Date, recurrence: Recurrence) {
  const dates: Date[] = [];
  for (let offset = 0; offset <= RECURRING_WINDOW_DAYS; offset += 1) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + offset);
    if (occursOnDate(date, startDate, recurrence)) dates.push(date);
  }
  return dates;
}

export async function scheduleTaskNotifications(
  taskId: string,
  taskTitle: string,
  taskDate: Date,
  allowed: boolean,
  recurrence: Recurrence = {},
) {
  if (!allowed) return [];

  const now = new Date();
  const recurring = recurrence.repeatType && recurrence.repeatType !== "none";
  const offsets = recurring ? RECURRING_OFFSETS : REMINDER_OFFSETS;
  const notificationIds: string[] = [];
  const dates = occurrenceDates(taskDate, recurrence);

  try {
    for (const occurrence of dates) {
      for (const minutesBefore of offsets) {
        if (notificationIds.length >= MAX_SCHEDULED_NOTIFICATIONS) break;
        const reminderTime = new Date(
          occurrence.getTime() - minutesBefore * 60 * 1000,
        );
        if (reminderTime <= now) continue;

        const notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: minutesBefore ? "Task Reminder" : "Task Time",
            body: minutesBefore
              ? `${taskTitle} starts in ${minutesBefore} minutes`
              : `${taskTitle} starts now`,
            sound: true,
            data: { taskId },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminderTime,
          },
        });
        notificationIds.push(notificationId);
      }
    }
  } catch {
    await cancelTaskNotifications(notificationIds);
  }

  return notificationIds;
}

export async function cancelTaskNotifications(notificationIds?: string[]) {
  if (!notificationIds?.length) return;
  await Promise.all(
    notificationIds.map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined),
    ),
  );
}
