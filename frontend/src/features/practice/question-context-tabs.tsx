"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { LoadingState } from "@/components/loading-state";
import type { DatasetTableGroup, ReferenceQuestion } from "@/lib/content";
import type { DatabaseSchema, InputTablePreview } from "./sql-worker-protocol";
import type { ExpectedOutputState } from "./workspace-panels";
import { QuestionPanel } from "./workspace-panels";

type ContextTab = "description" | "schema" | "solution";
const TABS: Array<{ id: ContextTab; label: string; icon: ReactNode }> = [
  { id: "description", label: "Problem", icon: <svg viewBox="0 0 24 24" fill="none"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg> },
  { id: "schema", label: "Schema", icon: <svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11m6-11v11"/></svg> },
  { id: "solution", label: "Solution", icon: <svg viewBox="0 0 24 24" fill="none"><path d="M9 18h6m-5 3h4m-2-20a7 7 0 0 0-4 12.75c.7.48 1 1.15 1 2.25h6c0-1.1.3-1.77 1-2.25A7 7 0 0 0 12 1Z"/><path d="M12 5v5m-2.5-2.5h5"/></svg> },
];

function safeId(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-");
}

function SchemaPanel({ groups, schema }: { groups: DatasetTableGroup[]; schema: DatabaseSchema }) {
  const [expandedTables, setExpandedTables] = useState<Set<string>>(() => new Set());
  const tableCount = groups.reduce((count, group) => count + group.tables.length, 0);

  function toggle(table: string) {
    setExpandedTables((current) => {
      const next = new Set(current);
      if (next.has(table)) next.delete(table);
      else next.add(table);
      return next;
    });
  }

  return <section className="question-schema-panel" aria-label="Question database schema">
    <header className="question-context-heading">
      <div><span className="detail-label">Reference</span><h2>Tables for this question</h2></div>
      <span className="question-schema-count">{tableCount} {tableCount === 1 ? "table" : "tables"}</span>
    </header>
    {tableCount === 0 ? <p className="question-context-empty">This question uses a self-contained query and does not read from the practice database.</p> : <div className="question-schema-groups">
      {groups.map((group) => <section className="question-schema-group" key={group.id}>
        <h3>{group.name}</h3>
        <div className="question-schema-table-list">
          {group.tables.map((table) => {
            const columns = schema[table] ?? [];
            const isExpanded = expandedTables.has(table);
            const panelId = `question-schema-${safeId(table)}`;
            return <article className={`question-schema-table${isExpanded ? " is-expanded" : ""}`} key={table}>
              <button className="question-schema-table-toggle" type="button" aria-expanded={isExpanded} aria-controls={panelId} onClick={() => toggle(table)}>
                <span className="question-schema-table-icon" aria-hidden="true">▤</span>
                <span className="question-schema-table-name">{table}</span>
                <span className="question-schema-table-count">{columns.length || "…"} {columns.length === 1 ? "column" : "columns"}</span>
                <span className={`question-schema-chevron${isExpanded ? " is-expanded" : ""}`} aria-hidden="true">⌄</span>
              </button>
              {isExpanded && <div className="question-schema-columns" id={panelId}>
                {columns.length ? columns.map((column) => <div className="question-schema-column" key={column.name}>
                  <span className="question-schema-column-name">{column.primaryKey && <span className="question-schema-key" aria-label="Primary key">◆</span>}{column.name}</span>
                  <span className="question-schema-column-type">{column.type || "ANY"}</span>
                </div>) : <LoadingState title="Loading column details" />}
              </div>}
            </article>;
          })}
        </div>
      </section>)}
    </div>}
    <p className="question-schema-tip"><span aria-hidden="true">✳</span> Select a table to inspect its columns and key fields.</p>
  </section>;
}

function SolutionPanel({ question }: { question: ReferenceQuestion }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const solutionExists = Boolean(question.solution_sql.trim());

  async function copySolution() {
    try {
      await navigator.clipboard.writeText(question.solution_sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return <section className="question-solution-panel" aria-label="Question hint and reference solution">
    <header className="question-context-heading">
      <div><span className="detail-label">Learn the approach</span><h2>Hint &amp; solution</h2></div>
      <span className="solution-lock" aria-hidden="true">✳</span>
    </header>
    <section className="solution-hint-card" aria-labelledby="solution-hint-title">
      <span className="solution-step">01 · HINT</span>
      <h3 id="solution-hint-title">Start with the idea</h3>
      <p>{question.hint || "Break the prompt into the tables, columns, and SQL operations it asks for."}</p>
    </section>
    <section className={`solution-answer-card${revealed ? " is-revealed" : ""}`} aria-labelledby="solution-answer-title">
      <div className="solution-answer-heading"><div><span className="solution-step">02 · REFERENCE</span><h3 id="solution-answer-title">Solution</h3></div>
        {revealed && solutionExists && <button className="solution-copy-button" type="button" onClick={() => void copySolution()}>{copied ? "Copied" : "Copy SQL"}</button>}
      </div>
      {revealed ? solutionExists ? <pre className="solution-sql"><code>{question.solution_sql.trim()}</code></pre> : <p className="question-context-empty">A reference solution is not available for this question yet.</p> : <>
        <p className="solution-locked-copy">Try writing and running your query first. Reveal the reference when you’re ready to compare approaches.</p>
        <button className="solution-reveal-button" type="button" onClick={() => setRevealed(true)} disabled={!solutionExists}>Reveal solution <span aria-hidden="true">→</span></button>
      </>}
    </section>
  </section>;
}

interface QuestionContextTabsProps {
  question: ReferenceQuestion;
  expected: ExpectedOutputState;
  groups: DatasetTableGroup[];
  schema: DatabaseSchema;
  tablePreviews: Record<string, InputTablePreview>;
  previewsLoading: boolean;
}

export function QuestionContextTabs({ question, expected, groups, schema, tablePreviews, previewsLoading }: QuestionContextTabsProps) {
  const [selectedTab, setSelectedTab] = useState<ContextTab>("description");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const questionId = safeId(question.id);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    if (event.key === "ArrowLeft") nextIndex = (index + TABS.length - 1) % TABS.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    setSelectedTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return <section className="question-context" aria-label="Question resources">
    <div className="question-context-tabs" role="tablist" aria-label="Question resources">
      {TABS.map((tab, index) => <button key={tab.id} ref={(element) => { tabRefs.current[index] = element; }} id={`${questionId}-tab-${tab.id}`} className="question-context-tab" type="button" role="tab" aria-selected={selectedTab === tab.id} aria-controls={`${questionId}-panel-${tab.id}`} tabIndex={selectedTab === tab.id ? 0 : -1} onClick={() => setSelectedTab(tab.id)} onKeyDown={(event) => onTabKeyDown(event, index)}>
        <span aria-hidden="true">{tab.icon}</span>{tab.label}
      </button>)}
    </div>
    <div className="question-context-panels">
      <div className="question-context-content" id={`${questionId}-panel-description`} role="tabpanel" aria-labelledby={`${questionId}-tab-description`} tabIndex={0} hidden={selectedTab !== "description"}>
        <QuestionPanel question={question} expected={expected} showHint={false} tablePreviews={tablePreviews} previewsLoading={previewsLoading} />
      </div>
      <div className="question-context-content" id={`${questionId}-panel-schema`} role="tabpanel" aria-labelledby={`${questionId}-tab-schema`} tabIndex={0} hidden={selectedTab !== "schema"}>
        <SchemaPanel groups={groups} schema={schema} />
      </div>
      <div className="question-context-content" id={`${questionId}-panel-solution`} role="tabpanel" aria-labelledby={`${questionId}-tab-solution`} tabIndex={0} hidden={selectedTab !== "solution"}>
        <SolutionPanel key={question.id} question={question} />
      </div>
    </div>
  </section>;
}
