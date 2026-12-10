"use client";

export function QuestionBookmarkButton({ title, bookmarked, onToggle }: { title: string; bookmarked: boolean; onToggle: () => void }) {
  return <button
    aria-label={`Bookmark ${title}`}
    aria-pressed={bookmarked}
    className={`question-bookmark-button${bookmarked ? " is-bookmarked" : ""}`}
    onClick={(event) => { event.preventDefault(); event.stopPropagation(); onToggle(); }}
    title={bookmarked ? "Remove bookmark" : "Save for later"}
    type="button"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z" /></svg>
  </button>;
}
