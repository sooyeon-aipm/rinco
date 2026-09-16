-- UT 5명용 최소 계측 이벤트
-- 제품 원문·프롬프트·AI 응답은 metadata에 저장하지 않는다.
create table public.ut_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (event_name in (
    'prd_intake_opened',
    'prd_intake_submitted',
    'document_generation_started',
    'document_generation_completed',
    'document_generation_failed',
    'review_session_started',
    'review_session_ended',
    'recommendation_shown'
  )),
  session_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  attempt_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index ut_events_project_created_at_idx
  on public.ut_events (project_id, created_at);

create index ut_events_session_created_at_idx
  on public.ut_events (session_id, created_at);

create index ut_events_attempt_id_idx
  on public.ut_events (attempt_id)
  where attempt_id is not null;

alter table public.ut_events enable row level security;

create policy "ut_events_select_own_project"
on public.ut_events for select
using (
  user_id = auth.uid()
  and public.is_project_member(project_id)
);

create policy "ut_events_insert_own_project"
on public.ut_events for insert
with check (
  user_id = auth.uid()
  and public.is_project_member(project_id)
);
