-- Pesquisa anônima de clima e satisfação da equipe.
--
-- Anonimato: nenhuma tabela liga código de acesso a resposta.
--  * survey_codes     só o hash (HMAC) do código e "usado". Sem data, sem id de resposta.
--  * survey_tickets   número aleatório de uso único. Não é gravado quando o código é usado, só quando a resposta é enviada.
--  * survey_responses id aleatório + só a DATA + respostas. Sem IP, user agent, horário, código ou ticket.
-- O código é validado em uma chamada (survey_claim_code) e a resposta enviada em OUTRA (survey_submit), com um ticket
-- assinado que não deriva do código. Assim os dois registros nunca nascem na mesma transação.
-- Tudo passa por funções; as tabelas ficam fechadas por RLS (sem policies) e sem grants.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.survey_secret (
  id boolean primary key default true check (id),
  key bytea not null default extensions.gen_random_bytes(32)
);
insert into public.survey_secret default values on conflict do nothing;

create table if not exists public.survey_codes (
  code_hash text primary key,
  used boolean not null default false
);

create table if not exists public.survey_tickets (
  nonce text primary key
);

create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  answered_on date not null,
  answers jsonb not null
);

create table if not exists public.survey_admin (
  id boolean primary key default true check (id),
  password_hash text
);
insert into public.survey_admin (id) values (true) on conflict do nothing;

-- Trava global contra tentativa em massa de código ou senha (não identifica ninguém).
create table if not exists public.survey_guard (
  kind text primary key,
  fails int not null default 0,
  locked_until timestamptz
);
insert into public.survey_guard (kind) values ('code'), ('password') on conflict do nothing;

alter table public.survey_secret enable row level security;
alter table public.survey_codes enable row level security;
alter table public.survey_tickets enable row level security;
alter table public.survey_responses enable row level security;
alter table public.survey_admin enable row level security;
alter table public.survey_guard enable row level security;
revoke all on public.survey_secret, public.survey_codes, public.survey_tickets,
  public.survey_responses, public.survey_admin, public.survey_guard from public, anon, authenticated;

-- ---------- helpers internos ----------

create or replace function public.survey__norm(p text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create or replace function public.survey__code_hash(p text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select encode(hmac(convert_to(public.survey__norm(p), 'UTF8'), (select key from public.survey_secret), 'sha256'), 'hex')
$$;

-- true quando o tipo de tentativa está bloqueado
create or replace function public.survey__locked(p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select locked_until > now() from public.survey_guard where kind = p_kind), false)
$$;

create or replace function public.survey__fail(p_kind text, p_max int) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.survey_guard
     set fails = case when fails + 1 >= p_max then 0 else fails + 1 end,
         locked_until = case when fails + 1 >= p_max then now() + interval '15 minutes' else locked_until end
   where kind = p_kind;
end $$;

create or replace function public.survey__ok(p_kind text) returns void
language sql security definer set search_path = public as $$
  update public.survey_guard set fails = 0 where kind = p_kind
$$;

-- confere a senha do painel: 'ok' | 'senha' | 'bloqueado' | 'sem_senha'
create or replace function public.survey__auth(p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_hash text;
begin
  if public.survey__locked('password') then return 'bloqueado'; end if;
  select password_hash into v_hash from public.survey_admin where id;
  if v_hash is null then return 'sem_senha'; end if;
  if p_password is not null and crypt(p_password, v_hash) = v_hash then
    perform public.survey__ok('password');
    return 'ok';
  end if;
  perform public.survey__fail('password', 8);
  return 'senha';
end $$;

-- ---------- API pública (anon) ----------

-- 1) valida o código, marca como usado e devolve um ticket assinado (não guarda nada que ligue ao código)
create or replace function public.survey_claim_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_hash text;
  v_found int;
  v_nonce text;
  v_exp bigint;
  v_sig text;
begin
  if public.survey__locked('code') then return jsonb_build_object('ok', false, 'error', 'bloqueado'); end if;
  v_hash := public.survey__code_hash(p_code);
  update public.survey_codes set used = true where code_hash = v_hash and not used;
  get diagnostics v_found = row_count;
  if v_found = 0 then
    perform public.survey__fail('code', 15);
    return jsonb_build_object('ok', false, 'error', 'codigo');
  end if;
  perform public.survey__ok('code');
  v_nonce := encode(gen_random_bytes(16), 'hex');
  v_exp := extract(epoch from now() + interval '3 hours')::bigint;
  v_sig := encode(hmac(convert_to(v_nonce || '.' || v_exp::text, 'UTF8'), (select key from public.survey_secret), 'sha256'), 'hex');
  return jsonb_build_object('ok', true, 'ticket', v_nonce || '.' || v_exp::text || '.' || v_sig);
end $$;

-- 2) grava a resposta (só ticket válido e ainda não usado)
create or replace function public.survey_submit(p_ticket text, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_nonce text := split_part(coalesce(p_ticket, ''), '.', 1);
  v_exp text := split_part(coalesce(p_ticket, ''), '.', 2);
  v_sig text := split_part(coalesce(p_ticket, ''), '.', 3);
  v_ok boolean;
  v_ins int;
  k text;
  v jsonb;
  v_out jsonb := '{}'::jsonb;
  v_num numeric;
  v_txt text;
  v_req text[] := array['q1','q2','q3','q4','q5','q6','q7','q8','q9','q10','q11','q12','q13','q14','q15','q16','q17','q18','q19',
    'q20_fale_na_lata','q20_postura_de_dono','q20_lei_da_acao','q20_vista_a_camisa','q20_resultado_faz_barulho','q20_tempo_e_contrato','q20_uau_ou_nada'];
begin
  if jsonb_typeof(p_answers) is distinct from 'object' then return jsonb_build_object('ok', false, 'error', 'formato'); end if;
  if v_nonce = '' or v_exp !~ '^[0-9]+$' or v_sig = '' then return jsonb_build_object('ok', false, 'error', 'ticket'); end if;
  v_ok := encode(hmac(convert_to(v_nonce || '.' || v_exp, 'UTF8'), (select key from public.survey_secret), 'sha256'), 'hex') = v_sig;
  if not v_ok or v_exp::bigint < extract(epoch from now())::bigint then
    return jsonb_build_object('ok', false, 'error', 'ticket');
  end if;

  for k, v in select * from jsonb_each(p_answers) loop
    if k = any (v_req) then
      if jsonb_typeof(v) <> 'number' then continue; end if;
      v_num := (v #>> '{}')::numeric;
      if v_num <> trunc(v_num) then continue; end if;
      if k in ('q1', 'q2') then
        if v_num between 0 and 10 then v_out := v_out || jsonb_build_object(k, v_num); end if;
      elsif v_num between 1 and 5 then
        v_out := v_out || jsonb_build_object(k, v_num);
      end if;
    elsif k ~ '^q([1-9]|1[0-9]|20)_c$' or k in ('q21', 'q22', 'q23', 'q24', 'q25') then
      if jsonb_typeof(v) <> 'string' then continue; end if;
      v_txt := left(btrim(v #>> '{}'), 2000);
      if length(v_txt) > 0 then v_out := v_out || jsonb_build_object(k, v_txt); end if;
    end if;
  end loop;

  foreach k in array v_req loop
    if not (v_out ? k) then return jsonb_build_object('ok', false, 'error', 'incompleto'); end if;
  end loop;

  insert into public.survey_tickets (nonce) values (v_nonce) on conflict do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then return jsonb_build_object('ok', false, 'error', 'ticket_usado'); end if;

  insert into public.survey_responses (answered_on, answers)
  values ((now() at time zone 'America/Sao_Paulo')::date, v_out);
  return jsonb_build_object('ok', true);
end $$;

-- 3) painel dos sócios: só devolve dados com 3 respostas ou mais, comentários em ordem aleatória
create or replace function public.survey_results(p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_auth text := public.survey__auth(p_password);
  v_n int;
  v_scores jsonb;
  v_comments jsonb;
  v_enps jsonb;
begin
  if v_auth <> 'ok' then return jsonb_build_object('ok', false, 'error', v_auth); end if;
  select count(*) into v_n from public.survey_responses;
  if v_n < 3 then return jsonb_build_object('ok', true, 'count', v_n, 'enough', false); end if;

  select coalesce(jsonb_object_agg(k, jsonb_build_object('avg', round(a, 2), 'n', c)), '{}'::jsonb) into v_scores
  from (
    select key as k, avg((value)::numeric) as a, count(*) as c
    from public.survey_responses, jsonb_each_text(answers)
    where key ~ '^q([1-9]|1[0-9])$' or (key like 'q20\_%' escape '\' and key not like '%\_c' escape '\')
    group by key
  ) s;

  select jsonb_build_object(
    'promoters', count(*) filter (where (answers->>'q2')::numeric >= 9),
    'passives',  count(*) filter (where (answers->>'q2')::numeric between 7 and 8),
    'detractors', count(*) filter (where (answers->>'q2')::numeric <= 6)
  ) into v_enps from public.survey_responses;

  select coalesce(jsonb_object_agg(k, arr), '{}'::jsonb) into v_comments
  from (
    select key as k, jsonb_agg(value order by random()) as arr
    from public.survey_responses, jsonb_each_text(answers)
    where (key like '%\_c' escape '\' or key in ('q21', 'q22', 'q23', 'q24', 'q25')) and length(btrim(value)) > 0
    group by key
  ) c;

  return jsonb_build_object('ok', true, 'count', v_n, 'enough', true, 'scores', v_scores, 'enps', v_enps, 'comments', v_comments);
end $$;

-- 4) exportação em CSV (o navegador monta o arquivo): sem id e sem data, linhas embaralhadas
create or replace function public.survey_export(p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_auth text := public.survey__auth(p_password);
  v_n int;
begin
  if v_auth <> 'ok' then return jsonb_build_object('ok', false, 'error', v_auth); end if;
  select count(*) into v_n from public.survey_responses;
  if v_n < 3 then return jsonb_build_object('ok', true, 'enough', false, 'count', v_n); end if;
  return jsonb_build_object('ok', true, 'enough', true,
    'rows', (select jsonb_agg(answers order by random()) from public.survey_responses));
end $$;

grant execute on function public.survey_claim_code(text), public.survey_submit(text, jsonb),
  public.survey_results(text), public.survey_export(text) to anon, authenticated;
revoke execute on function public.survey__norm(text), public.survey__code_hash(text), public.survey__locked(text),
  public.survey__fail(text, int), public.survey__ok(text), public.survey__auth(text) from public, anon, authenticated;

-- ---------- administração (só dono do projeto / service role) ----------

-- gera n códigos (devolvidos uma única vez; no banco fica só o hash)
create or replace function public.survey_generate_codes(p_n int default 10) returns setof text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_bytes bytea;
  i int;
  j int;
begin
  for i in 1..p_n loop
    v_bytes := gen_random_bytes(8);
    v_code := '';
    for j in 0..7 loop
      v_code := v_code || substr(v_alpha, (get_byte(v_bytes, j) % 32) + 1, 1);
    end loop;
    insert into public.survey_codes (code_hash) values (public.survey__code_hash(v_code)) on conflict do nothing;
    return next substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4);
  end loop;
end $$;

create or replace function public.survey_set_password(p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_password is null or length(p_password) < 8 then raise exception 'use ao menos 8 caracteres'; end if;
  update public.survey_admin set password_hash = crypt(p_password, gen_salt('bf', 10)) where id;
  update public.survey_guard set fails = 0, locked_until = null;
end $$;

-- encerra a pesquisa: apaga códigos e tickets e regrava as respostas em ordem aleatória (sem rastro de ordem de envio)
create or replace function public.survey_close() returns void
language plpgsql security definer set search_path = public as $$
begin
  create temp table _survey_r on commit drop as select id, answered_on, answers from public.survey_responses order by random();
  truncate public.survey_responses;
  insert into public.survey_responses select * from _survey_r order by random();
  truncate public.survey_codes;
  truncate public.survey_tickets;
end $$;

revoke execute on function public.survey_generate_codes(int), public.survey_set_password(text), public.survey_close()
  from public, anon, authenticated;
