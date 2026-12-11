"use client";

import { useMemo, useState } from "react";
import type { ActivityDay } from "./progress-store";
import { dateFromKey, getStreakSummary, localDateKey } from "./streak-math";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function StreakPanel({ activityDays }: { activityDays: ActivityDay[] }) {
  const now = new Date();
  const todayKey = localDateKey(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1, 12));
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const summary = useMemo(() => getStreakSummary(activityDays, now), [activityDays]);
  const activityByDate = useMemo(() => new Map(activityDays.map((day) => [day.dateKey, day])), [activityDays]);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leadingDays = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const monthName = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(month);
  const currentMonth = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const monthlyActivity = activityDays.filter((day) => {
    const date = dateFromKey(day.dateKey);
    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
  });
  const selectedActivity = activityByDate.get(selectedDate);
  const selectedLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(dateFromKey(selectedDate));
  const nextMilestone = summary.current < 7 ? 7 : summary.current < 14 ? 14 : Math.ceil((summary.current + 1) / 30) * 30;
  const milestoneProgress = Math.min(100, Math.round((summary.current / nextMilestone) * 100));

  function shiftMonth(amount: number) {
    setMonth((value) => new Date(value.getFullYear(), value.getMonth() + amount, 1, 12));
  }

  return <section className="streak-section" id="streak" aria-labelledby="streak-title">
    <div className="streak-section-heading"><div><p className="eyebrow">Build a habit, one query at a time</p><h2 id="streak-title">Daily streak</h2></div><p>Run or check a query in a question to count an active day.</p></div>
    <div className="streak-dashboard-grid">
      <article className="streak-focus-card">
        <div className="streak-focus-topline"><span className="streak-fire-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M17 3c1 7-6 8-5 14 1-2 3-3 4-6 5 4 8 8 6 13a8 8 0 0 1-16-2c0-6 4-10 7-14 0 4 1 5 2 6 2-4 2-7 2-11Z"/><path d="M16 18c2 2 3 3 2 6a3 3 0 0 1-6-1c0-2 2-4 3-6z"/></svg></span><span>{summary.todayActive ? "You showed up today" : summary.current > 0 ? "Your streak is waiting" : "Start with one query"}</span></div>
        <div className="streak-count-line"><strong>{summary.current}</strong><span>{summary.current === 1 ? "day" : "days"}<small>current streak</small></span></div>
        <p className="streak-coach-copy">{summary.todayActive ? "Great work. Your activity is saved for today." : summary.current > 0 ? "Run or check a question today to keep your streak going." : "A day counts when you run or check a query in a practice question."}</p>
        <div className="streak-milestone"><div><span>Next milestone</span><strong>{nextMilestone} days</strong></div><div className="streak-milestone-track" role="progressbar" aria-label={`${milestoneProgress}% toward ${nextMilestone}-day streak`} aria-valuenow={milestoneProgress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${milestoneProgress}%` }} /></div></div>
        <div className="streak-quick-stats"><div><strong>{summary.longest}</strong><span>Longest streak</span></div><div><strong>{summary.activeThisWeek}<small>/ 7</small></strong><span>Active this week</span></div><div><strong>{activityDays.length}</strong><span>Active days total</span></div></div>
        <a className="streak-practice-link" href="/practice">Practice a question <span aria-hidden="true">→</span></a>
      </article>
      <article className="streak-calendar-card" aria-label="Activity calendar">
        <header className="streak-calendar-heading"><div><span className="detail-label">Your activity</span><h3>{monthName}</h3></div><div className="streak-calendar-controls"><button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button type="button" aria-label="Next month" onClick={() => shiftMonth(1)} disabled={currentMonth}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div></header>
        <div className="streak-calendar-grid" role="grid" aria-label={`${monthName} practice activity`}>
          {WEEKDAYS.map((day) => <span className="streak-weekday" role="columnheader" key={day}>{day}</span>)}
          {Array.from({ length: leadingDays }, (_, index) => <span className="streak-day-placeholder" role="gridcell" aria-hidden="true" key={`blank-${index}`} />)}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const day = index + 1;
            const date = new Date(month.getFullYear(), month.getMonth(), day, 12);
            const dateKey = localDateKey(date);
            const activity = activityByDate.get(dateKey);
            const isToday = dateKey === todayKey;
            const isFuture = dateKey > todayKey;
            const isSelected = selectedDate === dateKey;
            return <button className={`streak-calendar-day${activity ? " has-activity" : ""}${isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}`} type="button" role="gridcell" key={dateKey} disabled={isFuture} aria-current={isToday ? "date" : undefined} aria-pressed={isSelected} aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${activity ? `, ${activity.attemptCount} ${activity.attemptCount === 1 ? "submission" : "submissions"}` : ", no practice activity"}`} title={activity ? `${activity.attemptCount} submissions` : "No activity recorded"} onClick={() => setSelectedDate(dateKey)}>{day}{activity && <i aria-hidden="true" />}</button>;
          })}
        </div>
        <footer className="streak-calendar-footer"><div><span className="streak-calendar-legend"><i /> Practice activity</span><span>{monthlyActivity.length} active {monthlyActivity.length === 1 ? "day" : "days"} this month</span></div><p><strong>{selectedLabel}</strong>{selectedActivity ? <span>{selectedActivity.attemptCount} {selectedActivity.attemptCount === 1 ? "submission" : "submissions"} · {selectedActivity.solvedCount} solved</span> : <span>{selectedDate === todayKey ? "No practice yet today" : "No activity recorded"}</span>}</p></footer>
      </article>
    </div>
  </section>;
}
