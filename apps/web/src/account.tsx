import { type FormEvent, useState } from "react";

export type User = { id: string; email: string; email_verified_at: string | null };
export type Session = { user: User; access_token: string; expires_in: number };
export type Organization = { id: string; name: string; plan_code: string };
export type Site = { id: string; name: string; canonical_domain: string; is_verified: boolean };
export const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, {
  session, body, signal, method = body ? "POST" : "GET",
}: { session?: Session; body?: object; signal?: AbortSignal; method?: string } = {}): Promise<T> {
  const headers = new Headers();
  if (session) headers.set("Authorization", `Bearer ${session.access_token}`);
  if (body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${apiBase}/api/v1${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined, signal, cache: "no-store",
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const detail = payload?.detail;
    const message = typeof detail === "string" ? detail
      : response.status === 422 ? "Check the fields and try again." : "The request could not be completed.";
    throw new ApiError(response.status, message);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export function AccountForm({ onSession }: { onSession: (session: Session) => void }) {
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    const password = String(fields.get("password"));
    const organizationName = String(fields.get("organization_name") ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const body = { email, password, ...(organizationName && { organization_name: organizationName }) };
      const session = await request<Session>(registering ? "/auth/register" : "/auth/login", { body });
      onSession(session);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "The API is unavailable. Try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account-layout">
      <section className="panel account-panel">
        <div className="brand account-brand"><span className="brand-mark">C</span>CookieLegal</div>
        <h1>{registering ? "Create your account" : "Sign in"}</h1>
        <form className="account-form" onSubmit={submit}>
          <label>Email <input name="email" type="email" autoComplete="email" maxLength={320} required /></label>
          <label>Password <input key={String(registering)} name="password" type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 12 : 1} maxLength={128} required /></label>
          {registering && <label>Workspace name <input name="organization_name" minLength={2} maxLength={160} /></label>}
          {error && <p role="alert">{error}</p>}
          <button className="primary-button" disabled={busy}>{busy ? "Please wait…" : registering ? "Create account" : "Sign in"}</button>
        </form>
        <button className="secondary-button" disabled={busy} onClick={() => {
          setRegistering(!registering);
          setError("");
        }}>{registering ? "Use an existing account" : "Create an account"}</button>
      </section>
    </main>
  );
}
