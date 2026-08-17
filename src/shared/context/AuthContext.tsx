import React, { createContext, useContext, useState, useEffect } from 'react';
import { useDocumentStore } from './DocumentStoreContext';
import type { ClientUser } from '../../client/mock/myDocuments';
import { CLIENT_PASSWORD, mockClientUsers } from '../../client/mock/myDocuments';
import type { AdminUser } from '../../admin/mock/admins';
import { ADMIN_PASSWORD, mockAdminUsers } from '../../admin/mock/admins';
import type { Lawyer } from '../types/document';
import type { Role } from '../types/auth';

// TODO: replace with a real identity provider (Supabase Auth or similar).
// Until then, one login form resolves the account's role by matching the
// email against each portal's user list, then checks that portal's shared
// demo password — a single entry point instead of three parallel login pages.
const REVIEWER_PASSWORD = 'Reviewer@123';
const SESSION_KEY = 'jw_auth_session';
// Per-account password overrides, keyed by lowercased email. Lets each demo
// account diverge from its shared role password once the holder changes it,
// without needing a real identity provider yet.
const PASSWORD_OVERRIDES_KEY = 'jw_password_overrides';

interface Session {
  role: Role;
  email: string;
}

export type LoginResult =
  | { ok: true; role: Role }
  | { ok: false; reason: 'not_found' | 'bad_password' };

export type ChangePasswordResult =
  | { ok: true }
  | { ok: false; reason: 'not_authenticated' | 'bad_current_password' };

interface AuthContextValue {
  role: Role | null;
  isAuthed: boolean;
  isLoading: boolean;
  client: ClientUser | null;
  lawyer: Lawyer | null;
  admin: AdminUser | null;
  login: (email: string, password: string) => LoginResult;
  logout: () => void;
  changePassword: (currentPassword: string, newPassword: string) => ChangePasswordResult;
}

function defaultPasswordFor(role: Role): string {
  switch (role) {
    case 'client': return CLIENT_PASSWORD;
    case 'lawyer': return REVIEWER_PASSWORD;
    case 'admin': return ADMIN_PASSWORD;
  }
}

function readPasswordOverrides(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(PASSWORD_OVERRIDES_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function expectedPasswordFor(role: Role, email: string): string {
  const overrides = readPasswordOverrides();
  return overrides[email.toLowerCase()] ?? defaultPasswordFor(role);
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { lawyers } = useDocumentStore();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (raw) {
      try {
        setSession(JSON.parse(raw) as Session);
      } catch {
        window.localStorage.removeItem(SESSION_KEY);
      }
    }
    setIsLoading(false);
  }, []);

  const client =
    session?.role === 'client'
      ? mockClientUsers.find(u => u.email === session.email && u.role === 'client') ?? null
      : null;
  const lawyer =
    session?.role === 'lawyer'
      ? lawyers.find(l => l.email === session.email && l.role === 'lawyer' && l.status === 'active') ?? null
      : null;
  const admin =
    session?.role === 'admin'
      ? mockAdminUsers.find(a => a.email === session.email && a.role === 'admin') ?? null
      : null;

  const isAuthed =
    session?.role === 'client' ? client !== null :
    session?.role === 'lawyer' ? lawyer !== null :
    session?.role === 'admin' ? admin !== null :
    false;

  function persist(next: Session) {
    setSession(next);
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  }

  function login(email: string, password: string): LoginResult {
    const normalized = email.trim().toLowerCase();

    // Each account object carries its own `role` — that field (not which
    // array it happened to be found in) is what drives the session and,
    // downstream, which portal the route guards send the user to.
    const clientMatch = mockClientUsers.find(u => u.email.toLowerCase() === normalized);
    if (clientMatch && clientMatch.role === 'client') {
      if (password !== expectedPasswordFor(clientMatch.role, clientMatch.email)) return { ok: false, reason: 'bad_password' };
      persist({ role: clientMatch.role, email: clientMatch.email });
      return { ok: true, role: clientMatch.role };
    }

    const lawyerMatch = lawyers.find(
      l => l.email.toLowerCase() === normalized && l.status === 'active',
    );
    if (lawyerMatch && lawyerMatch.role === 'lawyer') {
      if (password !== expectedPasswordFor(lawyerMatch.role, lawyerMatch.email)) return { ok: false, reason: 'bad_password' };
      persist({ role: lawyerMatch.role, email: lawyerMatch.email });
      return { ok: true, role: lawyerMatch.role };
    }

    const adminMatch = mockAdminUsers.find(a => a.email.toLowerCase() === normalized);
    if (adminMatch && adminMatch.role === 'admin') {
      if (password !== expectedPasswordFor(adminMatch.role, adminMatch.email)) return { ok: false, reason: 'bad_password' };
      persist({ role: adminMatch.role, email: adminMatch.email });
      return { ok: true, role: adminMatch.role };
    }

    return { ok: false, reason: 'not_found' };
  }

  function logout() {
    setSession(null);
    window.localStorage.removeItem(SESSION_KEY);
  }

  function changePassword(currentPassword: string, newPassword: string): ChangePasswordResult {
    if (!session) return { ok: false, reason: 'not_authenticated' };
    if (currentPassword !== expectedPasswordFor(session.role, session.email)) {
      return { ok: false, reason: 'bad_current_password' };
    }
    const overrides = readPasswordOverrides();
    overrides[session.email.toLowerCase()] = newPassword;
    window.localStorage.setItem(PASSWORD_OVERRIDES_KEY, JSON.stringify(overrides));
    return { ok: true };
  }

  return (
    <AuthContext.Provider
      value={{ role: session?.role ?? null, isAuthed, isLoading, client, lawyer, admin, login, logout, changePassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

// Thin per-portal selectors so existing dashboard/lawyer/admin UI code can
// keep reading { user | lawyer, isAuthed, logout } without knowing about
// the other two portals' shapes.
export function useClientAuth() {
  const { role, isLoading, client, logout, changePassword } = useAuth();
  const isAuthed = role === 'client' && client !== null;
  return { isAuthed, isLoading, user: isAuthed ? client : null, logout, changePassword };
}

export function useLawyerAuth() {
  const { role, isLoading, lawyer, logout, changePassword } = useAuth();
  const isAuthed = role === 'lawyer' && lawyer !== null;
  return { isAuthed, isLoading, lawyer: isAuthed ? lawyer : null, logout, changePassword };
}

export function useAdminAuth() {
  const { role, isLoading, admin, logout, changePassword } = useAuth();
  const isAuthed = role === 'admin' && admin !== null;
  return { isAuthed, isLoading, admin: isAuthed ? admin : null, logout, changePassword };
}
