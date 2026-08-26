-- Phase 7 pre-fix: Phase 3's client_id FK used ON DELETE CASCADE, which
-- would destroy a client's documents if their profiles row were ever
-- hard-deleted (direct SQL, a future admin-tool bug, anything outside the
-- soft-delete path this phase builds). RESTRICT makes Postgres itself
-- refuse a hard delete while any document_requests row still points to
-- that client — a second, database-level safety net underneath the
-- application-level soft-delete, not a replacement for it.
alter table public.document_requests
  drop constraint document_requests_client_id_fkey;

alter table public.document_requests
  add constraint document_requests_client_id_fkey
  foreign key (client_id) references public.profiles(id)
  on delete restrict;
