-- Portfolio cloud storage setup for Supabase
-- 1) Replace leonorcarreira8@gmail.com below with the email used for Supabase Auth.
-- 2) Run this script in Supabase Dashboard > SQL Editor > New query.

create table if not exists public.portfolio_content (
  id integer primary key check (id = 1),
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.portfolio_content enable row level security;

-- SQL privileges are separate from RLS policies; grant the roles the
-- operations they need, while RLS continues to restrict writes to the owner.
grant usage on schema public to anon, authenticated;
grant select on public.portfolio_content to anon, authenticated;
grant insert, update on public.portfolio_content to authenticated;

drop policy if exists "Public can read portfolio content" on public.portfolio_content;
create policy "Public can read portfolio content"
on public.portfolio_content for select
to anon, authenticated
using (true);

drop policy if exists "Owner can insert portfolio content" on public.portfolio_content;
create policy "Owner can insert portfolio content"
on public.portfolio_content for insert
to authenticated
with check ((auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com');

drop policy if exists "Owner can update portfolio content" on public.portfolio_content;
create policy "Owner can update portfolio content"
on public.portfolio_content for update
to authenticated
using ((auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com')
with check ((auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com');

insert into public.portfolio_content (id, content)
values (1, '{}'::jsonb)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('portfolio-media', 'portfolio-media', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists "Public can view portfolio media" on storage.objects;
create policy "Public can view portfolio media"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'portfolio-media');

drop policy if exists "Owner can upload portfolio media" on storage.objects;
create policy "Owner can upload portfolio media"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'portfolio-media'
  and (auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com'
);

drop policy if exists "Owner can update portfolio media" on storage.objects;
create policy "Owner can update portfolio media"
on storage.objects for update
to authenticated
using (
  bucket_id = 'portfolio-media'
  and (auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com'
)
with check (
  bucket_id = 'portfolio-media'
  and (auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com'
);

drop policy if exists "Owner can delete portfolio media" on storage.objects;
create policy "Owner can delete portfolio media"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'portfolio-media'
  and (auth.jwt() ->> 'email') = 'leonorcarreira8@gmail.com'
);
