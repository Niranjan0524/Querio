"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/account/auth-context";
import { announceNavigationStart } from "@/components/navigation-loading-indicator";

export function Brand() {
  return <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark">q</span><span>querio</span></a>;
}

export function AccountActions() {
  const { user, loading, logout } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function handleLogout() {
    setBusy(true); setError(null);
    try { await logout(); announceNavigationStart(); router.push("/"); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to sign out."); }
    finally { setBusy(false); }
  }
  if (loading) return <span className="account-status" role="status"><i aria-hidden="true" />Checking account…</span>;
  if (!user) return <a className="account-link account-signin-link" href="/login"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg><span>Sign in</span></a>;
  return <div className="account-actions"><span aria-hidden="true" className="account-avatar">{user.display_name.trim().slice(0, 1).toUpperCase()}</span>{user.role === "admin" && <a className="account-link admin-analytics-link" href="/admin/analytics">Analytics</a>}<span className="account-greeting" title={user.email}>Hi, {user.display_name}</span><button className="account-link account-signout" disabled={busy} onClick={() => void handleLogout()} type="button">{busy ? "Signing out…" : "Sign out"}</button>{error && <span className="account-action-error" role="alert">{error}</span>}</div>;
}
