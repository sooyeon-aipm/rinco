alter table public.projects
add column if not exists screen_spec jsonb;

comment on column public.projects.screen_spec is
'Current screen specification workspace state, including proposal, generatedScreens, and selectedScreenId.';
