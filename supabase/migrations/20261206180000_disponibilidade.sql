-- =====================================================================
-- DISPONIBILIDADE do voluntário.
--
-- Padrão = disponível. A pessoa marca só quando NÃO pode servir, de 3 jeitos:
--   evento     -> um evento específico (event_id)
--   periodo    -> de/até (férias, viagem): todo evento no intervalo
--   recorrente -> um culto fixo (event_templates): toda ocorrência dele
-- Vale para a PESSOA (não para um ministério): todos os líderes dela enxergam.
-- O líder é AVISADO ao escalar alguém indisponível; nada é bloqueado.
--
-- Ocorrência de culto fixo: events não guarda o template, então casamos por
-- (título, dia da semana, horário de início) — a mesma chave única do template.
-- =====================================================================

create type public.unavailability_kind as enum ('evento', 'periodo', 'recorrente');

create table public.unavailability (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind        public.unavailability_kind not null,
  event_id    uuid references public.events(id) on delete cascade,
  starts_on   date,
  ends_on     date,
  template_id uuid references public.event_templates(id) on delete cascade,
  reason      text check (reason is null or char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  constraint unavailability_shape check (
    (kind = 'evento'     and event_id is not null and starts_on is null and ends_on is null and template_id is null)
 or (kind = 'periodo'    and starts_on is not null and ends_on is not null and ends_on >= starts_on
                         and event_id is null and template_id is null)
 or (kind = 'recorrente' and template_id is not null and event_id is null and starts_on is null and ends_on is null)
  )
);

create index on public.unavailability (profile_id);
create unique index unavailability_event_uniq    on public.unavailability (profile_id, event_id)    where kind = 'evento';
create unique index unavailability_template_uniq on public.unavailability (profile_id, template_id) where kind = 'recorrente';

-- Líder/vice de algum ministério em que a pessoa está.
create function public.leads_person(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1
                   from public.ministry_members them
                   join public.ministry_members me on me.ministry_id = them.ministry_id
                  where them.profile_id = p_profile
                    and me.profile_id = auth.uid()
                    and (me.is_leader or me.is_vice_leader));
$$;
revoke execute on function public.leads_person(uuid) from public, anon;
grant execute on function public.leads_person(uuid) to authenticated;

alter table public.unavailability enable row level security;

-- Ler: a própria pessoa, seus líderes/vices e o ADM.
create policy unavailability_select on public.unavailability for select to authenticated
  using (profile_id = auth.uid() or public.is_admin() or public.leads_person(profile_id));

-- Escrever: só a própria pessoa (ou o ADM).
create policy unavailability_write on public.unavailability for all to authenticated
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

-- Quem está indisponível em cada evento (respeita o RLS de quem chama: INVOKER).
create function public.event_unavailability(p_event_ids uuid[])
returns table (
  event_id       uuid,
  profile_id     uuid,
  kind           public.unavailability_kind,
  reason         text,
  starts_on      date,
  ends_on        date,
  template_title text
)
language sql stable security invoker set search_path = '' as $$
  select e.id, u.profile_id, u.kind, u.reason, u.starts_on, u.ends_on, t.title
    from public.events e
    join public.unavailability u on
         (u.kind = 'evento'  and u.event_id = e.id)
      or (u.kind = 'periodo' and e.event_date between u.starts_on and u.ends_on)
      or (u.kind = 'recorrente' and exists (
            select 1 from public.event_templates tt
             where tt.id = u.template_id
               and tt.title = e.title
               and tt.weekday = extract(dow from e.event_date)::int
               and tt.start_time = e.start_time))
    left join public.event_templates t on t.id = u.template_id
   where e.id = any (p_event_ids);
$$;
revoke execute on function public.event_unavailability(uuid[]) from public, anon;
grant execute on function public.event_unavailability(uuid[]) to authenticated;
