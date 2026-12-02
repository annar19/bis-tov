create table public.journal_snapshots (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and pg_column_size(snapshot) <= 1048576
  )
);

alter table public.journal_snapshots enable row level security;
revoke all on public.journal_snapshots from anon, authenticated;
grant select, insert, update on public.journal_snapshots to authenticated;

create policy "Read own journal" on public.journal_snapshots
  for select to authenticated using ((select auth.uid()) = owner_id);

create policy "Create own journal" on public.journal_snapshots
  for insert to authenticated with check ((select auth.uid()) = owner_id);

create policy "Update own journal" on public.journal_snapshots
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
