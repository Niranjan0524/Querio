import type { ActivityDay } from "./progress-store";

export function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function getStreakSummary(activityDays: ActivityDay[], now = new Date()) {
  const activeDays = new Set(activityDays.map((day) => day.dateKey));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const todayKey = localDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  let current = 0;
  const cursor = new Date(today);
  if (!activeDays.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (activeDays.has(localDateKey(cursor))) {
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const sorted = [...activeDays].sort();
  let longest = 0;
  let run = 0;
  let previousOrdinal: number | null = null;
  for (const dateKey of sorted) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const ordinal = Date.UTC(year, month - 1, day);
    const isNextDay = previousOrdinal !== null && ordinal - previousOrdinal === 86_400_000;
    run = isNextDay ? run + 1 : 1;
    longest = Math.max(longest, run);
    previousOrdinal = ordinal;
  }

  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return { dateKey: localDateKey(day), label: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(day) };
  });
  const activeThisWeek = weekDays.filter((day) => activeDays.has(day.dateKey)).length;
  const todayActive = activeDays.has(todayKey);

  return { current, longest, activeThisWeek, todayActive, todayKey, yesterdayKey: localDateKey(yesterday), weekDays };
}
