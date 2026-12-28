import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

type SessionState = 'checking' | 'signed-out' | 'signed-in';

interface SessionResponse {
  authenticated?: boolean;
  userId?: string;
  role?: string;
  error?: string;
}

async function readSession(): Promise<SessionResponse> {
  const response = await fetch('/api/auth/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return { authenticated: false };
  return response.json() as Promise<SessionResponse>;
}

async function refreshSession(): Promise<SessionResponse> {
  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return { authenticated: false };
  return response.json() as Promise<SessionResponse>;
}

export function WorkspaceAuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>('checking');
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const applySession = (session: SessionResponse) => {
    if (session.authenticated && session.userId) {
      setUserId(session.userId);
      setRole(session.role ?? 'authenticated');
      setState('signed-in');
      setError('');
      return true;
    }
    setUserId('');
    setRole('');
    setState('signed-out');
    return false;
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const current = await readSession();
        if (!active) return;
        if (!applySession(current)) {
          const refreshed = await refreshSession();
          if (!active) return;
          applySession(refreshed);
        }
      } catch {
        if (active) {
          setState('signed-out');
          setError('Unable to contact the authentication service. Check the connection and try again.');
        }
      }
    })();
    return () => { active = false; };
  }, []);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result = await response.json() as SessionResponse;
      if (!response.ok || !result.authenticated || !result.userId) {
        throw new Error(result.error ?? 'Sign-in failed. Check your details and try again.');
      }
      applySession(result);
      setPassword('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
    } finally {
      setPassword('');
      setUserId('');
      setRole('');
      setState('signed-out');
      setBusy(false);
    }
  };

  if (state === 'checking') {
    return <main className="min-h-screen bg-[#060913] text-slate-200 flex items-center justify-center p-6"><p className="text-sm text-slate-400">Checking secure workspace session…</p></main>;
  }

  if (state === 'signed-out') {
    return (
      <main className="min-h-screen bg-[#060913] text-slate-100 flex items-center justify-center p-5">
        <section className="w-full max-w-md rounded-2xl border border-cyan-900/60 bg-slate-950 p-6 shadow-2xl">
          <p className="text-[10px] uppercase tracking-[0.25em] text-cyan-300">Aether Warp · Secure Workspace</p>
          <h1 className="mt-3 text-2xl font-semibold">Sign in</h1>
          <p className="mt-2 text-sm text-slate-400">Use an existing, confirmed account in the connected Supabase Auth project.</p>
          <form className="mt-6 space-y-4" onSubmit={signIn}>
            <label className="block text-xs text-slate-300">Email
              <input autoComplete="username" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-cyan-500" />
            </label>
            <label className="block text-xs text-slate-300">Password
              <input autoComplete="current-password" type="password" required maxLength={1024} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-cyan-500" />
            </label>
            {error && <p role="alert" className="rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-xs text-rose-200">{error}</p>}
            <button disabled={busy} type="submit" className="w-full rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in securely'}</button>
          </form>
          <p className="mt-4 text-[10px] leading-5 text-slate-500">Session tokens are held in Secure, HttpOnly, SameSite cookies. They are not exposed to page JavaScript. Account creation and password recovery are managed through the Supabase Auth administrator.</p>
        </section>
      </main>
    );
  }

  return (
    <>
      <div className="fixed right-3 top-3 z-[100] flex items-center gap-2 rounded-lg border border-emerald-900/70 bg-slate-950/95 px-3 py-2 text-[10px] text-emerald-200 shadow-lg">
        <span>Authenticated · {role}</span>
        <button type="button" disabled={busy} onClick={() => void signOut()} className="rounded border border-slate-700 px-2 py-1 text-slate-200 disabled:opacity-50">Sign out</button>
      </div>
      {children}
    </>
  );
}
