import { type FormEvent, useState } from "react";

export type User = { id: string; email: string; display_name: string | null; email_verified_at: string | null };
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

export function AccountSettings({ session, onProfile, onPasswordChanged }: {
  session: Session;
  onProfile: (user: User) => void;
  onPasswordChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const displayName = String(fields.get("display_name")).trim();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const user = await request<User>("/auth/me", {
        session, method: "PATCH", body: { display_name: displayName || null },
      });
      onProfile(user);
      setMessage("Profile updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The profile could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request<void>("/auth/password", {
        session, body: {
          current_password: fields.get("current_password"),
          new_password: fields.get("new_password"),
        },
      });
      onPasswordChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The password could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel websites-panel">
    <h2>Profile</h2>
    <p>{session.user.email}</p>
    <form className="account-form" onSubmit={saveProfile}>
      <label>Display name <input name="display_name" minLength={2} maxLength={160}
        defaultValue={session.user.display_name ?? ""} autoComplete="name" /></label>
      <button className="primary-button" disabled={busy}>Save profile</button>
    </form>
    <h2>Change password</h2>
    <p>Changing your password signs you out on every device.</p>
    <form className="account-form" onSubmit={changePassword}>
      <label>Current password <input type="password" name="current_password" autoComplete="current-password"
        maxLength={128} required /></label>
      <label>New password <input type="password" name="new_password" autoComplete="new-password"
        minLength={12} maxLength={128} required /></label>
      <button className="primary-button" disabled={busy}>Change password</button>
    </form>
    {error && <p className="dashboard-alert" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </section>;
}
