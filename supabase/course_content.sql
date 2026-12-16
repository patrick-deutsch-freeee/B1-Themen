create table public.course_content (
  content_key text primary key,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

alter table public.course_content enable row level security;

revoke all on public.course_content from anon, authenticated;
grant select on public.course_content to anon, authenticated;

create policy "Read published course content"
  on public.course_content for select to anon, authenticated
  using (true);
