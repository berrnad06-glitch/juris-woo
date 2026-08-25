-- Phase 4: narrow client-info access for lawyers.
-- Applied live via `apply_migration` (version 20260825103008).
--
-- Discovered while testing: lawyers have no `profiles` SELECT policy at
-- all (Phase 2/3 restrict it to the client themselves or admin), so the
-- lawyer-side document list's embedded `profiles!client_id(...)` select
-- silently returned null for every row ("Unknown client" in the UI).
-- Widening the profiles RLS SELECT policy so lawyers could read their
-- assigned clients' rows would leak plan/quota at the API level even
-- though the UI already deliberately hides billing info from lawyers
-- (see ClientInfoPanel showBilling={false} in lawyer/queue/$id.tsx) — so
-- instead of a broader table grant, this function returns only
-- name+email, and only for a document actually assigned to the calling
-- lawyer, enforced inside the function itself.
create function public.get_document_client_basic(p_document_id uuid)
returns table(name text, email text)
language sql
security definer
set search_path = public
stable
as $$
  select p.name, p.email
  from public.document_requests dr
  join public.profiles p on p.id = dr.client_id
  join public.lawyers l on l.id = dr.assigned_lawyer_id
  where dr.id = p_document_id and l.auth_user_id = auth.uid();
$$;

-- Intentionally left executable by `authenticated` (any signed-in lawyer
-- may call this — the ownership check inside the function is what scopes
-- it, not the grant) — `get_advisors` flags this as expected, not a gap.
revoke execute on function public.get_document_client_basic(uuid) from public, anon;
grant execute on function public.get_document_client_basic(uuid) to authenticated;
