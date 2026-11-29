-- Estado completo y revision para detectar cambios de otro dispositivo.
create table public.valequest_partidas (
  perfil_id uuid primary key references public.valequest_perfiles(id) on delete cascade,
  datos jsonb not null check (jsonb_typeof(datos) = 'object' and datos->>'version' = '2'),
  revision bigint not null default 1,
  actualizado_en timestamptz not null default now()
);
alter table public.valequest_partidas enable row level security;
revoke all on public.valequest_partidas from public, anon, authenticated;
grant select on public.valequest_partidas to authenticated;
create policy leer_partida on public.valequest_partidas for select to authenticated
  using (valequest_privado.tiene_acceso(perfil_id, 'leer'));
create policy guardar_partida on public.valequest_partidas for update to authenticated
  using (valequest_privado.tiene_acceso(perfil_id, 'jugar') or valequest_privado.tiene_acceso(perfil_id, 'editar_notas'))
  with check (valequest_privado.tiene_acceso(perfil_id, 'jugar') or valequest_privado.tiene_acceso(perfil_id, 'editar_notas'));
create trigger valequest_revision_partida before update on public.valequest_partidas
  for each row execute function valequest_privado.incrementar_revision();
create policy adulto_juega_xp on public.valequest_xp for insert to authenticated
  with check (valequest_privado.tiene_acceso(perfil_id, 'editar_notas'));

insert into public.valequest_partidas (perfil_id, datos)
select perfil_id, perfil_original from public.valequest_importaciones;

-- El cliente aporta el estado y las preguntas premiadas del catálogo. La revisión
-- evita que dos dispositivos sobrescriban silenciosamente sus cambios.
create function public.valequest_guardar_partida(p_perfil uuid, p_revision bigint, p_datos jsonb, p_xp jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare nueva_revision bigint; previo jsonb;
begin
  if auth.uid() is null or not (valequest_privado.tiene_acceso(p_perfil, 'jugar') or valequest_privado.tiene_acceso(p_perfil, 'editar_notas')) then
    raise exception 'Sin permiso';
  end if;
  if jsonb_typeof(p_datos) <> 'object' or p_datos->>'version' <> '2'
      or jsonb_typeof(p_xp) <> 'array' or jsonb_typeof(p_datos->'xpIds') <> 'array' then
    raise exception 'Datos de partida inválidos';
  end if;
  select datos into previo from public.valequest_partidas where perfil_id = p_perfil and revision = p_revision for update;
  if previo is null then raise exception 'Partida modificada o sin permiso' using errcode = '40001'; end if;
  if not valequest_privado.tiene_acceso(p_perfil, 'editar_notas')
      and coalesce(previo->'notasReales', '[]'::jsonb) <> coalesce(p_datos->'notasReales', '[]'::jsonb) then
    raise exception 'Sin permiso para editar notas';
  end if;
  if exists (select 1 from jsonb_array_elements_text(p_datos->'xpIds') as q(id)
             where not exists (select 1 from jsonb_array_elements(p_xp) x where x->>'pregunta_id' = q.id))
     or jsonb_array_length(p_datos->'xpIds') <> jsonb_array_length(p_xp) then
    raise exception 'XP inconsistente';
  end if;
  update public.valequest_partidas set datos = p_datos
    where perfil_id = p_perfil and revision = p_revision returning revision into nueva_revision;
  if nueva_revision is null then raise exception 'Partida modificada o sin permiso' using errcode = '40001'; end if;
  insert into public.valequest_xp (perfil_id, pregunta_id, materia_id)
    select p_perfil, x.pregunta_id, x.materia_id
    from jsonb_to_recordset(p_xp) as x(pregunta_id text, materia_id text)
    on conflict (perfil_id, pregunta_id) do nothing;
  return nueva_revision;
end;
$$;
revoke all on function public.valequest_guardar_partida(uuid, bigint, jsonb, jsonb) from public, anon;
grant execute on function public.valequest_guardar_partida(uuid, bigint, jsonb, jsonb) to authenticated;
