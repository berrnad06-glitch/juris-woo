-- Storage for the Admin<->Partner Mandate's signed PDF. Separate bucket
-- from `incorporation-documents` — that bucket's RLS keys off
-- company_incorporation_requests (folder name = incorporation request id),
-- which a partner mandate doesn't always relate to (document_review
-- mandates don't reference an incorporation row at all). Path pattern:
-- `{partner_mandate_id}/mandat-signe.pdf`.
insert into storage.buckets (id, name, public)
values ('partner-mandate-documents', 'partner-mandate-documents', false)
on conflict (id) do nothing;

create policy "partner_mandate_docs_admin_all"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'partner-mandate-documents' and public.is_admin())
  with check (bucket_id = 'partner-mandate-documents' and public.is_admin());

create policy "partner_mandate_docs_lawyer_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'partner-mandate-documents'
    and exists (
      select 1 from public.partner_mandates pm
      join public.lawyers l on l.id = pm.lawyer_id
      where pm.id::text = (storage.foldername(name))[1]
        and l.auth_user_id = auth.uid()
    )
  );
