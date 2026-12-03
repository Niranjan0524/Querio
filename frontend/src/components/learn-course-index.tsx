"use client";

import { useState } from "react";
import type { CourseModule } from "@/lib/learning-content";

export function LearnCourseIndex({ modules, currentLessonId }: { modules: CourseModule[]; currentLessonId: string }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  return (
    <aside className="learn-reader-index" aria-label="Course lessons">
      <a className="learn-back-link" href="/learn">← All lessons</a>
      <p className="learn-index-label">SQL LEARNING PATH</p>
      <ol className="learn-index-list">
        {modules.map((module) => {
          const expanded = hoveredId === module.lesson_id || pinnedId === module.lesson_id;
          const previewId = `lesson-concepts-${module.lesson_id}`;
          return (
            <li
              className={`learn-index-item${expanded ? " is-preview-open" : ""}`}
              key={module.id}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setHoveredId(module.lesson_id); }}
              onPointerLeave={(event) => { if (event.pointerType === "mouse") setHoveredId((current) => current === module.lesson_id ? null : current); }}
              onFocus={() => setHoveredId(module.lesson_id)}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoveredId((current) => current === module.lesson_id ? null : current); }}
            >
              <div className="learn-index-entry">
                <a aria-current={module.lesson_id === currentLessonId ? "page" : undefined} className="learn-index-link" href={`/learn/${module.lesson_id}`}>
                  <span>{String(module.order).padStart(2, "0")}</span>{module.title}
                </a>
                <button
                  aria-controls={previewId}
                  aria-expanded={expanded}
                  aria-label={`${expanded ? "Hide" : "Show"} concepts in ${module.title}`}
                  className="learn-index-disclosure"
                  onClick={() => {
                    setPinnedId((current) => current === module.lesson_id ? null : module.lesson_id);
                    setHoveredId((current) => current === module.lesson_id ? null : current);
                  }}
                  type="button"
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </div>
              {expanded && (
                <div className="learn-attribute-preview" id={previewId}>
                  <p>YOU’LL LEARN</p>
                  <ul>{module.preview_topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
