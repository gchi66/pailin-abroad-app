import type { DailyStreakResponse } from '@/src/api/user';

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function currentStreakCount(streak: DailyStreakResponse) {
  return streak.checked_in_today ? streak.daily_streak : Math.max(0, (streak.streak_if_completed_today ?? 1) - 1);
}

export function streakWeek(today: string, completedDates: readonly string[] = [], todayCompleted = false) {
  const date = new Date(`${today}T12:00:00Z`);
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  const completed = new Set(completedDates.filter((value) => value <= today));
  if (todayCompleted) completed.add(today);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setUTCDate(monday.getUTCDate() + index);
    const key = day.toISOString().slice(0, 10);
    const done = completed.has(key);
    return { date: key, done, current: key === today, missed: key < today && !done, future: key > today };
  });
}
