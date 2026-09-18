begin;

create table if not exists public.ai_usage (
  user_id uuid primary key
    references auth.users(id)
    on delete cascade,
  used_tokens bigint not null default 0
    check (used_tokens >= 0),
  updated_at timestamptz not null default now()
);

alter table public.ai_usage enable row level security;

grant select, insert, update
on public.ai_usage
to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'ai_usage'
      and policyname = 'ai_usage_select_own'
  ) then
    create policy "ai_usage_select_own"
      on public.ai_usage for select
      using (user_id = auth.uid());
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'ai_usage'
      and policyname = 'ai_usage_insert_own'
  ) then
    create policy "ai_usage_insert_own"
      on public.ai_usage for insert
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'ai_usage'
      and policyname = 'ai_usage_update_own'
  ) then
    create policy "ai_usage_update_own"
      on public.ai_usage for update
      using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;
end
$$;

create index if not exists ai_usage_updated_at_idx
  on public.ai_usage(updated_at);

commit;
