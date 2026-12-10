-- Substituição temporária de responsável por cliente (férias, ausência).
-- Durante o período, toda tarefa do cliente que seria atribuída à titular vai para a substituta, venha de onde vier
-- (criação, avanço de etapa, reabertura para alteração). Tarefas que já estavam com a titular não mudam, e o que a
-- substituta pegou continua com ela depois do fim.

create table public.assignee_substitutions (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency_id() references public.agencies(id),
  client_id uuid not null references public.clients(id) on delete cascade,
  absent_user_id uuid not null,
  substitute_user_id uuid not null,
  start_date date not null,
  end_date date not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint assignee_substitutions_dates check (end_date >= start_date),
  constraint assignee_substitutions_people check (absent_user_id <> substitute_user_id)
);

create index assignee_substitutions_lookup on public.assignee_substitutions (client_id, absent_user_id, start_date, end_date);

alter table public.assignee_substitutions enable row level security;

create policy assignee_substitutions_select on public.assignee_substitutions for select
  using ((select auth.uid()) is not null and agency_id = (select public.current_agency_id()));
create policy assignee_substitutions_admin_insert on public.assignee_substitutions for insert
  with check (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select public.current_agency_id()));
create policy assignee_substitutions_admin_update on public.assignee_substitutions for update
  using (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select public.current_agency_id()))
  with check (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select public.current_agency_id()));
create policy assignee_substitutions_admin_delete on public.assignee_substitutions for delete
  using (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select public.current_agency_id()));

-- Quem responde por p_user neste cliente no dia (a própria pessoa, se não houver substituição).
create or replace function public.substitute_for(p_client uuid, p_user uuid, p_day date default (now() at time zone 'America/Sao_Paulo')::date)
returns uuid
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(
    (select s.substitute_user_id
       from public.assignee_substitutions s
      where s.client_id = p_client
        and s.absent_user_id = p_user
        and p_day between s.start_date and s.end_date
      order by s.created_at desc
      limit 1),
    p_user)
$$;

create or replace function public.pm_tasks_apply_substitution()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
  v_new_work boolean;
begin
  if new.client_id is null or new.deleted_at is not null or new.status_global in ('concluido', 'cancelado') then
    return new;
  end if;

  -- só quando a tarefa chega a alguém: criada, trocou de pessoa, mudou de etapa ou foi reaberta
  v_new_work := tg_op = 'INSERT'
    or new.stage_current is distinct from old.stage_current
    or (old.status_global in ('concluido', 'cancelado'));

  if new.assignee_id is not null and (v_new_work or new.assignee_id is distinct from old.assignee_id) then
    new.assignee_id := public.substitute_for(new.client_id, new.assignee_id, v_day);
  end if;

  if new.watchers is not null and cardinality(new.watchers) > 0 and (v_new_work or new.watchers is distinct from old.watchers) then
    new.watchers := array(
      select distinct public.substitute_for(new.client_id, w, v_day)
        from unnest(new.watchers) as w
       where public.substitute_for(new.client_id, w, v_day) is distinct from new.assignee_id
    );
  end if;

  return new;
end;
$$;

-- roda antes de trg_pm_tasks_set_assigned_at (ordem alfabética), então avisos e "atribuída em" já saem para a substituta
create trigger pm_tasks_apply_substitution
  before insert or update of assignee_id, stage_current, status_global, watchers on public.pm_tasks
  for each row execute function public.pm_tasks_apply_substitution();

-- aviso de posts sem agendar: vai para quem está cobrindo o responsável pelo Agendamento
create or replace function public.unscheduled_post_recipients()
 returns table(user_id uuid, agency_id uuid, client_id uuid, client_name text, total integer, overdue integer, due_today integer, awaiting_approval integer, first_date date)
 language sql
 stable security definer
 set search_path to ''
as $function$
  with o as (
    select s.*,
      (select case jsonb_typeof(f.stage_assignees -> 'agendamento' -> (s.client_id::text))
                when 'array' then f.stage_assignees -> 'agendamento' -> (s.client_id::text) ->> 0
                when 'string' then f.stage_assignees -> 'agendamento' ->> (s.client_id::text)
              end
         from public.pm_stage_flows f
        where f.agency_id = s.agency_id and f.is_default
        limit 1) as owner_id
    from public.unscheduled_post_summary() s
  )
  select public.substitute_for(o.client_id, o.owner_id::uuid), o.agency_id, o.client_id, o.client_name, o.total, o.overdue, o.due_today, o.awaiting_approval, o.first_date
  from o
  where o.owner_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  union all
  select tm.user_id, o.agency_id, o.client_id, o.client_name, o.total, o.overdue, o.due_today, o.awaiting_approval, o.first_date
  from o
  join public.team_members tm on tm.agency_id = o.agency_id and tm.is_active
  join public.user_roles ur on ur.user_id = tm.user_id and ur.role = 'admin'
  where o.owner_id is null or o.owner_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
$function$;
