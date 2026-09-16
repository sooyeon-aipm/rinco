-- Apply separately to the remote database before using completion reviews.
alter table public.tasks add column if not exists completion_review jsonb;
