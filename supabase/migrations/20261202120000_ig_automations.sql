-- Automações de Instagram (estilo ManyChat): palavra-chave num comentário → resposta pública + DM com botão,
-- opcionalmente só entregando o link se a pessoa segue o perfil. Tabelas separadas do motor de WhatsApp (comercial_*).
-- Só administradores da agência leem/escrevem pelo app; o envio real (edge functions, chave de serviço) vem na etapa seguinte.

create table public.ig_automations (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  active boolean not null default false,
  -- gatilho: qual post (null = qualquer post) e quais palavras-chave
  media_id text,
  media_label text not null default '',
  keywords text[] not null default '{}',
  match_mode text not null default 'contains' check (match_mode in ('contains', 'exact')),
  -- respostas públicas no comentário (uma é sorteada); vazio = não responde em público
  public_replies text[] not null default '{}',
  -- DM de abertura (com botão que dispara a checagem)
  dm_text text not null default '',
  dm_button_label text not null default 'Quero o link',
  -- portão de seguidor
  require_follow boolean not null default true,
  not_following_text text not null default 'Parece que você ainda não me segue 🙈 Segue o perfil e toca no botão de novo que eu libero!',
  not_following_button_label text not null default 'Já te segui',
  -- mensagem final com o link
  final_text text not null default '',
  final_link text not null default '',
  final_link_label text not null default 'Acessar',
  runs int not null default 0,
  last_run_at timestamptz,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ig_automations_client on public.ig_automations (client_id);

-- Histórico de cada interação tratada (preenchido pelas edge functions na etapa de envio).
create table public.ig_message_log (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  automation_id uuid not null references public.ig_automations(id) on delete cascade,
  ig_user_id text not null,
  ig_username text,
  comment_id text,
  comment_text text,
  status text not null default 'comment_received' check (status in (
    'comment_received', 'dm_sent', 'button_clicked', 'not_following', 'link_sent', 'failed'
  )),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ig_message_log_automation on public.ig_message_log (automation_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['ig_automations', 'ig_message_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.has_role((select auth.uid()), ''admin''::public.app_role) and agency_id = (select public.current_agency_id())) with check (public.has_role((select auth.uid()), ''admin''::public.app_role) and agency_id = (select public.current_agency_id()))',
      t || '_admin_agency', t);
  end loop;
end $$;

create trigger trg_ig_automations_updated before update on public.ig_automations for each row execute function public.update_updated_at_column();
create trigger trg_ig_message_log_updated before update on public.ig_message_log for each row execute function public.update_updated_at_column();
