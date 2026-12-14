"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { accountRequest } from "@/features/account/auth-context";

type Category = "bug" | "content" | "idea" | "other";
type SendState = "idle" | "sending" | "saved" | "error";

const CATEGORIES: Array<{ value: Category; label: string; icon: string }> = [
  { value: "idea", label: "An idea", icon: "✦" },
  { value: "bug", label: "A bug", icon: "⌁" },
  { value: "content", label: "Learning content", icon: "▤" },
  { value: "other", label: "Something else", icon: "↗" },
];

export function FeedbackLauncher({ compact = false, fallback = false }: { compact?: boolean; fallback?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<SendState>("idle");
  const [notificationStatus, setNotificationStatus] = useState("");
  const [error, setError] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeDialog();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openDialog() {
    setCategory(null);
    setMessage("");
    setEmail("");
    setWebsite("");
    setState("idle");
    setNotificationStatus("");
    setError("");
    setOpen(true);
  }

  function closeDialog() {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function stopBackdropClose(event: MouseEvent<HTMLElement>) {
    event.stopPropagation();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category || state === "sending") return;
    setState("sending");
    setError("");
    try {
      const pagePath = window.location.pathname;
      const segments = pagePath.split("/").filter(Boolean);
      let questionId = "";
      if (segments[0] === "practice" && segments[1] && segments[1] !== "topic") {
        try { questionId = decodeURIComponent(segments[1]); } catch { questionId = segments[1]; }
      }
      const result = await accountRequest<{ status: string; notification_status: string }>("/api/v1/feedback", {
        category,
        message,
        email: email.trim(),
        page_path: pagePath,
        question_id: questionId,
        website,
      });
      setNotificationStatus(result.notification_status);
      setState("saved");
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Your note could not be sent. Please try again.";
      setError(message.includes("Could not connect to the account service")
        ? "Querio couldn’t be reached. Your note hasn’t been saved; check your connection and try again."
        : message);
      setState("error");
    }
  }

  return <>
    <button
      aria-haspopup="dialog"
      className={`feedback-trigger${compact ? " feedback-trigger-compact" : ""}${fallback ? " feedback-trigger-fallback" : ""}`}
      onClick={openDialog}
      ref={triggerRef}
      type="button"
    >
      <span aria-hidden="true" className="feedback-trigger-icon"><svg viewBox="0 0 24 24" fill="none"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-1.5 2v-5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h8m-8 3h5"/></svg></span>
      <span>{compact ? "Share feedback" : "Feedback"}</span>
      {!compact && <span aria-hidden="true" className="feedback-trigger-sparkle">✦</span>}
    </button>

    {mounted && open && createPortal(
      <div className="feedback-backdrop" onMouseDown={closeDialog} role="presentation">
        <section
          aria-labelledby="feedback-title"
          aria-modal="true"
          className={`feedback-dialog${state === "saved" ? " is-saved" : ""}`}
          onMouseDown={stopBackdropClose}
          role="dialog"
        >
          <button aria-label="Close feedback form" className="feedback-close" onClick={closeDialog} type="button">×</button>
          {state === "saved" ? (
            <div className="feedback-success" role="status">
              <span aria-hidden="true" className="feedback-success-mark">✦</span>
              <p className="feedback-eyebrow">NOTE RECEIVED</p>
              <h2 id="feedback-title">Thanks for making Querio better.</h2>
              <p>{notificationStatus === "sent"
                ? "Your note is saved, and an email notification has been sent."
                : notificationStatus === "failed"
                  ? "Your note is safely saved. The email notification could not be sent just now."
                  : "Your note is safely saved. Email notifications are waiting for setup."}</p>
              <button className="feedback-submit" onClick={closeDialog} type="button">Back to Querio <span aria-hidden="true">↗</span></button>
            </div>
          ) : (
            <>
              <div className="feedback-dialog-intro">
                <span aria-hidden="true" className="feedback-orbit-mark">q<span>✦</span></span>
                <p className="feedback-eyebrow">A NOTE FOR QUERIO</p>
                <h2 id="feedback-title">Help shape what comes next.</h2>
                <p>Share a bug, a learning-content fix, or an idea. Short notes are welcome.</p>
              </div>
              <form className="feedback-form" onSubmit={(event) => void submit(event)}>
                <fieldset className="feedback-categories">
                  <legend>What’s on your mind?</legend>
                  <div>
                    {CATEGORIES.map((item) => <button
                      aria-pressed={category === item.value}
                      className="feedback-category"
                      key={item.value}
                      onClick={() => setCategory(item.value)}
                      type="button"
                    ><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
                  </div>
                </fieldset>
                <label className="feedback-field">
                  <span>Your note</span>
                  <textarea autoFocus maxLength={4000} minLength={10} onChange={(event) => setMessage(event.target.value)} placeholder="What happened, or what would make Querio better?" required value={message} />
                  <small>{message.length}/4000 · This page is attached automatically. Your SQL isn’t.</small>
                </label>
                <label className="feedback-field feedback-email-field">
                  <span>Email <em>optional</em></span>
                  <input autoComplete="email" maxLength={254} onChange={(event) => setEmail(event.target.value)} placeholder="Only if you’d like a reply" type="email" value={email} />
                </label>
                <label aria-hidden="true" className="feedback-honeypot" tabIndex={-1}>Leave this field empty<input autoComplete="off" onChange={(event) => setWebsite(event.target.value)} tabIndex={-1} value={website} /></label>
                {error && <p className="feedback-error" role="alert">{error}</p>}
                <div className="feedback-form-footer">
                  <span><i aria-hidden="true" /> Private by default</span>
                  <button className="feedback-submit" disabled={!category || message.trim().length < 10 || state === "sending"} type="submit">
                    {state === "sending" ? "Sending…" : "Send your note"}<span aria-hidden="true">{state === "sending" ? "···" : "↗"}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>,
      document.body,
    )}
  </>;
}
