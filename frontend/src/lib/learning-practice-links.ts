import links from "../../content/learn/practice-links.json";

export function getPracticeTopicsForLesson(lessonId: string) {
  return (links as Record<string, string[]>)[lessonId] ?? [];
}

export function getPracticeTopicSlug(topic: string) {
  return topic.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
