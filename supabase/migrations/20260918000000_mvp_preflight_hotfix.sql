-- Rinco MVP 배포 전 Supabase 보강 SQL
-- 기존 데이터를 삭제하지 않으며, 필요한 객체가 이미 있으면 재실행해도 안전합니다.

begin;

-- 최신 문서/화면설계서 상태 저장
alter table public.projects
  add column if not exists screen_spec jsonb;

alter table public.documents
  add column if not exists content jsonb not null default '{}'::jsonb;

-- 업무 완료 검토 및 담당자 표시 정보
alter table public.tasks
  add column if not exists is_completed boolean not null default false,
  add column if not exists due_date date,
  add column if not exists priority text default '보통',
  add column if not exists sort_order integer not null default 0,
  add column if not exists origin_type text default 'manual',
  add column if not exists completion_review jsonb,
  add column if not exists assignee_name text,
  add column if not exists assignee_role text;

update public.tasks
set status = case
  when status in ('확인 대기', '검토') then '검토 필요'
  when status = '전달 완료' then '완료'
  else status
end
where status in ('확인 대기', '검토', '전달 완료');

alter table public.tasks
  drop constraint if exists tasks_status_check;

alter table public.tasks
  add constraint tasks_status_check
  check (status in ('진행 중', '검토 필요', '완료'));

create index if not exists tasks_project_status_idx
  on public.tasks (project_id, status);

create index if not exists tasks_due_date_idx
  on public.tasks (due_date);

-- HF-05: 동일 문서의 동일 REQ 코드는 복합키로 갱신되어야 합니다.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.document_requirements'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (document_id, requirement_code)'
  ) then
    alter table public.document_requirements
      add constraint document_requirements_document_id_requirement_code_key
      unique (document_id, requirement_code);
  end if;
end
$$;

-- 프로젝트 소유자도 멤버 행이 없어도 접근할 수 있도록 보강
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

insert into public.project_members (project_id, user_id, access_level, project_role)
select id, owner_id, '팀원', '기획자'
from public.projects
on conflict (project_id, user_id) do nothing;

-- 사용자 행동 측정 테이블
create table if not exists public.ut_events (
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

create index if not exists ut_events_project_created_at_idx
  on public.ut_events (project_id, created_at);

create index if not exists ut_events_session_created_at_idx
  on public.ut_events (session_id, created_at);

create index if not exists ut_events_attempt_id_idx
  on public.ut_events (attempt_id)
  where attempt_id is not null;

alter table public.ut_events enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ut_events'
      and policyname = 'ut_events_select_own_project'
  ) then
    create policy "ut_events_select_own_project"
      on public.ut_events for select
      using (user_id = auth.uid() and public.is_project_member(project_id));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ut_events'
      and policyname = 'ut_events_insert_own_project'
  ) then
    create policy "ut_events_insert_own_project"
      on public.ut_events for insert
      with check (user_id = auth.uid() and public.is_project_member(project_id));
  end if;
end
$$;

commit;
