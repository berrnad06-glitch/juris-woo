-- Fix: lawyers_select_by_assigned_client (added in phase17) queried
-- document_requests directly inside a `using` clause, and
-- document_requests_lawyer_select_own already queries lawyers — the two
-- policies together created infinite RLS recursion (Postgres error
-- 42P17: "infinite recursion detected in policy for relation
-- document_requests"), breaking every document_requests insert/select
-- for every role, not just clients. Caught live testing a real document
-- submission right after phase17 shipped.
--
-- Route through a security definer function instead, same pattern as
-- is_admin() / get_document_client_basic() elsewhere in this project —
-- it runs as the function owner, which bypasses RLS on the inner
-- document_requests lookup, so there's no cycle.
create or replace function public.is_lawyer_assigned_to_client_document(p_lawyer_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.document_requests
    where assigned_lawyer_id = p_lawyer_id
      and client_id = auth.uid()
  );
$$;

revoke execute on function public.is_lawyer_assigned_to_client_document(uuid) from public, anon;
grant execute on function public.is_lawyer_assigned_to_client_document(uuid) to authenticated;

drop policy "lawyers_select_by_assigned_client" on public.lawyers;

create policy "lawyers_select_by_assigned_client"
  on public.lawyers for select
  using (public.is_lawyer_assigned_to_client_document(id));
