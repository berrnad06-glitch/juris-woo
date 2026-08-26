-- Phase 7: soft-delete/deactivate for clients, same convention as
-- lawyers.status from Phase 2/6 rather than a deleted_at timestamp.
alter table public.profiles
  add column status text not null default 'active'
    check (status in ('active', 'deactivated'));
