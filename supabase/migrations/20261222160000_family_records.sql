-- School grades and coin adjustments leave the saved game (JSON) and get their own tables, with full CRUD.
-- New database objects are named in English; the older ones are renamed in a later migration.

create table public.school_grades (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    subject_id text not null check (length(subject_id) > 0),
    term_id text not null check (length(term_id) > 0),
    graded_on date not null check (isfinite(graded_on)),
    evaluation_type text not null check (length(btrim(evaluation_type)) between 1 and 80),
    score numeric not null check (score >= 0),
    max_score numeric not null check (max_score > 0 and max_score < 'Infinity'::numeric),
    concept_ids text[] not null default '{}',
    remarks text not null default '' check (length(remarks) <= 1000),
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (score <= max_score)
);
create index school_grades_by_profile on public.school_grades (profile_id, graded_on desc);

create table public.coin_adjustments (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    amount integer not null check (amount between 1 and 10000),
    reason text not null check (length(btrim(reason)) between 1 and 200),
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index coin_adjustments_by_profile on public.coin_adjustments (profile_id, created_at);

create function valequest_privado.touch_record()
returns trigger language plpgsql set search_path = '' as $$
begin
    new.revision := old.revision + 1;
    new.updated_at := statement_timestamp();
    return new;
end;
$$;
revoke all on function valequest_privado.touch_record() from public, anon, authenticated;
create trigger school_grades_touch before update on public.school_grades
    for each row execute function valequest_privado.touch_record();
create trigger coin_adjustments_touch before update on public.coin_adjustments
    for each row execute function valequest_privado.touch_record();

-- Existing records. An id that is not a uuid, or that is already taken, gets a new one.
with legacy as (
    select p.perfil_id, g.item, g.item->>'id' as old_id,
           row_number() over (partition by g.item->>'id' order by p.perfil_id) as copy
    from public.valequest_partidas p, jsonb_array_elements(coalesce(p.datos->'notasReales', '[]'::jsonb)) as g(item)
)
insert into public.school_grades (id, profile_id, subject_id, term_id, graded_on, evaluation_type, score, max_score, concept_ids, remarks)
select case when copy = 1 and old_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then old_id::uuid else gen_random_uuid() end,
       perfil_id, item->>'materiaId', item->>'capituloId', (item->>'fecha')::date,
       coalesce(nullif(left(btrim(item->>'formato'), 80), ''), 'Evaluación'), (item->>'nota')::numeric, (item->>'maximo')::numeric,
       array(select jsonb_array_elements_text(coalesce(item->'conceptos', '[]'::jsonb))), left(coalesce(item->>'observaciones', ''), 1000)
from legacy;

with legacy as (
    select p.perfil_id, a.item, a.item->>'id' as old_id,
           row_number() over (partition by a.item->>'id' order by p.perfil_id) as copy
    from public.valequest_partidas p, jsonb_array_elements(coalesce(p.datos->'ajustesOro', '[]'::jsonb)) as a(item)
)
insert into public.coin_adjustments (id, profile_id, amount, reason, created_at)
select case when copy = 1 and old_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then old_id::uuid else gen_random_uuid() end,
       perfil_id, (item->>'cantidad')::integer, item->>'motivo', to_timestamp((item->>'momento')::numeric / 1000)
from legacy;

-- The revision stays the same: devices with pending progress must not see a conflict caused by this clean-up.
alter table public.valequest_partidas disable trigger valequest_revision_partida;
update public.valequest_partidas set datos = datos - 'notasReales' - 'notasLocales' - 'ajustesOro'
    where datos ?| array['notasReales', 'notasLocales', 'ajustesOro'];
alter table public.valequest_partidas enable trigger valequest_revision_partida;

create or replace function valequest_privado.tiene_acceso(perfil uuid, permiso text)
returns boolean language sql stable set search_path = '' as $$
    select exists (
        select 1
        from public.valequest_accesos as acceso
        where acceso.perfil_id = perfil
          and acceso.usuario_id = (select auth.uid())
          and case permiso
                when 'leer' then true
                when 'jugar' then acceso.rol = 'jugadora'
                when 'editar_notas' then acceso.rol = 'adulto' and acceso.editar_notas
                when 'adjust_coins' then acceso.rol = 'adulto'
                else false
              end
    )
$$;

alter table public.school_grades enable row level security;
alter table public.coin_adjustments enable row level security;
revoke all on public.school_grades, public.coin_adjustments from public, anon, authenticated;
grant select, delete on public.school_grades, public.coin_adjustments to authenticated;
grant insert (id, profile_id, subject_id, term_id, graded_on, evaluation_type, score, max_score, concept_ids, remarks),
    update (subject_id, term_id, graded_on, evaluation_type, score, max_score, concept_ids, remarks)
    on public.school_grades to authenticated;
grant insert (id, profile_id, amount, reason), update (amount, reason) on public.coin_adjustments to authenticated;

create policy school_grades_read on public.school_grades for select to authenticated
    using (valequest_privado.tiene_acceso(profile_id, 'leer'));
create policy school_grades_create on public.school_grades for insert to authenticated
    with check (valequest_privado.tiene_acceso(profile_id, 'editar_notas'));
create policy school_grades_update on public.school_grades for update to authenticated
    using (valequest_privado.tiene_acceso(profile_id, 'editar_notas'))
    with check (valequest_privado.tiene_acceso(profile_id, 'editar_notas'));
create policy school_grades_delete on public.school_grades for delete to authenticated
    using (valequest_privado.tiene_acceso(profile_id, 'editar_notas'));

create policy coin_adjustments_read on public.coin_adjustments for select to authenticated
    using (valequest_privado.tiene_acceso(profile_id, 'leer'));
create policy coin_adjustments_create on public.coin_adjustments for insert to authenticated
    with check (valequest_privado.tiene_acceso(profile_id, 'adjust_coins'));
create policy coin_adjustments_update on public.coin_adjustments for update to authenticated
    using (valequest_privado.tiene_acceso(profile_id, 'adjust_coins'))
    with check (valequest_privado.tiene_acceso(profile_id, 'adjust_coins'));
create policy coin_adjustments_delete on public.coin_adjustments for delete to authenticated
    using (valequest_privado.tiene_acceso(profile_id, 'adjust_coins'));

-- Copper coins left after the purchases in a given game.
create function valequest_privado.coin_balance(p_profile uuid, p_game jsonb)
returns numeric language sql stable set search_path = '' as $$
    select jsonb_array_length(coalesce(p_game->'xpIds', '[]'::jsonb))
        + coalesce((select sum((r->>'cantidad')::numeric) from jsonb_array_elements(coalesce(p_game->'premios', '[]'::jsonb)) r), 0)
        + coalesce((select sum(amount) from public.coin_adjustments where profile_id = p_profile), 0)
        - coalesce((select sum((c->>'precio')::numeric) from jsonb_array_elements(coalesce(p_game->'compras', '[]'::jsonb)) c), 0)
$$;
revoke all on function valequest_privado.coin_balance(uuid, jsonb) from public, anon, authenticated;

-- Reducing or deleting an adjustment is refused when the player already spent those coins.
create function valequest_privado.protect_spent_coins()
returns trigger language plpgsql security definer set search_path = '' as $$
declare game jsonb;
begin
    -- Deleting the whole profile also deletes its adjustments: nothing left to protect.
    if not exists (select 1 from public.valequest_perfiles where id = old.profile_id) then return null; end if;
    -- The lock orders this change against a purchase being saved at the same time.
    select datos into game from public.valequest_partidas where perfil_id = old.profile_id for update;
    if found and valequest_privado.coin_balance(old.profile_id, game) < 0 then
        raise exception 'Esas monedas ya se gastaron.' using errcode = 'VQ001';
    end if;
    return null;
end;
$$;
revoke all on function valequest_privado.protect_spent_coins() from public, anon, authenticated;
create trigger coin_adjustments_protect_spent after update or delete on public.coin_adjustments
    for each row execute function valequest_privado.protect_spent_coins();

create or replace function valequest_privado.valequest_guardar_partida(p_perfil uuid, p_revision bigint, p_datos jsonb, p_xp jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare previa jsonb; nueva jsonb; nueva_revision bigint;
begin
  if auth.uid() is null or not valequest_privado.tiene_acceso(p_perfil, 'jugar') then
    raise exception 'La cuenta no puede guardar el juego' using errcode = '42501';
  end if;
  if jsonb_typeof(p_datos) is distinct from 'object' or p_datos->>'version' is distinct from '2'
      or jsonb_typeof(p_xp) is distinct from 'array' or jsonb_typeof(p_datos->'xpIds') is distinct from 'array' then
    raise exception 'Datos de partida inválidos' using errcode = '22023';
  end if;
  select datos into previa from public.valequest_partidas where perfil_id = p_perfil and revision = p_revision for update;
  if previa is null then raise exception 'Partida modificada' using errcode = '40001'; end if;
  if exists (select 1 from jsonb_array_elements_text(p_datos->'xpIds') as q(id)
             where not exists (select 1 from jsonb_array_elements(p_xp) x where x->>'pregunta_id' = q.id))
     or jsonb_array_length(p_datos->'xpIds') <> jsonb_array_length(p_xp) then
    raise exception 'XP inconsistente' using errcode = '22023';
  end if;
  nueva := p_datos - 'notasReales' - 'notasLocales' - 'ajustesOro';
  if valequest_privado.coin_balance(p_perfil, nueva) < 0 then
    raise exception 'Las monedas no cubren las compras' using errcode = 'VQ001';
  end if;
  update public.valequest_partidas set datos = nueva
    where perfil_id = p_perfil and revision = p_revision returning revision into nueva_revision;
  insert into public.valequest_xp (perfil_id, pregunta_id, materia_id)
    select p_perfil, x.pregunta_id, x.materia_id from jsonb_to_recordset(p_xp) as x(pregunta_id text, materia_id text)
    on conflict (perfil_id, pregunta_id) do nothing;
  return nueva_revision;
end;
$$;

-- Replaced by the tables above.
drop function public.valequest_guardar_nota(uuid, jsonb, jsonb);
drop function valequest_privado.valequest_guardar_nota(uuid, jsonb, jsonb);
drop function public.valequest_reponer_oro(uuid, uuid, integer, text);
drop function valequest_privado.valequest_reponer_oro(uuid, uuid, integer, text);

-- Never used by the application. Refuse to drop grades nobody migrated.
do $$ begin
    if exists (select 1 from public.valequest_notas) then raise exception 'valequest_notas has rows: migrate them first'; end if;
end $$;
drop table public.valequest_notas;
-- A copy of valequest_xp, one row per question, that nothing reads.
drop trigger valequest_oro_por_xp on public.valequest_xp;
drop function valequest_privado.conceder_oro_por_xp();
drop table public.valequest_oro;

-- These hold the first import and the application does not write them. The rows stay; client writes end.
revoke insert, update on public.valequest_preferencias, public.valequest_intentos, public.valequest_revisiones,
    public.valequest_desbloqueos from authenticated;
revoke insert (perfil_id, datos), update (datos) on public.valequest_preferencias from authenticated;
revoke insert (perfil_id, id, tipo, materia_id, parcial_id, tema_id, catalogo_revision, estado, version_sesion, sesion, resultado),
    update (estado, version_sesion, sesion, resultado) on public.valequest_intentos from authenticated;
