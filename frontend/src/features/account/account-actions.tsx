"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/account/auth-context";

export function AccountActions() {
  const { user, loading, logout } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function handleLogout() {
    setBusy(true); setError(null);
    try { await logout(); router.push("/"); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to sign out."); }
    finally { setBusy(false); }
  }
  if (loading) return <span className="account-status" role="status">Checking account…</span>;
  if (!user) return <a className="account-link" href="/login">Sign in</a>;
  return <div className="account-actions"><span className="account-greeting" title={user.email}>Hi, {user.display_name}</span><button className="account-link account-signout" disabled={busy} onClick={() => void handleLogout()} type="button">{busy ? "Signing out…" : "Sign out"}</button>{error && <span className="account-action-error" role="alert">{error}</span>}</div>;
}
