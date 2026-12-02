"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export interface AccountUser { id: string; email: string; display_name: string; role: string; created_at: string }
interface AuthContextValue { user: AccountUser | null; loading: boolean; refresh: () => Promise<AccountUser | null>; logout: () => Promise<void> }
const AuthContext = createContext<AuthContextValue | null>(null);
const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080").replace(/\/$/, "");

export async function accountRequest<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { method: body === undefined ? "GET" : "POST", credentials: "include", headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Could not connect to the account service. Check that the API is running and try again.");
  }
  const payload = await response.json().catch(() => ({})) as { message?: string; user?: T };
  if (!response.ok) throw new Error(payload.message || "The request could not be completed.");
  return (payload.user ?? payload) as T;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { const current = await accountRequest<AccountUser>("/api/v1/users/me"); setUser(current); return current; }
    catch { setUser(null); return null; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const logout = useCallback(async () => { await accountRequest<{ status: string }>("/api/v1/auth/logout", {}); setUser(null); }, []);
  const value = useMemo(() => ({ user, loading, refresh, logout }), [user, loading, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
