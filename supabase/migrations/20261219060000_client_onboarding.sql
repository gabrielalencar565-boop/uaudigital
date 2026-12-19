-- Onboarding de cliente novo: existe antes do cliente estar no Fluxo (client_id fica vazio até o cadastro).

-- etapas que a agência usa nos próximos onboardings
create table public.onboarding_templates (
  agency_id uuid primary key default public.current_agency_id() references public.agencies(id) on delete cascade,
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),
  updated_at timestamptz not null default now()
);

create table public.onboardings (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 120),
  started_on date not null,
  client_id uuid references public.clients(id) on delete set null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index onboardings_agency_idx on public.onboardings (agency_id);
create index onboardings_client_idx on public.onboardings (client_id);

-- cópia das etapas no momento em que o onboarding começa: mudar o modelo não mexe nos que já andam
create table public.onboarding_steps (
  id uuid primary key default gen_random_uuid(),
  onboarding_id uuid not null references public.onboardings(id) on delete cascade,
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  position int not null,
  title text not null check (length(btrim(title)) > 0),
  who text not null default '',
  due_on date not null,
  action text check (action in ('cadastrar', 'contrato', 'briefing', 'acessos', 'planejamento', 'cronograma')),
  done_at timestamptz,
  done_by uuid references auth.users(id) on delete set null
);
create index onboarding_steps_onboarding_idx on public.onboarding_steps (onboarding_id);
create index onboarding_steps_agency_idx on public.onboarding_steps (agency_id);

alter table public.onboarding_templates enable row level security;
alter table public.onboardings enable row level security;
alter table public.onboarding_steps enable row level security;
revoke all on public.onboarding_templates, public.onboardings, public.onboarding_steps from anon;

create policy onboarding_templates_select on public.onboarding_templates for select to authenticated
  using (agency_id = (select current_agency_id()));
create policy onboarding_templates_insert on public.onboarding_templates for insert to authenticated
  with check (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select current_agency_id()));
create policy onboarding_templates_update on public.onboarding_templates for update to authenticated
  using (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select current_agency_id()))
  with check (agency_id = (select current_agency_id()));

create policy onboardings_select on public.onboardings for select to authenticated
  using (agency_id = (select current_agency_id()));
create policy onboardings_insert on public.onboardings for insert to authenticated
  with check (agency_id = (select current_agency_id()) and client_id is null);
create policy onboardings_update on public.onboardings for update to authenticated
  using (agency_id = (select current_agency_id()))
  with check (
    agency_id = (select current_agency_id())
    and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.agency_id = (select current_agency_id())))
  );
create policy onboardings_delete_admin on public.onboardings for delete to authenticated
  using (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select current_agency_id()));

create policy onboarding_steps_select on public.onboarding_steps for select to authenticated
  using (agency_id = (select current_agency_id()));
create policy onboarding_steps_insert on public.onboarding_steps for insert to authenticated
  with check (
    agency_id = (select current_agency_id())
    and exists (select 1 from public.onboardings o where o.id = onboarding_id and o.agency_id = (select current_agency_id()))
  );
create policy onboarding_steps_update on public.onboarding_steps for update to authenticated
  using (agency_id = (select current_agency_id()))
  with check (
    agency_id = (select current_agency_id())
    and exists (select 1 from public.onboardings o where o.id = onboarding_id and o.agency_id = (select current_agency_id()))
  );

create function public.onboarding_steps_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done_at is null then
    new.done_by := null;
  elsif tg_op = 'INSERT' or old.done_at is null then
    new.done_by := auth.uid();
  else
    new.done_by := old.done_by;
  end if;
  return new;
end;
$$;

create trigger onboarding_steps_stamp
  before insert or update on public.onboarding_steps
  for each row execute function public.onboarding_steps_stamp();

-- onboarding e etapas entram juntos (ou nenhum); roda com as permissões de quem chama
create function public.start_onboarding(p_name text, p_started_on date, p_steps jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.onboardings (name, started_on) values (btrim(p_name), p_started_on) returning id into v_id;
  insert into public.onboarding_steps (onboarding_id, position, title, who, due_on, action)
  select v_id, s.n, s.step ->> 'title', coalesce(s.step ->> 'who', ''),
         p_started_on + coalesce((s.step ->> 'days')::int, 0), s.step ->> 'action'
  from jsonb_array_elements(p_steps) with ordinality as s(step, n);
  return v_id;
end;
$$;
revoke all on function public.start_onboarding(text, date, jsonb) from public, anon;
grant execute on function public.start_onboarding(text, date, jsonb) to authenticated;
