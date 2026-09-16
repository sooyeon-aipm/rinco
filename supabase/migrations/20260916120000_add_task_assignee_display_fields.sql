-- MVP 작업 담당자 표시 정보
-- 가입 멤버가 아닌 사람이나 팀도 담당자로 표시할 수 있도록 자유 입력 필드를 둔다.
alter table public.tasks
  add column if not exists assignee_name text,
  add column if not exists assignee_role text;

comment on column public.tasks.assignee_name is 'MVP 담당자 이름 또는 팀명';
comment on column public.tasks.assignee_role is '담당자의 직군 또는 팀 역할';
