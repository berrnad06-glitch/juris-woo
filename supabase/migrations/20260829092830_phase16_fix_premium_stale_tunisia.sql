-- Phase 16: fix_premium_stale_tunisia — Applied live via the Supabase MCP
-- `apply_migration` tool and mirrored here per the standing file-tracking
-- instruction.
--
-- The jurisdiction card swap (Phase 15's prompt) removed Morocco/Tunisia
-- from src/constants/wizardOptions.ts entirely, but the premium plan's
-- fixed_jurisdictions (seeded in Phase 11) still listed Tunisia. Low
-- stakes — the Plans page and plan-based UI are already hidden and this
-- table no longer drives the live document-generation flow — but cheap
-- to fix cleanly. Confirmed the live value before writing this
-- (["France","Spain","Algeria","Tunisia","UAE","United Kingdom","United
-- States"]) rather than assuming its contents.
update public.plans
set fixed_jurisdictions = fixed_jurisdictions - 'Tunisia'
where id = 'premium';
