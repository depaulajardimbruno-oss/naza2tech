-- =====================================================================
-- AJUSTES DA REVISÃO (PR #1, comentário do Bruno em 16/12/2026)
--
--  1. Culto geral (evento sem ministério) volta a valer para TODOS os ministérios,
--     mesmo depois que a Secretaria pede apoio. O pedido só define quantas pessoas
--     o ministério pedido manda; não tira o culto de ninguém.
--  2. Secretaria vê o perfil só de líderes e vices (precisa saber quem responde
--     os pedidos), e não mais o de todo mundo.
--  3. Secretaria cria, edita e apaga só eventos gerais da igreja. Eventos
--     internos de um ministério continuam com o líder dele (e o ADM).
--  4. busy_profiles responde só sobre a equipe de quem pergunta: o líder passa o
--     ministério dele e recebe quais membros DELE já estão ocupados no horário,
--     sem nome de ministério nem gente de fora.
-- =====================================================================

-- ---------- 1) Culto geral para todos ----------
create or replace function public.ministry_serves_event(p_ministry uuid, p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
     where e.id = p_event
       and (e.ministry_id is null
            or e.ministry_id = p_ministry
            or exists (select 1 from public.support_requests r
                        where r.event_id = e.id and r.ministry_id = p_ministry and r.status = 'aprovado'))
  );
$$;

-- ---------- 2) Perfis que a Secretaria vê ----------
-- Pessoa é líder ou vice de algum ministério?
create or replace function public.is_some_leader(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ministry_members m
                  where m.profile_id = p_profile and (m.is_leader or m.is_vice_leader));
$$;
revoke execute on function public.is_some_leader(uuid) from public, anon;
grant execute on function public.is_some_leader(uuid) to authenticated;

drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_admin()
  or public.is_any_leader() or public.shares_ministry_with(id)
  or (public.is_secretaria() and public.is_some_leader(id))
);

-- ---------- 3) Eventos que a Secretaria mexe ----------
drop policy events_write on public.events;
create policy events_write on public.events for all to authenticated
  using (public.is_admin()
         or (ministry_id is null and public.is_secretaria())
         or (ministry_id is not null and public.is_leader_of(ministry_id)))
  with check (public.is_admin()
              or (ministry_id is null and public.is_secretaria())
              or (ministry_id is not null and public.is_leader_of(ministry_id)));

-- ---------- 4) busy_profiles só da própria equipe ----------
drop function public.busy_profiles(uuid);
create function public.busy_profiles(p_event_id uuid, p_ministry uuid)
returns table (profile_id uuid)
language sql stable security definer set search_path = '' as $$
  with t as (
    select (e.event_date + coalesce(e.arrival_time, e.start_time)) as t_start,
           case when e.end_time is not null then e.event_date + e.end_time
                else (e.event_date + e.start_time) + interval '3 hours' end as t_end
      from public.events e
     where e.id = p_event_id and (public.is_admin() or public.is_leader_of(p_ministry))
  )
  select distinct mm.profile_id
    from t
    join public.events e2            on true
    join public.schedules s          on s.event_id = e2.id and s.status <> 'recusado'
    join public.ministry_members mm  on mm.id = s.ministry_member_id
   where mm.profile_id in (select m.profile_id from public.ministry_members m where m.ministry_id = p_ministry)
     and (e2.event_date + coalesce(e2.arrival_time, e2.start_time)) < t.t_end
     and t.t_start < case when e2.end_time is not null then e2.event_date + e2.end_time
                          else (e2.event_date + e2.start_time) + interval '3 hours' end;
$$;
revoke execute on function public.busy_profiles(uuid, uuid) from public, anon;
grant execute on function public.busy_profiles(uuid, uuid) to authenticated;
