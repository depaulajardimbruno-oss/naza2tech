-- =====================================================================
-- JORNADAS DE ESCALA (desenho apresentado às lideranças em dez/2026)
--
--  1. SECRETARIA (profiles.role_global = 'secretaria'): cria eventos da igreja
--     e pede apoio aos ministérios (quantas pessoas de cada função).
--  2. PEDIDO DE APOIO (support_requests + support_request_roles): o líder do
--     ministério aprova, recusa ou pede ajuste (RPC respond_support_request).
--  3. AGENDA DO MÊS (agenda_windows): o líder abre o mês para a equipe marcar
--     disponibilidade até um prazo.
--  4. DISPONIBILIDADE POR MINISTÉRIO (availability_responses): "Posso / Não posso"
--     por evento, separado por ministério. A escala sugerida usa só quem marcou Posso.
--
-- Quais eventos um ministério serve (ministry_serves_event):
--   - evento do próprio ministério; ou
--   - pedido de apoio APROVADO para o ministério; ou
--   - evento geral (sem ministério) que ainda não tem NENHUM pedido de apoio
--     (cultos fixos de sempre continuam como hoje até a Secretaria pedir apoio).
-- =====================================================================

-- ---------- 1) SECRETARIA ----------
create or replace function public.is_secretaria() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.id = auth.uid() and p.role_global = 'secretaria' and p.active);
$$;
revoke execute on function public.is_secretaria() from public, anon;
grant execute on function public.is_secretaria() to authenticated;

-- ADM ou Secretaria: donos da agenda da igreja.
create or replace function public.manages_calendar() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or public.is_secretaria();
$$;
revoke execute on function public.manages_calendar() from public, anon;
grant execute on function public.manages_calendar() to authenticated;

drop policy events_write on public.events;
create policy events_write on public.events for all to authenticated
  using (public.manages_calendar() or (ministry_id is not null and public.is_leader_of(ministry_id)))
  with check (public.manages_calendar() or (ministry_id is not null and public.is_leader_of(ministry_id)));

-- A Secretaria precisa ver líderes, equipes e funções para montar os pedidos.
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_admin() or public.is_secretaria()
  or public.is_any_leader() or public.shares_ministry_with(id)
);

drop policy members_select on public.ministry_members;
create policy members_select on public.ministry_members for select to authenticated using (
  public.is_admin() or public.is_secretaria() or public.is_member_of(ministry_id)
);

drop policy mroles_select on public.ministry_roles;
create policy mroles_select on public.ministry_roles for select to authenticated using (
  public.is_admin() or public.is_secretaria() or public.is_member_of(ministry_id)
);

-- ---------- 2) PEDIDOS DE APOIO ----------
create type public.support_status as enum ('pendente', 'aprovado', 'recusado', 'ajuste');

create table public.support_requests (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  ministry_id   uuid not null references public.ministries(id) on delete cascade,
  status        public.support_status not null default 'pendente',
  note          text check (note is null or char_length(note) <= 500),           -- recado da Secretaria
  response_note text check (response_note is null or char_length(response_note) <= 500), -- motivo do líder
  respond_by    date,                                                             -- prazo para o líder
  requested_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  responded_by  uuid references public.profiles(id) on delete set null,
  responded_at  timestamptz,
  dismissed_at  timestamptz,   -- Secretaria seguiu sem esse apoio (recusa já tratada)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (event_id, ministry_id),
  constraint support_response_needs_note check (
    status not in ('recusado', 'ajuste') or length(btrim(coalesce(response_note, ''))) > 0)
);
create index on public.support_requests (ministry_id, status);
create index on public.support_requests (event_id);
create trigger support_requests_touch before update on public.support_requests
  for each row execute function public.touch_updated_at();

-- Quantas pessoas de cada função. `offered` = o que o líder consegue mandar (ajuste).
create table public.support_request_roles (
  request_id       uuid not null references public.support_requests(id) on delete cascade,
  ministry_role_id uuid not null references public.ministry_roles(id) on delete cascade,
  quantity         int  not null check (quantity between 1 and 50),
  offered          int  check (offered is null or offered between 0 and 50),
  primary key (request_id, ministry_role_id)
);

alter table public.support_requests      enable row level security;
alter table public.support_request_roles enable row level security;

create policy support_select on public.support_requests for select to authenticated
  using (public.manages_calendar() or public.is_leader_of(ministry_id));
-- Secretaria/ADM criam, editam e apagam. O líder responde pela RPC abaixo.
create policy support_write on public.support_requests for all to authenticated
  using (public.manages_calendar()) with check (public.manages_calendar());

create policy support_roles_select on public.support_request_roles for select to authenticated
  using (exists (select 1 from public.support_requests r where r.id = request_id
                 and (public.manages_calendar() or public.is_leader_of(r.ministry_id))));
create policy support_roles_write on public.support_request_roles for all to authenticated
  using (public.manages_calendar()) with check (public.manages_calendar());

-- Resposta do líder/vice (ou ADM).
--   aprovado -> como pedido
--   ajuste   -> com motivo e, por função, quantas pessoas consegue (p_offers: [{"role_id": "...", "offered": 2}])
--   recusado -> com motivo
create or replace function public.respond_support_request(
  p_request_id uuid,
  p_status     public.support_status,
  p_note       text default null,
  p_offers     jsonb default '[]'::jsonb
) returns public.support_requests
language plpgsql security definer set search_path = '' as $$
declare r public.support_requests; o jsonb;
begin
  select * into r from public.support_requests where id = p_request_id for update;
  if not found then raise exception 'Pedido não encontrado'; end if;
  if not (public.is_admin() or public.is_leader_of(r.ministry_id)) then
    raise exception 'Só o líder do ministério responde a este pedido';
  end if;
  if p_status not in ('aprovado', 'recusado', 'ajuste') then raise exception 'Resposta inválida'; end if;
  if r.status <> 'pendente' then raise exception 'Este pedido já foi respondido'; end if;
  if p_status <> 'aprovado' and length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'Explique o motivo para a Secretaria';
  end if;

  if p_status = 'ajuste' then
    for o in select * from jsonb_array_elements(coalesce(p_offers, '[]'::jsonb)) loop
      update public.support_request_roles
         set offered = greatest(0, least(50, (o ->> 'offered')::int))
       where request_id = r.id and ministry_role_id = (o ->> 'role_id')::uuid;
    end loop;
  end if;

  update public.support_requests
     set status = p_status,
         response_note = case when p_status = 'aprovado' then nullif(btrim(coalesce(p_note, '')), '') else btrim(p_note) end,
         responded_by = auth.uid(),
         responded_at = now()
   where id = r.id
  returning * into r;
  return r;
end $$;
revoke execute on function public.respond_support_request(uuid, public.support_status, text, jsonb) from public, anon;
grant execute on function public.respond_support_request(uuid, public.support_status, text, jsonb) to authenticated;

-- O ministério serve este evento? (regra no cabeçalho)
create or replace function public.ministry_serves_event(p_ministry uuid, p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
     where e.id = p_event
       and (e.ministry_id = p_ministry
            or (e.ministry_id is null
                and not exists (select 1 from public.support_requests r where r.event_id = e.id))
            or exists (select 1 from public.support_requests r
                        where r.event_id = e.id and r.ministry_id = p_ministry and r.status = 'aprovado'))
  );
$$;
revoke execute on function public.ministry_serves_event(uuid, uuid) from public, anon;
grant execute on function public.ministry_serves_event(uuid, uuid) to authenticated;

-- Eventos que o ministério serve num intervalo (para quem é da equipe, líder, Secretaria ou ADM).
create or replace function public.ministry_events(p_ministry uuid, p_from date, p_to date)
returns setof public.events
language sql stable security definer set search_path = '' as $$
  select e.* from public.events e
   where e.event_date between p_from and p_to
     and (public.manages_calendar() or public.is_member_of(p_ministry))
     and public.ministry_serves_event(p_ministry, e.id)
   order by e.event_date, e.start_time;
$$;
revoke execute on function public.ministry_events(uuid, date, date) from public, anon;
grant execute on function public.ministry_events(uuid, date, date) to authenticated;

-- ---------- 3) AGENDA DO MÊS ----------
create table public.agenda_windows (
  id          uuid primary key default gen_random_uuid(),
  ministry_id uuid not null references public.ministries(id) on delete cascade,
  month       date not null check (extract(day from month) = 1),   -- 1º dia do mês
  deadline    date not null,                                         -- até quando a equipe responde
  opened_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  opened_at   timestamptz not null default now(),
  closed_at   timestamptz,                                           -- fechada à mão pelo líder
  unique (ministry_id, month)
);
alter table public.agenda_windows enable row level security;

create policy agenda_select on public.agenda_windows for select to authenticated
  using (public.manages_calendar() or public.is_member_of(ministry_id));
create policy agenda_write on public.agenda_windows for all to authenticated
  using (public.is_admin() or public.is_leader_of(ministry_id))
  with check (public.is_admin() or public.is_leader_of(ministry_id));

-- ---------- 4) DISPONIBILIDADE POR MINISTÉRIO ----------
-- PK própria (e não a trinca): com profile/ministry/event na PK, o PostgREST trataria a
-- tabela como "ponte" e o embed events -> ministries ficaria ambíguo em todo o app.
create table public.availability_responses (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  ministry_id uuid not null references public.ministries(id) on delete cascade,
  event_id    uuid not null references public.events(id) on delete cascade,
  available   boolean not null,
  updated_at  timestamptz not null default now(),
  unique (profile_id, ministry_id, event_id)
);
create index on public.availability_responses (ministry_id, event_id);
create trigger availability_responses_touch before update on public.availability_responses
  for each row execute function public.touch_updated_at();
alter table public.availability_responses enable row level security;

-- Membro DIRETO do ministério (sem a "visão geral" de is_member_of).
create or replace function public.serves_in(p_ministry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_user() and exists (
    select 1 from public.ministry_members m where m.profile_id = auth.uid() and m.ministry_id = p_ministry);
$$;
revoke execute on function public.serves_in(uuid) from public, anon;
grant execute on function public.serves_in(uuid) to authenticated;

create policy availability_select on public.availability_responses for select to authenticated
  using (profile_id = auth.uid() or public.is_admin() or public.is_leader_of(ministry_id));
create policy availability_write on public.availability_responses for all to authenticated
  using (profile_id = auth.uid() and public.serves_in(ministry_id))
  with check (profile_id = auth.uid() and public.serves_in(ministry_id));

-- Quem já está ocupado (escalado e não recusou) em horário que cruza o evento,
-- em QUALQUER ministério. Para a escala sugerida (o líder não enxerga as escalas
-- dos outros ministérios pelo RLS). Só líder/vice/ADM.
create or replace function public.busy_profiles(p_event_id uuid)
returns table (profile_id uuid, ministry_name text)
language sql stable security definer set search_path = '' as $$
  with t as (
    select (e.event_date + coalesce(e.arrival_time, e.start_time)) as t_start,
           case when e.end_time is not null then e.event_date + e.end_time
                else (e.event_date + e.start_time) + interval '3 hours' end as t_end
      from public.events e
     where e.id = p_event_id and (public.is_admin() or public.is_any_leader())
  )
  select distinct mm.profile_id, mi.name
    from t
    join public.events e2            on true
    join public.schedules s          on s.event_id = e2.id and s.status <> 'recusado'
    join public.ministry_members mm  on mm.id = s.ministry_member_id
    join public.ministries mi        on mi.id = s.ministry_id
   where (e2.event_date + coalesce(e2.arrival_time, e2.start_time)) < t.t_end
     and t.t_start < case when e2.end_time is not null then e2.event_date + e2.end_time
                          else (e2.event_date + e2.start_time) + interval '3 hours' end;
$$;
revoke execute on function public.busy_profiles(uuid) from public, anon;
grant execute on function public.busy_profiles(uuid) to authenticated;

-- ---------- 5) LEMBRETE DE AGENDA (Edge Function send-reminders) ----------
-- Quem ainda não marcou nada numa agenda aberta cujo prazo vence em até 2 dias.
create table public.agenda_reminder_log (
  window_id  uuid not null references public.agenda_windows(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  ok         boolean not null default true,
  error      text,
  created_at timestamptz not null default now(),
  primary key (window_id, profile_id)
);
alter table public.agenda_reminder_log enable row level security;  -- sem policies = só service_role

create or replace function public.agenda_reminders_due(p_today date default (now() at time zone 'America/Sao_Paulo')::date)
returns table (window_id uuid, ministry_name text, month date, deadline date,
               profile_id uuid, full_name text, phone text)
language sql stable security definer set search_path = '' as $$
  select w.id, mi.name, w.month, w.deadline, p.id, p.full_name, p.phone
    from public.agenda_windows w
    join public.ministries mi       on mi.id = w.ministry_id and mi.is_active
    join public.ministry_members mm on mm.ministry_id = w.ministry_id
    join public.profiles p          on p.id = mm.profile_id and p.active and p.phone is not null
   where w.closed_at is null
     and w.deadline between p_today and p_today + 2
     and not exists (select 1 from public.availability_responses a
                      where a.profile_id = p.id and a.ministry_id = w.ministry_id
                        and exists (select 1 from public.events e where e.id = a.event_id
                                     and e.event_date >= w.month and e.event_date < (w.month + interval '1 month')))
     and not exists (select 1 from public.agenda_reminder_log l where l.window_id = w.id and l.profile_id = p.id);
$$;
revoke all on function public.agenda_reminders_due(date) from public, anon, authenticated;
grant execute on function public.agenda_reminders_due(date) to service_role;

-- A função pedida tem que ser do ministério do pedido.
create or replace function public.guard_support_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.support_requests s
                   join public.ministry_roles r on r.ministry_id = s.ministry_id
                  where s.id = new.request_id and r.id = new.ministry_role_id) then
    raise exception 'Função não pertence ao ministério do pedido';
  end if;
  return new;
end $$;
create trigger support_roles_guard before insert or update on public.support_request_roles
  for each row execute function public.guard_support_role();
