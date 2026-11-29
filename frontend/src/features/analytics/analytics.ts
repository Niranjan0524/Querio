import posthog from "posthog-js";

export type QuerioAnalyticsEvent =
  | "page_view"
  | "question_opened"
  | "query_run"
  | "answer_checked"
  | "question_solved"
  | "question_left";

export function trackAnalyticsEvent(
  event: QuerioAnalyticsEvent,
  properties: Record<string, string | number | boolean | undefined> = {},
) {
  if (typeof window === "undefined" || window.localStorage.getItem("querio-analytics-consent") !== "granted") return;
  if (!posthog.__loaded || posthog.has_opted_out_capturing()) return;
  posthog.capture(event, Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== undefined)));
}
