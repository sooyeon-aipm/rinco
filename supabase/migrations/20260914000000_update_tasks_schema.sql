-- 1. 기존 tasks 테이블의 status 제약조건 수정 (기존: '확인 대기' -> 개선: '검토 필요')
ALTER TABLE public.tasks 
  DROP CONSTRAINT IF EXISTS tasks_status_check;

ALTER TABLE public.tasks 
  ADD CONSTRAINT tasks_status_check 
  CHECK (status IN ('진행 중', '검토 필요', '완료'));

-- 2. 신규 필수 컬럼 추가 (존재하지 않는 경우)
ALTER TABLE public.tasks 
  ADD COLUMN IF NOT EXISTS is_completed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT '보통' CHECK (priority IN ('낮음', '보통', '높음', '긴급')),
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS origin_type TEXT DEFAULT 'manual' CHECK (origin_type IN ('manual', 'ai_recommendation', 'prd_derivation', 'review_action'));

-- 3. 검색 및 정렬 성능을 위한 인덱스 생성
CREATE INDEX IF NOT EXISTS tasks_project_status_idx ON public.tasks (project_id, status);
CREATE INDEX IF NOT EXISTS tasks_due_date_idx ON public.tasks (due_date);

-- 4. RLS (Row Level Security) 정책 유지 확인
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = '프로젝트 멤버는 태스크를 조회할 수 있다') THEN
    CREATE POLICY "프로젝트 멤버는 태스크를 조회할 수 있다" 
      ON public.tasks FOR SELECT 
      USING (is_project_member(project_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = '프로젝트 멤버는 태스크를 생성할 수 있다') THEN
    CREATE POLICY "프로젝트 멤버는 태스크를 생성할 수 있다" 
      ON public.tasks FOR INSERT 
      WITH CHECK (is_project_member(project_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = '프로젝트 멤버는 태스크를 수정할 수 있다') THEN
    CREATE POLICY "프로젝트 멤버는 태스크를 수정할 수 있다" 
      ON public.tasks FOR UPDATE 
      USING (is_project_member(project_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = '프로젝트 멤버는 태스크를 삭제할 수 있다') THEN
    CREATE POLICY "프로젝트 멤버는 태스크를 삭제할 수 있다" 
      ON public.tasks FOR DELETE 
      USING (is_project_member(project_id));
  END IF;
END $$;
