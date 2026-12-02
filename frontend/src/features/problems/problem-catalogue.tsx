"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { LoadingState } from "@/components/loading-state";
import { loadReferenceQuestionBank, type ReferenceQuestion, type ReferenceQuestionBank } from "@/lib/content";
import { splitQuestionPrompt } from "@/lib/question-prompt";

interface ProblemCatalogueProps {
  activeQuestionId: string | null;
  onPracticeQuestion: (question: ReferenceQuestion) => void;
}

function decodeEntities(value: string) {
  return value
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

function promptSearchText(html: string) {
  return decodeEntities(html.replace(/<[^>]*>/g, " "));
}

function renderPrompt(html: string) {
  return html.split(/(<code>[\s\S]*?<\/code>)/gi).map((part, index) => {
    const code = part.match(/^<code>([\s\S]*?)<\/code>$/i);
    if (code) {
      return <code className="inline-sql" key={index}>{decodeEntities(code[1].replace(/<[^>]*>/g, ""))}</code>;
    }
    return <Fragment key={index}>{decodeEntities(part.replace(/<[^>]*>/g, ""))}</Fragment>;
  });
}

function renderRelatedTables(tables: string[]) {
  if (!tables.length) return null;
  return <div className="question-related-tables catalogue-related-tables" aria-label="Tables used in this question">
    <span className="related-tables-label">Tables to use</span>
    <div className="related-table-list">{tables.map((table) => <code className="related-table-chip" key={table}>{table}</code>)}</div>
  </div>;
}

export function ProblemCatalogue({ activeQuestionId, onPracticeQuestion }: ProblemCatalogueProps) {
  const [bank, setBank] = useState<ReferenceQuestionBank | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openHintId, setOpenHintId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void loadReferenceQuestionBank()
      .then((loadedBank) => {
        if (!active) return;
        setBank(loadedBank);
        setSelectedId(loadedBank.questions[0]?.id ?? null);
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : "Unable to load the question bank.");
        setLoading(false);
      });

    return () => { active = false; };
  }, [reloadCount]);

  const topics = useMemo(
    () => [...new Set(bank?.questions.map((question) => question.topic) ?? [])].sort((a, b) => a.localeCompare(b)),
    [bank],
  );

  const filteredQuestions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return (bank?.questions ?? []).filter((question) => {
      if (topic !== "all" && question.topic !== topic) return false;
      if (!normalizedSearch) return true;
      const searchable = `${question.title} ${question.topic} ${promptSearchText(question.prompt_html)}`.toLocaleLowerCase();
      return searchable.includes(normalizedSearch);
    });
  }, [bank, search, topic]);

  const selectedQuestion: ReferenceQuestion | null =
    filteredQuestions.find((question) => question.id === selectedId) ?? filteredQuestions[0] ?? null;
  const selectedPrompt = selectedQuestion ? splitQuestionPrompt(selectedQuestion.prompt_html) : null;

  return (
    <div className="catalogue-shell">
      <div className="catalogue-controls">
        <label className="catalogue-search">
          <span className="sr-only">Search questions</span>
          <span aria-hidden="true" className="search-icon">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search titles, topics, or prompts"
          />
        </label>
        <label className="topic-filter">
          <span>Topic</span>
          <select value={topic} onChange={(event) => setTopic(event.target.value)}>
            <option value="all">All topics</option>
            {topics.map((topicName) => <option key={topicName} value={topicName}>{topicName}</option>)}
          </select>
        </label>
      </div>

      {loading ? (
        <LoadingState description="Organizing topics and questions for browsing." title="Loading the question bank" variant="panel" />
      ) : error ? (
        <div className="catalogue-message catalogue-error" role="alert">
          <p>{error}</p>
          <button className="retry-button" onClick={() => setReloadCount((count) => count + 1)} type="button">Retry</button>
        </div>
      ) : bank ? (
        <div className="catalogue-layout">
          <div className="question-list-panel">
            <div className="question-list-heading">
              <span>Questions</span>
              <span>{filteredQuestions.length} / {bank.question_count}</span>
            </div>
            {filteredQuestions.length ? (
              <div className="question-list" aria-label="SQL questions">
                {filteredQuestions.map((question) => (
                  <button
                    aria-pressed={selectedQuestion?.id === question.id}
                    className="question-list-item"
                    key={question.id}
                    onClick={() => {
                      setSelectedId(question.id);
                      setOpenHintId(null);
                    }}
                    type="button"
                  >
                    <span className="question-list-index">{String(question.source_index).padStart(3, "0")}</span>
                    <span className="question-list-copy">
                      <strong>{question.title}</strong>
                      <small>{question.topic}</small>
                    </span>
                    <span aria-hidden="true" className="question-list-arrow">↗</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="no-questions">No questions match those filters.</p>
            )}
          </div>

          <article className="question-detail" aria-live="polite">
            {selectedQuestion ? (
              <>
                <div className="question-detail-topline">
                  <span className="question-topic-pill">{selectedQuestion.topic}</span>
                  <span>Reference #{String(selectedQuestion.source_index).padStart(3, "0")}</span>
                </div>
                <h3>{selectedQuestion.title}</h3>
                <div className="question-prompt">
                  <span className="detail-label">Problem</span>
                  <p>{renderPrompt(selectedPrompt?.descriptionHtml ?? selectedQuestion.prompt_html)}</p>
                </div>
                {renderRelatedTables(selectedPrompt?.tables ?? [])}
                <div className="hint-area">
                  <button
                    aria-expanded={openHintId === selectedQuestion.id}
                    className="hint-toggle"
                    onClick={() => setOpenHintId((current) => current === selectedQuestion.id ? null : selectedQuestion.id)}
                    type="button"
                  >
                    <span aria-hidden="true">✳</span>
                    {openHintId === selectedQuestion.id ? "Hide hint" : "Show hint"}
                    <span aria-hidden="true" className="hint-chevron">{openHintId === selectedQuestion.id ? "−" : "+"}</span>
                  </button>
                  {openHintId === selectedQuestion.id && <p className="hint-content">{selectedQuestion.hint}</p>}
                </div>
                <button
                  className="practice-question-button"
                  disabled={activeQuestionId === selectedQuestion.id}
                  onClick={() => onPracticeQuestion(selectedQuestion)}
                  type="button"
                >
                  {activeQuestionId === selectedQuestion.id ? "Currently practicing" : "Practice this question"}
                  <span aria-hidden="true">↗</span>
                </button>
                <div className="question-detail-footer">
                  <span>Difficulty is not provided in this source set.</span>
                  <a href={bank.source.repository} target="_blank" rel="noreferrer">Source · {bank.source.license}</a>
                </div>
              </>
            ) : (
              <div className="catalogue-message">Choose a question to read its prompt and hint.</div>
            )}
          </article>
        </div>
      ) : null}
    </div>
  );
}
