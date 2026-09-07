create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text,
  access_level text check (access_level in ('관리자', '팀원', '게스트', '기타')),
  primary_role text check (primary_role in ('기획자', '개발자', '디자이너', 'QA', '사업', '기타')),
  responsibility text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  goal text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  access_level text not null default '팀원' check (access_level in ('관리자', '팀원', '게스트', '기타')),
  project_role text check (project_role in ('기획자', '개발자', '디자이너', 'QA', '사업', '기타')),
  responsibility text,
  joined_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create table public.project_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  file_name text not null,
  file_type text,
  file_size bigint,
  storage_bucket text,
  storage_path text,
  extracted_text text,
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  title text not null,
  document_type text not null default '기능정의서',
  version text not null default 'v0.1',
  status text not null default 'draft' check (status in ('draft', 'reviewing', 'approved', 'handed_off', 'archived')),
  overview text,
  user_flow text,
  done_criteria text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger documents_set_updated_at
before update on public.documents
for each row execute function public.set_updated_at();

create table public.document_requirements (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  requirement_code text not null,
  title text not null,
  body text,
  is_confirmed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, requirement_code)
);

create trigger document_requirements_set_updated_at
before update on public.document_requirements
for each row execute function public.set_updated_at();

create table public.document_exceptions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  exception_code text,
  body text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.document_confirmed_notes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.review_items (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  reviewer_role text not null check (reviewer_role in ('개발자', '디자이너', 'QA', '기획자', '사업', '기타')),
  target_code text,
  title text not null,
  reason text,
  impact text,
  evidence text,
  suggestion text,
  status text not null default 'open' check (status in ('open', 'applied', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger review_items_set_updated_at
before update on public.review_items
for each row execute function public.set_updated_at();

create table public.handoffs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  sender_id uuid references public.profiles(id) on delete set null,
  recipient_text text,
  message text,
  status text not null default 'draft' check (status in ('draft', 'sent', 'cancelled')),
  additional_work_count integer not null default 0,
  estimated_effort text,
  schedule_impact text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger handoffs_set_updated_at
before update on public.handoffs
for each row execute function public.set_updated_at();

create table public.handoff_artifacts (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs(id) on delete cascade,
  artifact_type text not null,
  artifact_title text not null,
  document_id uuid references public.documents(id) on delete set null,
  source_id uuid references public.project_sources(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  title text not null,
  background text,
  status text not null default '진행 중' check (status in ('진행 중', '확인 대기', '완료', '전달 완료')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  actor_text text,
  action_text text not null,
  target_text text,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger ai_conversations_set_updated_at
before update on public.ai_conversations
for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  body text not null,
  model text,
  created_at timestamptz not null default now()
);

create index project_members_user_id_idx on public.project_members(user_id);
create index project_sources_project_id_idx on public.project_sources(project_id);
create index documents_project_id_idx on public.documents(project_id);
create index document_requirements_document_id_idx on public.document_requirements(document_id);
create index review_items_document_id_idx on public.review_items(document_id);
create index tasks_project_id_idx on public.tasks(project_id);
create index tasks_assignee_id_idx on public.tasks(assignee_id);
create index notifications_user_id_idx on public.notifications(user_id);
create index ai_conversations_project_id_idx on public.ai_conversations(project_id);
create index ai_messages_conversation_id_idx on public.ai_messages(conversation_id);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_sources enable row level security;
alter table public.documents enable row level security;
alter table public.document_requirements enable row level security;
alter table public.document_exceptions enable row level security;
alter table public.document_confirmed_notes enable row level security;
alter table public.review_items enable row level security;
alter table public.handoffs enable row level security;
alter table public.handoff_artifacts enable row level security;
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

create or replace function public.is_project_member(target_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.project_members
    where project_id = target_project_id
      and user_id = auth.uid()
  );
$$;

create policy "profiles_select_own"
on public.profiles for select
using (id = auth.uid());

create policy "profiles_insert_own"
on public.profiles for insert
with check (id = auth.uid());

create policy "profiles_update_own"
on public.profiles for update
using (id = auth.uid())
with check (id = auth.uid());

create policy "projects_select_member"
on public.projects for select
using (public.is_project_member(id));

create policy "projects_insert_owner"
on public.projects for insert
with check (owner_id = auth.uid());

create policy "projects_update_owner"
on public.projects for update
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create policy "project_members_select_member"
on public.project_members for select
using (public.is_project_member(project_id));

create policy "project_members_insert_self_or_owner"
on public.project_members for insert
with check (
  user_id = auth.uid()
  or exists (
    select 1 from public.projects
    where projects.id = project_id
      and projects.owner_id = auth.uid()
  )
);

create policy "project_members_update_owner"
on public.project_members for update
using (
  exists (
    select 1 from public.projects
    where projects.id = project_id
      and projects.owner_id = auth.uid()
  )
);

create policy "project_sources_member_all"
on public.project_sources for all
using (public.is_project_member(project_id))
with check (public.is_project_member(project_id));

create policy "documents_member_all"
on public.documents for all
using (public.is_project_member(project_id))
with check (public.is_project_member(project_id));

create policy "document_requirements_member_all"
on public.document_requirements for all
using (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
)
with check (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
);

create policy "document_exceptions_member_all"
on public.document_exceptions for all
using (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
)
with check (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
);

create policy "document_confirmed_notes_member_all"
on public.document_confirmed_notes for all
using (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
)
with check (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
);

create policy "review_items_member_all"
on public.review_items for all
using (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
)
with check (
  exists (
    select 1 from public.documents
    where documents.id = document_id
      and public.is_project_member(documents.project_id)
  )
);

create policy "handoffs_member_all"
on public.handoffs for all
using (public.is_project_member(project_id))
with check (public.is_project_member(project_id));

create policy "handoff_artifacts_member_all"
on public.handoff_artifacts for all
using (
  exists (
    select 1 from public.handoffs
    where handoffs.id = handoff_id
      and public.is_project_member(handoffs.project_id)
  )
)
with check (
  exists (
    select 1 from public.handoffs
    where handoffs.id = handoff_id
      and public.is_project_member(handoffs.project_id)
  )
);

create policy "tasks_member_all"
on public.tasks for all
using (public.is_project_member(project_id))
with check (public.is_project_member(project_id));

create policy "notifications_select_own"
on public.notifications for select
using (user_id = auth.uid());

create policy "notifications_update_own"
on public.notifications for update
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "notifications_insert_member"
on public.notifications for insert
with check (
  user_id = auth.uid()
);

create policy "ai_conversations_member_all"
on public.ai_conversations for all
using (public.is_project_member(project_id))
with check (public.is_project_member(project_id));

create policy "ai_messages_member_all"
on public.ai_messages for all
using (
  exists (
    select 1 from public.ai_conversations
    where ai_conversations.id = conversation_id
      and public.is_project_member(ai_conversations.project_id)
  )
)
with check (
  exists (
    select 1 from public.ai_conversations
    where ai_conversations.id = conversation_id
      and public.is_project_member(ai_conversations.project_id)
  )
);
