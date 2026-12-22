-- Permissão "Ver contratos": o arquivo, os dados do contrato e a assinatura ficam só com admin
-- e os cargos liberados em Admin → Cargos. O resto da equipe segue vendo etapas e prazos.

insert into public.feature_permissions (key, label, area, allowed_roles, allowed_cargos, agency_id)
select 'action_view_contracts', 'Ver e gerenciar contratos de clientes', 'Ações', '{admin}', '{}', agency_id
from public.feature_permissions where key = 'tab_financeiro'
on conflict (key) do nothing;

create or replace function public.can_view_contracts()
returns boolean language sql stable security definer set search_path to '' as $$
  select public.has_role(auth.uid(), 'admin'::public.app_role)
    or (public.has_feature_permission(auth.uid(), 'action_view_contracts')
        -- a permissão vale só na agência em que foi configurada
        and exists (select 1 from public.feature_permissions f
                    where f.key = 'action_view_contracts' and f.agency_id = public.current_agency_id()));
$$;

create or replace function public.is_contract_file(p_name text)
returns boolean language sql stable security definer set search_path to '' as $$
  select split_part(p_name, '/', 2) = 'onboarding'
    or exists (select 1 from public.client_documents d where d.storage_path = p_name and d.kind = 'contrato');
$$;

revoke execute on function public.can_view_contracts(), public.is_contract_file(text) from public, anon;
grant execute on function public.can_view_contracts(), public.is_contract_file(text) to authenticated;

alter policy client_documents_agency_all on public.client_documents
  using (agency_id = (select public.current_agency_id()) and (kind <> 'contrato' or (select public.can_view_contracts())))
  with check (agency_id = (select public.current_agency_id()) and (kind <> 'contrato' or (select public.can_view_contracts())));

alter policy client_documents_storage_all on storage.objects
  using (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select public.current_agency_id())::text
    and ((select public.can_view_contracts()) or not public.is_contract_file(name)))
  with check (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select public.current_agency_id())::text
    and ((select public.can_view_contracts()) or not public.is_contract_file(name)));

alter policy onboarding_contracts_admin on public.onboarding_contracts
  using ((select public.can_view_contracts()) and agency_id = (select public.current_agency_id()))
  with check ((select public.can_view_contracts()) and agency_id = (select public.current_agency_id())
    and exists (select 1 from public.onboardings o
                where o.id = onboarding_contracts.onboarding_id and o.agency_id = (select public.current_agency_id())));

-- o modelo e os dados da agência: quem vê contratos lê, só admin altera
create policy agency_contract_settings_viewers on public.agency_contract_settings
  for select to authenticated
  using ((select public.can_view_contracts()) and agency_id = (select public.current_agency_id()));

-- marcar ou desfazer a assinatura; prazo e responsável continuam livres
create or replace function public.guard_contract_step()
returns trigger language plpgsql set search_path to '' as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.action is distinct from 'contrato' or new.done_at is null then
      return new;
    end if;
  elsif (old.action is distinct from 'contrato' and new.action is distinct from 'contrato')
    or (new.done_at is not distinct from old.done_at and new.action is not distinct from old.action) then
    return new;
  end if;
  if not public.can_view_contracts() then
    raise exception 'Só quem pode ver contratos marca a assinatura' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger onboarding_steps_guard_contract
  before insert or update on public.onboarding_steps
  for each row execute function public.guard_contract_step();
