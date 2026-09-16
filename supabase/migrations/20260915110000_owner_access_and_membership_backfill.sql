-- Project owners must retain access even if an older workspace has no member row.
-- All existing RLS policies call this helper, so redefining it applies consistently
-- to documents, tasks, reviews, sources, handoffs, and AI conversation records.
create or replace function public.is_project_member(target_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.projects
    where id = target_project_id
      and owner_id = auth.uid()
  )
  or exists (
    select 1
    from public.project_members
    where project_id = target_project_id
      and user_id = auth.uid()
  );
$$;

-- Backfill membership for workspaces created before member rows were guaranteed.
insert into public.project_members (project_id, user_id, access_level, project_role)
select id, owner_id, '팀원', '기획자'
from public.projects
on conflict (project_id, user_id) do nothing;

-- Preserve the full AI-authored document body. The original columns remain
-- available for list views and relational queries.
alter table public.documents
  add column if not exists content jsonb not null default '{}'::jsonb;
