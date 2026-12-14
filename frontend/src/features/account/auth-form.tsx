"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { accountRequest, type AccountUser, useAuth } from "@/features/account/auth-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { announceNavigationStart } from "@/components/navigation-loading-indicator";

type AuthField = "displayName" | "email" | "password";

function meetsPasswordPolicy(password: string) {
  return Array.from(password).length >= 15
    && new TextEncoder().encode(password).length <= 128;
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<AuthField, boolean>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const { refresh } = useAuth();
  const router = useRouter();

  const emailError = touched.email && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ? "Enter a valid email address."
    : null;
  const displayNameError = isRegister && touched.displayName && displayName.trim().length < 2
    ? "Use at least 2 characters."
    : null;
  const passwordError = isRegister && touched.password && !meetsPasswordPolicy(password)
    ? "Use a passphrase with at least 15 characters and no more than 128 bytes."
    : null;

  function markTouched(field: AuthField) {
    setTouched((previous) => ({ ...previous, [field]: true }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTouched: Partial<Record<AuthField, boolean>> = { email: true, password: true };
    if (isRegister) nextTouched.displayName = true;
    setTouched(nextTouched);
    setServerError(null);
    setSucceeded(false);

    const invalidEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    const invalidName = isRegister && displayName.trim().length < 2;
    const invalidPassword = !password || (isRegister && !meetsPasswordPolicy(password));
    if (invalidEmail || invalidName || invalidPassword) return;

    setBusy(true);
    try {
      await accountRequest<AccountUser>(
        isRegister ? "/api/v1/auth/register" : "/api/v1/auth/login",
        isRegister ? { email: email.trim(), display_name: displayName.trim(), password } : { email: email.trim(), password },
      );
      setSucceeded(true);
      await refresh();
      await new Promise((resolve) => window.setTimeout(resolve, 850));
      announceNavigationStart();
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setServerError(cause instanceof Error ? cause.message : "Unable to complete the request.");
    } finally {
      setBusy(false);
    }
  }

  const modeLink = isRegister ? "/login" : "/register";

  return <main className="auth-page page-shell">
    <nav className="topbar" aria-label="Main navigation">
      <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
      <div className="auth-topbar-actions"><a className="nav-note" href="/practice">Browse questions</a><LearnNavLink /><a className="auth-mode-link" href={modeLink}>{isRegister ? "Sign in" : "Create account"}<span aria-hidden="true">↗</span></a><FeedbackLauncher /><ThemeToggle /></div><MobileNavigation />
    </nav>

    <section className="auth-experience" aria-labelledby="auth-title">
      <div className="auth-copy">
        <p className="eyebrow"><span className="status-dot" aria-hidden="true" /> Secure account access</p>
        <h1 id="auth-title">{isRegister ? "Create your account." : "Welcome back."}</h1>
        <p className="auth-description">{isRegister ? "Every great query starts with a connection." : "Let’s reconnect to your database."}</p>
        <div className="auth-benefit"><span aria-hidden="true">✳</span><p>Sign in to access your account across sessions. You can choose whether to add this browser’s practice progress to your account.</p></div>
        <p className="auth-security-note"><span aria-hidden="true">⌁</span> Credentials are sent to Querio’s secure account API, never run as SQL.</p>
      </div>

      <section className="auth-editor" aria-label={isRegister ? "Create account editor" : "Sign in editor"}>
        <div className="auth-editor-toolbar">
          <div className="auth-window-dots" aria-hidden="true"><i /><i /><i /></div>
          <span className="auth-editor-file">{isRegister ? "create-account.sql" : "welcome-back.sql"}</span>
          <span className="auth-editor-state"><i aria-hidden="true" /> Secure auth API</span>
        </div>

        <div className="auth-editor-intro"><span>Write your credentials into the request</span><span>Preview only · not executed as SQL</span></div>
        <form className="auth-sql-form" noValidate onSubmit={(event) => void submit(event)}>
          <div className="auth-code" aria-label={isRegister ? "SQL-style account creation form" : "SQL-style sign in form"}>
            {isRegister ? <>
              <div className="auth-code-line"><span className="auth-line-number">01</span><span><b className="auth-keyword">INSERT INTO</b> <b className="auth-table">users</b> <span className="auth-punctuation">(</span></span></div>
              <div className="auth-code-line"><span className="auth-line-number">02</span><span className="auth-indent" /><span className="auth-column">display_name</span><span className="auth-punctuation">,</span></div>
              <div className="auth-code-line"><span className="auth-line-number">03</span><span className="auth-indent" /><span className="auth-column">email</span><span className="auth-punctuation">,</span></div>
              <div className="auth-code-line"><span className="auth-line-number">04</span><span className="auth-indent" /><span className="auth-column">password_hash</span></div>
              <div className="auth-code-line"><span className="auth-line-number">05</span><span className="auth-punctuation">)</span></div>
              <div className="auth-code-line"><span className="auth-line-number">06</span><span className="auth-keyword">VALUES</span> <span className="auth-punctuation">(</span></div>
              <div className="auth-code-line auth-input-line">
                <span className="auth-line-number">07</span><span className="auth-indent" /><span className="auth-punctuation">'</span>
                <input aria-describedby={displayNameError ? "auth-name-error" : undefined} aria-invalid={Boolean(displayNameError)} aria-label="Display name" autoComplete="name" maxLength={80} minLength={2} onBlur={() => markTouched("displayName")} onChange={(event) => setDisplayName(event.target.value)} placeholder="Your name" required value={displayName} />
                <span className="auth-punctuation">',</span>
              </div>
              {displayNameError && <p className="auth-field-error" id="auth-name-error">{displayNameError}</p>}
              <div className="auth-code-line auth-input-line">
                <span className="auth-line-number">08</span><span className="auth-indent" /><span className="auth-punctuation">'</span>
                <input aria-describedby={emailError ? "auth-email-error" : undefined} aria-invalid={Boolean(emailError)} aria-label="Email address" autoComplete="email" className="auth-email-input" onBlur={() => markTouched("email")} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required type="email" value={email} />
                <span className="auth-punctuation">',</span>
              </div>
              {emailError && <p className="auth-field-error" id="auth-email-error">{emailError}</p>}
              <div className="auth-code-line auth-input-line">
                <span className="auth-line-number">09</span><span className="auth-indent" /><span className="auth-function">hash</span><span className="auth-punctuation">('</span>
                <input aria-describedby={passwordError ? "auth-password-error" : "auth-password-help"} aria-invalid={Boolean(passwordError)} aria-label="Password" autoComplete="new-password" maxLength={128} minLength={15} onBlur={() => markTouched("password")} onChange={(event) => setPassword(event.target.value)} placeholder="15+ character passphrase" required type={showPassword ? "text" : "password"} value={password} />
                <button aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? "Hide" : "Show"}</button>
                <span className="auth-punctuation">')</span>
              </div>
              {passwordError ? <p className="auth-field-error" id="auth-password-error">{passwordError}</p> : <p className="auth-field-hint" id="auth-password-help">At least 15 characters · passphrases are welcome</p>}
              <div className="auth-code-line"><span className="auth-line-number">10</span><span className="auth-punctuation">);</span></div>
            </> : <>
              <div className="auth-code-line"><span className="auth-line-number">01</span><span className="auth-keyword">SELECT</span> <span className="auth-column">user_id, display_name</span></div>
              <div className="auth-code-line"><span className="auth-line-number">02</span><span className="auth-keyword">FROM</span> <span className="auth-table">users</span></div>
              <div className="auth-code-line"><span className="auth-line-number">03</span><span className="auth-keyword">WHERE</span> <span className="auth-column">email</span> <span className="auth-operator">=</span></div>
              <div className="auth-code-line auth-input-line">
                <span className="auth-line-number">04</span><span className="auth-indent" /><span className="auth-punctuation">'</span>
                <input aria-describedby={emailError ? "auth-email-error" : undefined} aria-invalid={Boolean(emailError)} aria-label="Email address" autoComplete="email" className="auth-email-input" onBlur={() => markTouched("email")} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required type="email" value={email} />
                <span className="auth-punctuation">'</span>
              </div>
              {emailError && <p className="auth-field-error" id="auth-email-error">{emailError}</p>}
              <div className="auth-code-line"><span className="auth-line-number">05</span><span className="auth-keyword">AND</span> <span className="auth-function">verify_password</span><span className="auth-punctuation">(</span></div>
              <div className="auth-code-line auth-input-line">
                <span className="auth-line-number">06</span><span className="auth-indent" /><span className="auth-punctuation">'</span>
                <input aria-describedby={passwordError ? "auth-password-error" : undefined} aria-invalid={Boolean(passwordError)} aria-label="Password" autoComplete="current-password" maxLength={128} onBlur={() => markTouched("password")} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" required type={showPassword ? "text" : "password"} value={password} />
                <button aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? "Hide" : "Show"}</button>
                <span className="auth-punctuation">', password_hash);</span>
              </div>
              {passwordError && <p className="auth-field-error" id="auth-password-error">{passwordError}</p>}
              <div className="auth-code-line"><span className="auth-line-number">07</span><span className="auth-punctuation">);</span></div>
            </>}
          </div>

          <div className="auth-editor-footer">
            <p><span className={`auth-ready-dot${busy ? " is-running" : ""}`} />{busy ? "VERIFYING CREDENTIALS..." : succeeded ? "REQUEST CONFIRMED" : "READY TO EXECUTE"}</p>
            <button className="primary-link auth-submit" disabled={busy} type="submit"><span aria-hidden="true">{busy ? "◌" : "▶"}</span>{busy ? "Executing…" : isRegister ? "Execute INSERT" : "Execute SELECT"}</button>
          </div>
        </form>

        <div aria-live="polite" className={`auth-terminal${serverError ? " has-error" : ""}${succeeded ? " has-success" : ""}`}>
          <span aria-hidden="true" className="auth-terminal-prompt">›</span>
          {serverError ? <p role="alert">{serverError}</p> : succeeded ? <p role="status">{isRegister ? <>Query OK, 1 row affected.<br /><strong>Welcome to Querio. Your SQL journey starts here.</strong></> : <>Authentication verified. Session established.<br /><strong>Opening your workspace…</strong></>}</p> : busy ? <p role="status">Sending a secure request to the account API…</p> : <p>{serverError ?? "The editor is a visual guide. Your credentials are handled by the secure account API."}</p>}
        </div>

        {!isRegister && <div className="auth-recovery">
          <button aria-expanded={recoveryOpen} className="auth-recovery-link" onClick={() => setRecoveryOpen((open) => !open)} type="button">Forgot password?</button>
          {recoveryOpen && <p>Password recovery is not available yet. Please contact the Querio administrator.</p>}
        </div>}
        <p className="auth-switch">{isRegister ? "Already have an account?" : "New to Querio?"} <a href={modeLink}>{isRegister ? "Sign in" : "Create an account"}</a></p>
      </section>
    </section>

    <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Practice progress syncs to your account after you sign in.</span><a href="/practice" className="back-top">Practice questions</a></footer>
  </main>;
}
