"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent, FocusEvent } from "react";
import type { CourseModule } from "@/lib/learning-content";

interface PreviewState {
  lessonId: string;
  left: number;
  top: number;
}

export function LearnCourseIndex({ modules, currentLessonId }: { modules: CourseModule[]; currentLessonId: string }) {
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const revealCurrentLesson = () => {
      const list = listRef.current;
      if (!list || window.innerWidth > 720) return;
      const current = list.querySelector<HTMLElement>('[aria-current="page"]')?.closest<HTMLElement>(".learn-index-item");
      if (!current) return;
      const listBounds = list.getBoundingClientRect();
      const itemBounds = current.getBoundingClientRect();
      const left = list.scrollLeft + itemBounds.left - listBounds.left - (list.clientWidth - itemBounds.width) / 2;
      list.scrollTo({ left: Math.max(0, left), behavior: "auto" });
    };
    revealCurrentLesson();
    window.addEventListener("resize", revealCurrentLesson);
    return () => window.removeEventListener("resize", revealCurrentLesson);
  }, [currentLessonId]);

  const showPreview = (lessonId: string, element: HTMLElement) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const bounds = element.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    const estimatedHeight = Math.min(340, 56 + (modules.find((module) => module.lesson_id === lessonId)?.preview_topics.length ?? 0) * 35);
    const compact = window.innerWidth <= 720;
    const left = compact ? 12 : Math.min(bounds.right + 12, window.innerWidth - width - 12);
    const top = compact
      ? Math.max(12, Math.min(bounds.bottom + 8, window.innerHeight - estimatedHeight - 12))
      : Math.max(12, Math.min(bounds.top, window.innerHeight - estimatedHeight - 12));
    setPreview({ lessonId, left, top });
  };

  const scheduleClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPreview(null), 180);
  };

  const onFocus = (event: FocusEvent<HTMLLIElement>, lessonId: string) => showPreview(lessonId, event.currentTarget);
  const onPointerEnter = (event: PointerEvent<HTMLLIElement>, lessonId: string) => {
    if (event.pointerType === "mouse") showPreview(lessonId, event.currentTarget);
  };

  return (
    <aside className="learn-reader-index" aria-label="Course lessons">
      <a className="learn-back-link" href="/learn">← All lessons</a>
      <p className="learn-index-label">SQL LEARNING PATH</p>
      <ol className="learn-index-list" ref={listRef}>
        {modules.map((module) => {
          const isOpen = preview?.lessonId === module.lesson_id;
          const previewId = `lesson-concepts-${module.lesson_id}`;
          return (
            <li
              className="learn-index-item"
              key={module.id}
              onPointerEnter={(event) => onPointerEnter(event, module.lesson_id)}
              onPointerLeave={scheduleClose}
              onFocus={(event) => onFocus(event, module.lesson_id)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleClose();
              }}
            >
              <a
                aria-current={module.lesson_id === currentLessonId ? "page" : undefined}
                aria-describedby={isOpen ? previewId : undefined}
                className="learn-index-link"
                href={`/learn/${module.lesson_id}`}
              >
                <span>{String(module.order).padStart(2, "0")}</span>{module.title}
              </a>
              {isOpen && (
                <div
                  className="learn-attribute-preview"
                  id={previewId}
                  role="tooltip"
                  style={{ left: preview.left, top: preview.top }}
                  onPointerEnter={() => { if (closeTimer.current) clearTimeout(closeTimer.current); }}
                  onPointerLeave={scheduleClose}
                >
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
