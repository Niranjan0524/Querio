import { captureAnalyticsEvent } from "./analytics-client";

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
  if (typeof window === "undefined") return;
  const sanitized: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value !== undefined) sanitized[key] = value;
  }
  captureAnalyticsEvent(event, sanitized);
}
