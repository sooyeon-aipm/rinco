begin;

alter table public.ai_usage
  add column if not exists is_unlimited boolean not null default false;

drop policy if exists "ai_usage_insert_own" on public.ai_usage;
drop policy if exists "ai_usage_update_own" on public.ai_usage;

revoke insert, update, delete
on public.ai_usage
from authenticated;

create or replace function public.record_ai_token_usage(added_tokens bigint)
returns table (used_tokens bigint, is_unlimited boolean)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.';
  end if;

  if added_tokens is null or added_tokens < 0 then
    raise exception '사용량 값이 올바르지 않습니다.';
  end if;

  return query
  insert into public.ai_usage (user_id, used_tokens)
  values (auth.uid(), added_tokens)
  on conflict (user_id) do update
    set used_tokens = public.ai_usage.used_tokens + excluded.used_tokens,
        updated_at = now()
  returning public.ai_usage.used_tokens, public.ai_usage.is_unlimited;
end;
$$;

revoke all on function public.record_ai_token_usage(bigint) from public;
grant execute on function public.record_ai_token_usage(bigint) to authenticated;

commit;
