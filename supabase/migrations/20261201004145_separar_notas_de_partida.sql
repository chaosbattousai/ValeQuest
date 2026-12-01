-- La partida conserva las notas existentes. Cada nota se edita mediante su propia operación.
drop policy guardar_partida on public.valequest_partidas;
drop policy adulto_juega_xp on public.valequest_xp;
revoke insert on public.valequest_xp from authenticated;

create or replace function valequest_privado.valequest_guardar_partida(p_perfil uuid, p_revision bigint, p_datos jsonb, p_xp jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare previa jsonb; nueva_revision bigint;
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
  update public.valequest_partidas
    set datos = (p_datos - 'notasReales' - 'notasLocales')
      || case when previa ? 'notasReales' then jsonb_build_object('notasReales', previa->'notasReales') else '{}'::jsonb end
    where perfil_id = p_perfil and revision = p_revision returning revision into nueva_revision;
  insert into public.valequest_xp (perfil_id, pregunta_id, materia_id)
    select p_perfil, x.pregunta_id, x.materia_id from jsonb_to_recordset(p_xp) as x(pregunta_id text, materia_id text)
    on conflict (perfil_id, pregunta_id) do nothing;
  return nueva_revision;
end;
$$;

create function valequest_privado.valequest_guardar_nota(p_perfil uuid, p_nota jsonb, p_anterior jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare notas jsonb; previa jsonb; indice integer; nota_id text;
begin
  if auth.uid() is null or not valequest_privado.tiene_acceso(p_perfil, 'editar_notas') then
    raise exception 'La cuenta no puede editar notas' using errcode = '42501';
  end if;
  nota_id := p_nota->>'id';
  if jsonb_typeof(p_nota) is distinct from 'object' or nota_id is null or length(nota_id) not between 1 and 100
     or exists (select 1 from unnest(array['id', 'materiaId', 'capituloId', 'fecha', 'formato', 'observaciones']) c(campo)
                where jsonb_typeof(p_nota->c.campo) is distinct from 'string')
     or jsonb_typeof(p_nota->'nota') is distinct from 'number' or jsonb_typeof(p_nota->'maximo') is distinct from 'number'
     or jsonb_typeof(p_nota->'conceptos') is distinct from 'array' then
    raise exception 'Nota inválida' using errcode = '22023';
  end if;
  if (p_nota->>'nota')::numeric < 0 or (p_nota->>'maximo')::numeric <= 0
      or (p_nota->>'nota')::numeric > (p_nota->>'maximo')::numeric
      or exists (select 1 from jsonb_array_elements(p_nota->'conceptos') c(valor) where jsonb_typeof(c.valor) <> 'string') then
    raise exception 'Escala o conceptos inválidos' using errcode = '22023';
  end if;
  select coalesce(datos->'notasReales', '[]'::jsonb) into notas
    from public.valequest_partidas where perfil_id = p_perfil for update;
  if notas is null then raise exception 'Partida no disponible' using errcode = '22023'; end if;
  select campos.nota, (campos.orden - 1)::integer into previa, indice
    from jsonb_array_elements(notas) with ordinality as campos(nota, orden)
    where campos.nota->>'id' = nota_id order by campos.orden limit 1;
  if previa = p_nota then return; end if;
  if previa is distinct from nullif(p_anterior, 'null'::jsonb) then
    raise exception 'La nota cambió en otro dispositivo' using errcode = '40001';
  end if;
  if indice is null then notas := notas || jsonb_build_array(p_nota);
  else notas := jsonb_set(notas, array[indice::text], p_nota); end if;
  update public.valequest_partidas set datos = jsonb_set(datos, '{notasReales}', notas) where perfil_id = p_perfil;
end;
$$;
revoke all on function valequest_privado.valequest_guardar_nota(uuid, jsonb, jsonb) from public, anon;
grant execute on function valequest_privado.valequest_guardar_nota(uuid, jsonb, jsonb) to authenticated;

create function public.valequest_guardar_nota(p_perfil uuid, p_nota jsonb, p_anterior jsonb)
returns void language sql security invoker set search_path = '' as $$
  select valequest_privado.valequest_guardar_nota(p_perfil, p_nota, p_anterior)
$$;
revoke all on function public.valequest_guardar_nota(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.valequest_guardar_nota(uuid, jsonb, jsonb) to authenticated;
