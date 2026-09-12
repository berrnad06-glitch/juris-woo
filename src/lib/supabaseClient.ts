import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  import.meta.env["VITE_SUPABASE_URL"] ??
  (typeof process !== "undefined" ? process.env?.["VITE_SUPABASE_URL"] : undefined);

const supabaseAnonKey =
  import.meta.env["VITE_SUPABASE_ANON_KEY"] ??
  (typeof process !== "undefined" ? process.env?.["VITE_SUPABASE_ANON_KEY"] : undefined);

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY — check .env.local or Vercel Environment Variables.",
  );
}

// Fallback to placeholder client during SSR or when credentials are not configured yet,
// preventing catastrophic 500 crashes on public routes.
export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key",
);
