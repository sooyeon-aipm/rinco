-- Create the application profile as soon as Supabase Auth creates a user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, name, access_level, primary_role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    '팀원',
    '기획자'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- The owner must be able to read a project before the initial member row exists.
drop policy if exists "projects_select_member" on public.projects;
create policy "projects_select_member_or_owner"
on public.projects for select
using (owner_id = auth.uid() or public.is_project_member(id));

create policy "projects_delete_owner"
on public.projects for delete
using (owner_id = auth.uid());

create policy "project_members_delete_owner"
on public.project_members for delete
using (
  exists (
    select 1 from public.projects
    where projects.id = project_id and projects.owner_id = auth.uid()
  )
);

-- Bucket and policies for project source files. Files are scoped to the uploader's user id.
insert into storage.buckets (id, name, public)
values ('project-sources', 'project-sources', false)
on conflict (id) do nothing;

create policy "project_sources_upload_own_folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'project-sources'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "project_sources_read_own_folder"
on storage.objects for select to authenticated
using (
  bucket_id = 'project-sources'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "project_sources_delete_own_folder"
on storage.objects for delete to authenticated
using (
  bucket_id = 'project-sources'
  and (storage.foldername(name))[1] = auth.uid()::text
);
