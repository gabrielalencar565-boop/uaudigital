-- Responsável por etapa do onboarding (aparece em Minhas tarefas da pessoa).
alter table public.onboarding_steps add column assignee_id uuid references auth.users(id) on delete set null;
create index onboarding_steps_assignee_idx on public.onboarding_steps (assignee_id) where assignee_id is not null;

create or replace function public.start_onboarding(p_name text, p_started_on date, p_steps jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.onboardings (name, started_on) values (btrim(p_name), p_started_on) returning id into v_id;
  insert into public.onboarding_steps (onboarding_id, position, title, who, due_on, action, assignee_id)
  select v_id, s.n, s.step ->> 'title', coalesce(s.step ->> 'who', ''),
         p_started_on + coalesce((s.step ->> 'days')::int, 0), s.step ->> 'action',
         nullif(s.step ->> 'assignee_id', '')::uuid
  from jsonb_array_elements(p_steps) with ordinality as s(step, n);
  return v_id;
end;
$$;
