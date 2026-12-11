import type { PostHogInterface } from "posthog-js";

type PostHogClient = PostHogInterface;

interface QueuedEvent {
  event: string;
  properties: Record<string, string | number | boolean>;
}

let client: PostHogClient | null = null;
const pendingEvents: QueuedEvent[] = [];
const MAX_PENDING_EVENTS = 100;

export function attachAnalyticsClient(nextClient: PostHogClient) {
  client = nextClient;
  if (!client.__loaded) return;
  for (const queued of pendingEvents.splice(0)) client.capture(queued.event, queued.properties);
}

export function captureAnalyticsEvent(event: string, properties: Record<string, string | number | boolean>) {
  if (client?.__loaded) {
    client.capture(event, properties);
    return;
  }
  if (pendingEvents.length === MAX_PENDING_EVENTS) pendingEvents.shift();
  pendingEvents.push({ event, properties });
}
