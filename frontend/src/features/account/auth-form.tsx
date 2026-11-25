"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { accountRequest, type AccountUser, useAuth } from "@/features/account/auth-context";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const [email, setEmail] = useState(""); const [displayName, setDisplayName] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const { refresh } = useAuth(); const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      await accountRequest<AccountUser>(isRegister ? "/api/v1/auth/register" : "/api/v1/auth/login", isRegister ? { email, display_name: displayName, password } : { email, password });
      await refresh(); router.replace("/dashboard"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to complete the request."); }
    finally { setBusy(false); }
  }
  return <main className="auth-page page-shell">
    <nav className="topbar" aria-label="Main navigation"><a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a><a className="nav-note" href="/practice">Browse questions</a></nav>
    <section className="auth-card" aria-labelledby="auth-title">
      <p className="eyebrow">Querio account</p><h1 id="auth-title">{isRegister ? "Create your account." : "Welcome back."}</h1>
      <p className="auth-description">{isRegister ? "Create an account for account features. Practice progress remains in this browser." : "Sign in to continue. Your browser based practice progress remains on this device."}</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        {isRegister && <label>Display name<input autoComplete="name" maxLength={80} minLength={2} onChange={(event) => setDisplayName(event.target.value)} required value={displayName} /></label>}
        <label>Email address<input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></label>
        <label>Password<input autoComplete={isRegister ? "new-password" : "current-password"} maxLength={128} minLength={isRegister ? 12 : undefined} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />{isRegister && <small>Use at least 12 characters.</small>}</label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="primary-link auth-submit" disabled={busy} type="submit">{busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}<span aria-hidden="true">↗</span></button>
      </form>
      <p className="auth-switch">{isRegister ? "Already have an account?" : "New to Querio?"} <a href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</a></p>
    </section>
    <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Your practice progress stays local to this browser.</span><a href="/practice" className="back-top">Practice questions</a></footer>
  </main>;
}
