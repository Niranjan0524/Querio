"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LoadingState } from "@/components/loading-state";
import { ThemeToggle } from "@/components/theme-toggle";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { AccountActions } from "@/features/account/account-actions";
import { useAuth } from "@/features/account/auth-context";
import { QuestionBookmarkButton } from "@/features/bookmarks/question-bookmark-button";
import { useQuestionBookmarks } from "@/features/bookmarks/use-question-bookmarks";
import { estimateDifficulty, topicSlug } from "@/features/problems/question-metadata";
import { GUEST_PROGRESS_SCOPE, loadActivityDays, loadQuestionProgress, QUESTION_PROGRESS_UPDATED, type ActivityDay, type ProgressScope, type QuestionProgress } from "@/features/progress/progress-store";
import { getStreakSummary } from "@/features/progress/streak-math";
import { loadReferenceQuestionBank, type PracticeCatalogueSeed } from "@/lib/content";

interface FilterDropdownOption {
  value: string;
  label: string;
}

function FilterDropdown({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: FilterDropdownOption[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    function dismiss(event: PointerEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent && event.key === "Escape" && open) {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event instanceof PointerEvent && event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [open]);

  return <div className={`practice-filter-dropdown${open ? " is-open" : ""}`} ref={rootRef}>
    <button aria-controls={menuId} aria-expanded={open} className="practice-filter-trigger" onClick={() => setOpen((current) => !current)} ref={triggerRef} type="button">
      <span className="practice-filter-label">{label}</span>
      <span className="practice-filter-value">{selected?.label}</span>
      <span aria-hidden="true" className="practice-filter-chevron">⌄</span>
    </button>
    {open && <div aria-label={`${label} options`} className="practice-filter-menu" id={menuId} role="group">
      {options.map((option) => <button aria-pressed={value === option.value} className="practice-filter-option" key={option.value} onClick={() => {
        onChange(option.value);
        setOpen(false);
        triggerRef.current?.focus();
      }} type="button">
        <span>{option.label}</span><span aria-hidden="true" className="practice-filter-check">{value === option.value ? "✓" : ""}</span>
      </button>)}
    </div>}
  </div>;
}

export function PracticeCataloguePage({ returnToLesson, initialBank }: { returnToLesson?: { id: string; title: string }; initialBank?: PracticeCatalogueSeed }) {
  const { user, loading: authLoading } = useAuth();
  const { bookmarkedIds, toggle: toggleBookmark, error: bookmarkError } = useQuestionBookmarks();
  const userId = user?.id;
  const activeScopeKey = userId ? `account:${userId}` : "guest";
  const [bank, setBank] = useState<PracticeCatalogueSeed | null>(initialBank ?? null);
  const [searchContent, setSearchContent] = useState<Map<string, string>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [browseMode, setBrowseMode] = useState<"topics" | "companies" | "interview">("topics");
  const [selectedCompany, setSelectedCompany] = useState("all");
  const [selectedInterviewSet, setSelectedInterviewSet] = useState("all");
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("source");
  const [showFilters, setShowFilters] = useState(false);
  const [showAllTopics, setShowAllTopics] = useState(false);
  const [progressData, setProgressData] = useState<QuestionProgress[]>([]);
  const [progressDataScope, setProgressDataScope] = useState<string | null>(null);
  const progress = progressDataScope === activeScopeKey ? progressData : [];
  const [activityData, setActivityData] = useState<ActivityDay[]>([]);
  const [activityScope, setActivityScope] = useState<string | null>(null);
  const activityDays = activityScope === activeScopeKey ? activityData : [];
  const topicAboutRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function dismissTopicAbout(event: PointerEvent | KeyboardEvent) {
      const details = topicAboutRef.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent && event.key === "Escape") {
        details.open = false;
        return;
      }
      if (event instanceof PointerEvent && event.target instanceof Node && !details.contains(event.target)) {
        details.open = false;
      }
    }

    document.addEventListener("pointerdown", dismissTopicAbout);
    document.addEventListener("keydown", dismissTopicAbout);
    return () => {
      document.removeEventListener("pointerdown", dismissTopicAbout);
      document.removeEventListener("keydown", dismissTopicAbout);
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const activeScope: ProgressScope = userId ? { type: "account", userId } : GUEST_PROGRESS_SCOPE;
    const refreshProgress = () => {
      void Promise.all([loadQuestionProgress(activeScope), loadActivityDays(activeScope)]).then(([records, days]) => {
        if (active) { setProgressData(records); setProgressDataScope(activeScopeKey); setActivityData(days); setActivityScope(activeScopeKey); }
      }).catch(() => {
        if (active) { setProgressData([]); setProgressDataScope(activeScopeKey); setActivityData([]); setActivityScope(activeScopeKey); }
      });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshProgress();
    };

    refreshProgress();
    window.addEventListener("focus", refreshProgress);
    window.addEventListener("pageshow", refreshProgress);
    window.addEventListener(QUESTION_PROGRESS_UPDATED, refreshProgress);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshProgress);
      window.removeEventListener("pageshow", refreshProgress);
      window.removeEventListener(QUESTION_PROGRESS_UPDATED, refreshProgress);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authLoading, activeScopeKey, userId]);

  useEffect(() => {
    let active = true;
    void loadReferenceQuestionBank().then((loadedBank) => {
      if (!active) return;
      setSearchContent(new Map(loadedBank.questions.map((question) => [question.id, question.prompt_html.replace(/<[^>]*>/g, " ")])));
      setBank({
        question_count: loadedBank.question_count,
        questions: loadedBank.questions.map((question) => ({
          id: question.id,
          source_index: question.source_index,
          topic: question.topic,
          title: question.title,
          difficulty: estimateDifficulty(question),
          ...(question.company ? { company: question.company } : {}),
        })),
      });
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load topics.");
    });
    return () => { active = false; };
  }, []);

  const topics = bank ? [...new Set(bank.questions.map((question) => question.topic))]
    .sort((a, b) => a.localeCompare(b)).map((topic) => ({
      name: topic,
      count: bank.questions.filter((question) => question.topic === topic).length,
      slug: topicSlug(topic),
    })) : [];
  const interviewSets = topics
    .flatMap((topic) => {
      const interviewSetName = topic.name.match(/^Top 100\s*[-–]\s*(.+)$/i)?.[1];
      return interviewSetName ? [{ ...topic, interviewSetName }] : [];
    })
    .sort((a, b) => a.interviewSetName.localeCompare(b.interviewSetName));
  const regularTopics = topics.filter((topic) => !/^Top 100\s*[-–]/i.test(topic.name));
  const regularTopicQuestionCount = regularTopics.reduce((total, topic) => total + topic.count, 0);
  const regularQuestions = useMemo(() => bank?.questions.filter((question) => !/^Top 100\s*[-–]/i.test(question.topic)) ?? [], [bank]);
  const interviewQuestionCount = interviewSets.reduce((total, set) => total + set.count, 0);
  const companies = bank ? [...new Map(bank.questions
    .filter((question) => question.company)
    .map((question) => [question.company!.id, question.company!])).values()]
    .map((company) => ({
      ...company,
      count: bank.questions.filter((question) => question.company?.id === company.id).length,
    })).sort((a, b) => a.name.localeCompare(b.name)) : [];

  const progressByQuestion = useMemo(
    () => new Map(progress.map((record) => [record.questionId, record])),
    [progress],
  );
  const solvedDifficultyCounts = useMemo(() => {
    const counts = { Easy: 0, Medium: 0, Hard: 0 };
    if (!bank) return counts;
    for (const record of progress) {
      if (!record.solved) continue;
      const question = regularQuestions.find((item) => item.id === record.questionId);
      if (question) counts[estimateDifficulty(question)] += 1;
    }
    return counts;
  }, [bank, progress, regularQuestions]);
  const dailyStreak = useMemo(() => getStreakSummary(activityDays).current, [activityDays]);

  const questions = useMemo(() => {
    if (!bank) return [];
    const term = search.trim().toLocaleLowerCase();
    const filtered = bank.questions.filter((question) => {
      const matchesCollection = browseMode === "companies"
        ? Boolean(question.company) && (selectedCompany === "all" || question.company?.id === selectedCompany)
        : browseMode === "interview"
          ? /^Top 100\s*[-–]/i.test(question.topic)
            && (selectedInterviewSet === "all" || topicSlug(question.topic) === selectedInterviewSet)
          : !/^Top 100\s*[-–]/i.test(question.topic)
            && (selectedTopic === "all" || topicSlug(question.topic) === selectedTopic);
      const searchable = `${question.title} ${question.topic} ${question.company?.name ?? ""} ${searchContent.get(question.id) ?? ""}`.toLocaleLowerCase();
      const record = progressByQuestion.get(question.id);
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "solved" && record?.solved)
        || (statusFilter === "attempted" && record?.attempted && !record.solved)
        || (statusFilter === "not-attempted" && !record?.attempted);
      return matchesCollection && (!term || searchable.includes(term))
        && (difficulty === "all" || estimateDifficulty(question) === difficulty)
        && matchesStatus;
    });
    if (sortBy === "title") filtered.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "easy") filtered.sort((a, b) => ["Easy", "Medium", "Hard"].indexOf(estimateDifficulty(a)) - ["Easy", "Medium", "Hard"].indexOf(estimateDifficulty(b)) || a.source_index - b.source_index);
    else if (sortBy === "hard") filtered.sort((a, b) => ["Hard", "Medium", "Easy"].indexOf(estimateDifficulty(a)) - ["Hard", "Medium", "Easy"].indexOf(estimateDifficulty(b)) || a.source_index - b.source_index);
    else filtered.sort((a, b) => a.source_index - b.source_index);
    return filtered;
  }, [bank, browseMode, selectedTopic, selectedCompany, search, difficulty, statusFilter, sortBy, progressByQuestion, searchContent]);

  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="topbar-actions"><a className="nav-note" href="/">Sample workspace</a><a className="nav-note" href="/dashboard">Progress</a><LearnNavLink /><AccountActions /><ThemeToggle /></div><MobileNavigation />
      </nav>
      <section className="problem-section practice-catalogue-page topic-directory" aria-labelledby="questions-title">
        {returnToLesson && <a className="practice-course-return" href={`/learn/${encodeURIComponent(returnToLesson.id)}`}><span aria-hidden="true">←</span> Back to {returnToLesson.title}</a>}
        {error && !bank ? <div className="catalogue-message catalogue-error" role="alert">{error}</div> : !bank ? (
          <LoadingState description="Gathering topics, company sets, and question progress." title="Loading practice" variant="panel" />
        ) : (
          <div className="practice-catalogue-layout">
            <aside className="practice-catalogue-sidebar">
              <div className="practice-catalogue-intro"><p className="eyebrow">Interview practice</p><h1 id="questions-title">Find your next problem.</h1><p>Choose a topic, browse questions, and filter by difficulty or progress status.</p></div>
              <div className="practice-list-toolbar">
                <label className="practice-list-search"><span aria-hidden="true">⌕</span><span className="sr-only">Search questions</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by problem, topic, or company…" /></label>
                <button aria-expanded={showFilters} aria-label={showFilters ? "Hide question filters" : "Show question filters"} className="practice-filter-toggle" onClick={() => setShowFilters((open) => !open)} title="Filters" type="button">☷</button>
              </div>
              {showFilters && <div className="practice-filter-drawer-menu" aria-label="Question filters">
                  <FilterDropdown label="Difficulty" value={difficulty} onChange={setDifficulty} options={[{ value: "all", label: "All levels" }, { value: "Easy", label: "Easy" }, { value: "Medium", label: "Medium" }, { value: "Hard", label: "Hard" }]} />
                  <FilterDropdown label="Status" value={statusFilter} onChange={setStatusFilter} options={[{ value: "all", label: "All statuses" }, { value: "not-attempted", label: "Not attempted" }, { value: "attempted", label: "Attempted" }, { value: "solved", label: "Solved" }]} />
                  <FilterDropdown label="Sort" value={sortBy} onChange={setSortBy} options={[{ value: "source", label: "Original order" }, { value: "title", label: "Title A–Z" }, { value: "easy", label: "Easiest first" }, { value: "hard", label: "Hardest first" }]} />
              </div>}
            <div className="practice-topic-guide-row">
              <span className="practice-topic-guide-label">Build your practice set</span>
              <details className="practice-topic-about" ref={topicAboutRef}>
                <summary><span aria-hidden="true">✳</span> About these questions <span className="practice-topic-about-mark" aria-hidden="true">+</span></summary>
                <div className="practice-topic-about-card">
                  <span className="practice-topic-about-overline">Collection guide <i>01</i></span>
                  <h2>What is the Interview set?</h2>
                  <p>It groups practice questions around common SQL interview patterns, such as joins, aggregation, and window functions.</p>
                  <div className="practice-topic-about-note"><span>Not a ranking</span><span>Not a difficulty level</span></div>
                  <p className="practice-topic-about-foot">Interview set topics group questions by skill area. Querio currently has {bank.question_count} practice questions across all topics.</p>
                </div>
              </details>
            </div>
            <div className="practice-browse-modes" aria-label="Choose a question collection">
              <button aria-pressed={browseMode === "topics"} onClick={() => setBrowseMode("topics")} type="button"><span aria-hidden="true">◈</span> Topics <small>{regularTopics.length}</small></button>
              <button aria-pressed={browseMode === "companies"} onClick={() => setBrowseMode("companies")} type="button"><span aria-hidden="true">▦</span> Company sets <small>{companies.length}</small></button>
              <button aria-pressed={browseMode === "interview"} className="practice-interview-tab" onClick={() => setBrowseMode("interview")} type="button"><span aria-hidden="true">✳</span> Interview sets <small>{interviewSets.length}</small></button>
            </div>
              <section className="practice-progress-card" aria-label="Your practice progress"><div className="practice-progress-overview"><div><strong>{Object.values(solvedDifficultyCounts).reduce((sum, count) => sum + count, 0)} <i>/</i> {regularTopicQuestionCount} <span>Solved</span></strong><p>{solvedDifficultyCounts.Easy} Easy · {solvedDifficultyCounts.Medium} Medium · {solvedDifficultyCounts.Hard} Hard</p></div><span className="practice-progress-ring">{Math.round(Object.values(solvedDifficultyCounts).reduce((sum, count) => sum + count, 0) / Math.max(regularTopicQuestionCount, 1) * 100)}%</span></div><div className="practice-progress-links"><span>♨ <strong>Daily streak:</strong> {dailyStreak} {dailyStreak === 1 ? "day" : "days"}</span><button type="button" onClick={() => { setBrowseMode("interview"); setSelectedInterviewSet("all"); }}>✳ Explore interview tracks</button></div></section>
            </aside>
            <section className="practice-catalogue-results" aria-label="Browse questions">
              <header className="practice-results-heading"><h2 id="practice-questions-title">{browseMode === "companies" ? "Company questions" : browseMode === "interview" ? "Interview questions" : selectedTopic === "all" ? "All Questions" : regularTopics.find((topic) => topic.slug === selectedTopic)?.name ?? "Questions"}</h2><span><strong>{questions.length}</strong> <span>problems · difficulty estimated from SQL features</span></span></header>
            {browseMode === "topics" ? <nav className="practice-topic-pills" aria-label="Filter questions by topic">
              <button aria-pressed={selectedTopic === "all"} className="practice-topic-pill" onClick={() => setSelectedTopic("all")} type="button">All topics <span className="practice-topic-count">{regularTopicQuestionCount}</span></button>
              {regularTopics.slice(0, showAllTopics ? regularTopics.length : 11).map((topic) => <button aria-pressed={selectedTopic === topic.slug} className="practice-topic-pill" key={topic.slug} onClick={() => setSelectedTopic(topic.slug)} type="button">
                {topic.name}<span className="practice-topic-count">{topic.count}</span>
              </button>)}
              {regularTopics.length > 11 && <button className="practice-topic-pill practice-topic-more" aria-expanded={showAllTopics} onClick={() => setShowAllTopics((current) => !current)} type="button">{showAllTopics ? "Fewer topics" : `+${regularTopics.length - 11} more topics`}</button>}
            </nav> : browseMode === "companies" ? <section className="company-set-browser" aria-label="Choose a company question set">
              <div className="company-set-intro"><div><span className="company-set-kicker">Interview prep</span><h2>Practice by company</h2><p>Original questions shaped around commonly reported SQL interview patterns.</p></div><span className="company-set-total">{companies.reduce((sum, company) => sum + company.count, 0)} questions</span></div>
              <div className="company-set-cards">
                <button aria-pressed={selectedCompany === "all"} className="company-set-card company-set-all" onClick={() => setSelectedCompany("all")} type="button"><span className="company-set-monogram company-icon-all" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="m16 4 12 7-12 7-12-7 12-7Zm-12 12 12 7 12-7M4 22l12 7 12-7" /></svg></span><span className="company-set-copy"><strong>All Companies</strong><small>Explore the complete question set</small></span><span className="company-set-count">{companies.reduce((sum, company) => sum + company.count, 0)}</span><span className="company-set-arrow" aria-hidden="true">→</span></button>
                {companies.map((company) => <button aria-pressed={selectedCompany === company.id} className={`company-set-card company-set-${company.id}`} key={company.id} onClick={() => setSelectedCompany(company.id)} type="button"><span className="company-set-monogram" aria-hidden="true">{company.id === "amazon" ? <svg viewBox="0 0 40 40" className="company-logo amazon-logo"><text x="8" y="29">a</text><path d="M11 33c7 5 17 5 23 0" /></svg> : company.id === "google" ? <svg viewBox="0 0 40 40" className="company-logo google-logo"><text x="8" y="31">G</text></svg> : company.id === "meta" ? <svg viewBox="0 0 40 40" className="company-logo meta-logo"><path d="M5 27c4-14 9-17 14-5l2 5c5 10 10 5 14-9M5 27c4 8 9 6 14-5l2-5c5-10 10-5 14 9" /></svg> : company.id === "microsoft" ? <svg viewBox="0 0 40 40" className="company-logo microsoft-logo"><path d="M6 6h12v12H6zM21 6h13v12H21zM6 21h12v13H6zM21 21h13v13H21z" /></svg> : company.id === "uber" ? <svg viewBox="0 0 40 40" className="company-logo uber-logo"><text x="3" y="27">Uber</text></svg> : company.name.slice(0, 1)}</span><span className="company-set-copy"><strong>{company.name}</strong><small>{({ amazon: "Commerce · Product", google: "Search · Analytics", meta: "Engagement · Retention", microsoft: "Product · Analytics", uber: "Events · Systems" } as Record<string, string>)[company.id] || company.focus}</small></span><span className="company-set-count">{company.count}</span><span className="company-set-arrow" aria-hidden="true">›</span></button>)}
              </div>
              <p className="company-set-disclaimer">Company labels describe interview-pattern inspiration. These are original Querio exercises, not official or verbatim company questions.</p>
            </section> : <section className="interview-set-browser" aria-label="Choose an interview question set">
              <div className="interview-set-intro">
                <div className="interview-set-intro-copy"><span className="interview-set-kicker"><span aria-hidden="true">✳</span> Curated challenge track</span><h2>Practice the patterns interviewers return to.</h2><p>Focused sets for common SQL interview skills. Pick a track and work through its questions at your own pace.</p></div>
                <div className="interview-set-total"><strong>{interviewQuestionCount}</strong><span>questions<br />across {interviewSets.length} sets</span></div>
              </div>
              <div className="interview-set-grid">
                <button aria-pressed={selectedInterviewSet === "all"} className="interview-set-card interview-set-all" onClick={() => setSelectedInterviewSet("all")} type="button">
                  <span className="interview-set-card-top"><span className="interview-set-number" aria-hidden="true">ALL</span><span className="interview-set-card-mark" aria-hidden="true">↗</span></span>
                  <span className="interview-set-card-copy"><strong>Complete interview track</strong><small>All interview patterns in one practice queue</small></span>
                  <span className="interview-set-card-bottom"><span>{interviewSets.length} skill areas</span><span className="interview-set-card-count">{interviewQuestionCount} questions</span></span>
                </button>
                {interviewSets.map((set, index) => <button aria-pressed={selectedInterviewSet === set.slug} className="interview-set-card" key={set.slug} onClick={() => setSelectedInterviewSet(set.slug)} type="button">
                  <span className="interview-set-card-top"><span className="interview-set-number">{String(index + 1).padStart(2, "0")}</span><span className="interview-set-card-mark" aria-hidden="true">↗</span></span>
                  <span className="interview-set-card-copy"><strong>{set.interviewSetName}</strong><small>Build fluency with {set.interviewSetName.toLocaleLowerCase()} problems</small></span>
                  <span className="interview-set-card-bottom"><span>Interview patterns</span><span className="interview-set-card-count">{set.count} {set.count === 1 ? "question" : "questions"}</span></span>
                </button>)}
              </div>
            </section>}
            <section className="practice-question-browser" aria-labelledby="practice-questions-title">
              {bookmarkError && <p className="bookmark-error" role="status">{bookmarkError}</p>}
              <div className="practice-list-columns" aria-hidden="true"><span /><span>Question</span><span>Topic</span><span>Difficulty</span><span>Status</span><span>Save</span></div>
              <div className="practice-list-rows">
                {questions.length ? questions.map((question, index) => {
                  const record = progressByQuestion.get(question.id);
                  const status = record?.solved ? "Solved" : record?.attempted ? "Attempted" : "Not attempted";
                  const statusClass = record?.solved ? "is-solved" : record?.attempted ? "is-attempted" : "is-not-attempted";
                  return <div className="practice-list-row" key={question.id}>
                    <span className="practice-list-index">{String(question.source_index || index + 1).padStart(3, "0")}</span>
                    <a className="practice-list-title" href={`/practice/topic/${encodeURIComponent(topicSlug(question.topic))}?question=${encodeURIComponent(question.id)}`}><span>{question.title}</span><span className="practice-list-mobile-topic">{question.topic}</span></a>
                    <span className="practice-list-topic"><small className="practice-list-tag">{question.topic}</small>{question.company && <small className="practice-list-company-tag">{question.company.name}</small>}</span>
                    <span className={`difficulty-badge difficulty-${estimateDifficulty(question).toLocaleLowerCase()}`}>{estimateDifficulty(question)}</span>
                    <span className={`question-progress-status ${statusClass}`}>{status}</span>
                    <QuestionBookmarkButton title={question.title} bookmarked={bookmarkedIds.has(question.id)} onToggle={() => { void toggleBookmark(question); }} />
                  </div>;
                }) : <p className="no-questions">No questions match these filters. Try changing your search or difficulty.</p>}
              </div>
            </section>
            </section>
          </div>
        )}
      </section>
      <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Choose a topic. Write a query. Build confidence.</span><a href="/" className="back-top">Home ↑</a></footer>
    </main>
  );
}
