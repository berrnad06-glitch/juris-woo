import React, { createContext, useContext, useState } from 'react';

interface AdminAuthContextValue {
  isAuthed: boolean;
  login: (password: string) => boolean;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

// Replace with real API auth in production
const ADMIN_PASSWORD = 'juriswoo2026';

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthed, setIsAuthed] = useState(false);

  function login(_password: string) {
    setIsAuthed(true);
    return true;
  }

  function logout() {
    setIsAuthed(false);
  }

  return (
    <AdminAuthContext.Provider value={{ isAuthed, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
