import React, { createContext, useContext, useState, useEffect } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabaseClient';
import type { AdminUser } from '../../admin/mock/admins';
import { mockAdminUsers } from '../../admin/mock/admins';
import type { Lawyer } from '../types/document';
import type { Profile } from '../types/profile';
import type { Role } from '../types/auth';
import { profileFromRow, lawyerFromRow, type ProfileRow, type LawyerRow } from '../lib/dbRows';

// Phase 2: `client` and `lawyer` now come from real `profiles`/`lawyers`
// table reads instead of mock arrays or synthesized defaults. Role itself
// still lives in `user_metadata.role` (Phase 1's stand-in) since there's no
// `admins` table yet and lawyers don't have real Supabase accounts until
// Phase 6 — admin identity is still resolved against the mock roster, and
// a 'lawyer'-role session will only resolve a real row once RLS lets it
// (i.e. once Phase 6 populates `lawyers.auth_user_id`).
export type LoginResult =
  | { ok: true; role: Role }
  | { ok: false; reason: 'not_found' | 'bad_password' };

export type SignupResult =
  | { ok: true }
  | { ok: false; reason: 'email_taken' | 'weak_password' | 'unknown'; message: string };

export type ChangePasswordResult =
  | { ok: true }
  | { ok: false; reason: 'not_authenticated' | 'bad_current_password' };

export type RequestPasswordResetResult = { ok: true } | { ok: false; message: string };

export type ConfirmPasswordResetResult =
  | { ok: true }
  | { ok: false; reason: 'weak_password' | 'unknown'; message: string };

export type UpdateProfileResult = { ok: true } | { ok: false; message: string };

interface AuthContextValue {
  role: Role | null;
  isAuthed: boolean;
  isLoading: boolean;
  // Real Supabase auth user id — distinct from `admin.id`, which is a fake
  // id from the mock admin roster (mockAdminUsers), not a real DB id.
  // Needed anywhere that must reference the actual auth.users row, e.g.
  // admin_section_views.admin_id.
  userId: string | null;
  // The raw JWT metadata role, before the lawyer-row/admin-roster lookup
  // that `role` above depends on. A self-registered lawyer applicant has a
  // real session with sessionRole 'lawyer' the instant they verify their
  // email, well before an admin approves them and a `lawyers` row exists —
  // `role`/`isAuthed` correctly stay null/false for that person (no real
  // workspace access yet), but the lawyer route guard needs this raw value
  // to tell "never logged in" apart from "logged in, pending approval" and
  // show the right screen instead of bouncing to /login.
  sessionRole: Role | null;
  client: Profile | null;
  lawyer: Lawyer | null;
  admin: AdminUser | null;
  // Phase 6: set on a lawyer account created via the admin-lawyer-account
  // edge function (temp password, no SMTP flow). True until they complete
  // the forced password-change screen, which clears it via
  // supabase.auth.updateUser — never a table column, since it's auth
  // state, not lawyer-profile data.
  mustChangePassword: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  signup: (
    email: string,
    password: string,
    name: string,
    role?: 'client' | 'lawyer',
    extraMetadata?: Record<string, unknown>,
  ) => Promise<SignupResult>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<ChangePasswordResult>;
  requestPasswordReset: (email: string) => Promise<RequestPasswordResetResult>;
  confirmPasswordReset: (newPassword: string) => Promise<ConfirmPasswordResetResult>;
  updateProfile: (patch: {
    company?: string;
    country?: string;
    name?: string;
    selected_jurisdictions?: string[];
  }) => Promise<UpdateProfileResult>;
}

function roleFromSession(session: Session | null): Role | null {
  const raw = session?.user.user_metadata?.['role'];
  return raw === 'client' || raw === 'lawyer' || raw === 'admin' ? raw : null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [client, setClient] = useState<Profile | null>(null);
  const [lawyer, setLawyer] = useState<Lawyer | null>(null);
  // Which userId/email `client`/`lawyer` currently reflect (or attempted and
  // came back empty for) — compared against the *current* session inline,
  // not via a separate loading flag toggled from an effect. A flag set in an
  // effect lags one render behind the session becoming available, which is
  // exactly the render a route guard reads `isLoading`/`isAuthed` in; that
  // gap was enough to bounce a freshly-logged-in client back to /login
  // before its `profiles` row had loaded.
  const [profileFetchedFor, setProfileFetchedFor] = useState<string | null>(null);
  const [lawyerFetchedFor, setLawyerFetchedFor] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const metaRole = roleFromSession(session);
  const userId = session?.user.id ?? null;
  const userEmail = session?.user.email ?? null;

  useEffect(() => {
    if (metaRole !== 'client' || !userId) {
      setClient(null);
      setProfileFetchedFor(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, name, email, company, country, plan, docs_used_standard, docs_used_premium, docs_quota_standard, docs_quota_premium, status, stripe_customer_id, stripe_subscription_id, subscription_status, current_period_end, selected_jurisdictions, jurisdiction_override, free_legal_notice_credit')
      .eq('id', userId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        setClient(!error && data ? profileFromRow(data as ProfileRow) : null);
        setProfileFetchedFor(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [metaRole, userId]);

  useEffect(() => {
    if (metaRole !== 'lawyer' || !userId) {
      setLawyer(null);
      setLawyerFetchedFor(null);
      return;
    }
    let cancelled = false;
    // Matched by auth_user_id, not email — this is the real ownership
    // mechanism Phase 3's RLS and Phase 4's edge function both rely on.
    // A lawyer's login email has no reason to match their `lawyers.email`
    // (Phase 6 will issue them a real account by invite, not by requiring
    // identical addresses), so matching by email here was never correct
    // once a real `auth_user_id` column existed to match on instead.
    supabase
      .from('lawyers')
      .select('*')
      .eq('auth_user_id', userId)
      .eq('status', 'active')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setLawyer(!error && data ? lawyerFromRow(data as LawyerRow) : null);
        setLawyerFetchedFor(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [metaRole, userId]);

  const isLoading =
    sessionLoading ||
    (metaRole === 'client' && profileFetchedFor !== userId) ||
    (metaRole === 'lawyer' && lawyerFetchedFor !== userId);

  const admin =
    metaRole === 'admin' && userEmail
      ? mockAdminUsers.find(a => a.email.toLowerCase() === userEmail.toLowerCase()) ?? null
      : null;

  const isDemo = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1';

  const DEMO_CLIENT: Profile = {
    id: 'usr_demo_001',
    name: 'Omar T',
    email: 'omar@example.com',
    company: 'DK EVEN',
    country: 'Spain',
    role: 'client',
    plan: 'essential',
    docs_used_standard: 0,
    docs_quota_standard: 5,
    docs_used_premium: 0,
    docs_quota_premium: 2,
    selected_jurisdictions: ['France', 'Spain', 'Algeria'],
    jurisdiction_override: null,
    free_legal_notice_credit: false,
    status: 'active',
    stripe_customer_id: null,
    stripe_subscription_id: null,
    subscription_status: null,
    current_period_end: null,
  };

  const effectiveClient = isDemo ? DEMO_CLIENT : client;

  const role: Role | null =
    isDemo ? 'client' :
    metaRole === 'client' && client ? 'client' :
    metaRole === 'lawyer' && lawyer ? 'lawyer' :
    metaRole === 'admin' && admin ? 'admin' :
    null;

  const isAuthed = isDemo || role !== null;
  const mustChangePassword = session?.user.user_metadata?.['must_change_password'] === true;

  async function login(email: string, password: string): Promise<LoginResult> {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      return { ok: false, reason: 'bad_password' };
    }
    const resolvedRole = roleFromSession(data.session);
    if (!resolvedRole) {
      await supabase.auth.signOut();
      return { ok: false, reason: 'not_found' };
    }
    return { ok: true, role: resolvedRole };
  }

  async function signup(
    email: string,
    password: string,
    name: string,
    role: 'client' | 'lawyer' = 'client',
    extraMetadata: Record<string, unknown> = {},
  ): Promise<SignupResult> {
    // No manual profile insert here for a client — the `handle_new_user`
    // DB trigger creates the `profiles` row the instant this succeeds
    // (and, since the lawyer self-registration migration, correctly skips
    // that insert for role='lawyer' instead of creating a bogus profile).
    //
    // A lawyer applicant's confirmation link needs to land on `/lawyer`
    // (where LawyerGate renders LawyerApplicationGate's credentials form for
    // a session with no active `lawyers` row yet) rather than the default
    // site URL — otherwise they verify their email and land on the home
    // page with no obvious next step. Clients keep the default redirect
    // (their post-login destination doesn't depend on completing anything
    // else first).
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // extraMetadata carries a lawyer applicant's bar number and
        // jurisdictions, so LawyerApplicationGate can file the application
        // on first sign-in without asking for them again.
        data: { ...extraMetadata, name, role },
        ...(role === 'lawyer' ? { emailRedirectTo: `${window.location.origin}/lawyer` } : {}),
      },
    });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('already registered') || msg.includes('already exists')) {
        return { ok: false, reason: 'email_taken', message: error.message };
      }
      if (msg.includes('password')) {
        return { ok: false, reason: 'weak_password', message: error.message };
      }
      return { ok: false, reason: 'unknown', message: error.message };
    }
    return { ok: true };
  }

  async function logout() {
    await supabase.auth.signOut();
  }

  async function changePassword(currentPassword: string, newPassword: string): Promise<ChangePasswordResult> {
    if (!session?.user.email) return { ok: false, reason: 'not_authenticated' };
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: session.user.email,
      password: currentPassword,
    });
    if (reauthError) return { ok: false, reason: 'bad_current_password' };

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, reason: 'bad_current_password' };

    // Clears unconditionally — a no-op for accounts that never had the
    // flag (client/admin self-service password changes), and the actual
    // fix for a lawyer completing the Phase 6 forced first-change screen.
    // A user can update their own user_metadata this way; no admin API
    // needed for this part.
    await supabase.auth.updateUser({ data: { must_change_password: false } });
    return { ok: true };
  }

  async function requestPasswordReset(email: string): Promise<RequestPasswordResetResult> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    // Supabase doesn't report whether the email exists (avoids account
    // enumeration) — an error here is a real infra/rate-limit failure,
    // not "no such user".
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  }

  async function confirmPasswordReset(newPassword: string): Promise<ConfirmPasswordResetResult> {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      const reason = error.message.toLowerCase().includes('password') ? 'weak_password' : 'unknown';
      return { ok: false, reason, message: error.message };
    }
    return { ok: true };
  }

  async function updateProfile(patch: {
    company?: string;
    country?: string;
    name?: string;
    selected_jurisdictions?: string[];
  }): Promise<UpdateProfileResult> {
    if (!userId) return { ok: false, message: 'Not authenticated.' };
    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', userId)
      .select('id, name, email, company, country, plan, docs_used_standard, docs_used_premium, docs_quota_standard, docs_quota_premium, status, stripe_customer_id, stripe_subscription_id, subscription_status, current_period_end, selected_jurisdictions, jurisdiction_override, free_legal_notice_credit')
      .single();
    if (error || !data) return { ok: false, message: error?.message ?? 'Update failed.' };
    setClient(profileFromRow(data as ProfileRow));
    return { ok: true };
  }

  return (
    <AuthContext.Provider
      value={{
        role,
        isAuthed,
        isLoading,
        userId,
        sessionRole: metaRole,
        client: effectiveClient,
        lawyer,
        admin,
        mustChangePassword,
        login,
        signup,
        logout,
        changePassword,
        requestPasswordReset,
        confirmPasswordReset,
        updateProfile,
      }}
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
  const { role, isLoading, client, logout, changePassword, updateProfile } = useAuth();
  const isAuthed = role === 'client' && client !== null;
  return { isAuthed, isLoading, user: isAuthed ? client : null, logout, changePassword, updateProfile };
}

export function useLawyerAuth() {
  const { role, isLoading, lawyer, logout, changePassword, mustChangePassword } = useAuth();
  const isAuthed = role === 'lawyer' && lawyer !== null;
  return { isAuthed, isLoading, lawyer: isAuthed ? lawyer : null, logout, changePassword, mustChangePassword };
}

export function useAdminAuth() {
  const { role, isLoading, admin, userId, logout, changePassword } = useAuth();
  const isAuthed = role === 'admin' && admin !== null;
  return { isAuthed, isLoading, admin: isAuthed ? admin : null, adminId: isAuthed ? userId : null, logout, changePassword };
}
