import type { CourseIndexModule } from "@/lib/learning-content";

export function LearnCourseIndex({ modules, currentLessonId }: { modules: CourseIndexModule[]; currentLessonId: string }) {
  return (
    <aside className="learn-reader-index" aria-label="Course lessons">
      <a className="learn-back-link" href="/learn">← All lessons</a>
      <p className="learn-index-label">SQL LEARNING PATH</p>
      <ol className="learn-index-list">
        {modules.map((module) => (
          <li className="learn-index-item" key={module.id}>
            <div className="learn-index-entry">
              <a aria-current={module.lesson_id === currentLessonId ? "page" : undefined} className="learn-index-link" href={`/learn/${module.lesson_id}`}>
                <span>{String(module.order).padStart(2, "0")}</span>{module.title}
              </a>
              {module.subtopics.length > 0 && (
                <details className="learn-index-disclosure">
                  <summary aria-label={`Show subtopics for ${module.title}`} title="Show subtopics"><span aria-hidden="true">⌄</span></summary>
                  <div className="learn-index-subtopics" aria-label={`${module.title} subtopics`}>
                    {module.subtopics.map((subtopic) => (
                      <a href={`/learn/${module.lesson_id}#${subtopic.id}`} key={subtopic.id}>{subtopic.title}</a>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}
