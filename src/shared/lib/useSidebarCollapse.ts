import { useEffect, useState } from 'react';

const COLLAPSED_BREAKPOINT = '(max-width: 1279px)';

export function useSidebarCollapse(storageKey: string) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    } catch {}
    return typeof window !== 'undefined' && window.matchMedia(COLLAPSED_BREAKPOINT).matches;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, String(collapsed));
    } catch {}
  }, [storageKey, collapsed]);

  return {
    collapsed,
    toggle: () => setCollapsed(v => !v),
  };
}
