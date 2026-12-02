create extension if not exists pgcrypto with schema extensions;

create table valequest_privado.alias_jugadora (
  perfil_id uuid primary key references public.valequest_perfiles(id) on delete cascade,
  alias text not null unique check (alias = lower(alias)),
  clave_hash text,
  intentos integer not null default 0,
  ventana_inicio timestamptz not null default now()
);
alter table valequest_privado.alias_jugadora enable row level security;
revoke all on valequest_privado.alias_jugadora from public, anon, authenticated;

with perfiles_administrados as (
  select jugadora.perfil_id from public.valequest_accesos jugadora
  where jugadora.rol = 'jugadora' and exists (
    select 1 from public.valequest_accesos adulto where adulto.perfil_id = jugadora.perfil_id and adulto.rol = 'adulto'
  )
)
insert into valequest_privado.alias_jugadora (perfil_id, alias)
select perfil_id, 'vale' from perfiles_administrados where (select count(*) from perfiles_administrados) = 1;

create function valequest_privado.es_adulto(p_perfil uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.valequest_accesos
    where perfil_id = p_perfil and usuario_id = (select auth.uid()) and rol = 'adulto'
  )
$$;
revoke all on function valequest_privado.es_adulto(uuid) from public, anon, authenticated;

create function valequest_privado.valequest_establecer_clave(p_perfil uuid, p_clave text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not valequest_privado.es_adulto(p_perfil) then
    raise exception 'Solo una cuenta adulta vinculada puede establecer la contraseña' using errcode = '42501';
  end if;
  if p_clave is null or char_length(p_clave) < 8 or octet_length(p_clave) > 72 then
    raise exception 'Elige una contraseña de al menos 8 caracteres y como máximo 72 bytes' using errcode = '22023';
  end if;
  update valequest_privado.alias_jugadora
  set clave_hash = extensions.crypt(p_clave, extensions.gen_salt('bf', 11)), intentos = 0, ventana_inicio = now()
  where perfil_id = p_perfil and exists (
    select 1 from public.valequest_accesos where perfil_id = p_perfil and rol = 'jugadora'
  );
  if not found then raise exception 'Este perfil no tiene un usuario de juego configurado' using errcode = '22023'; end if;
end;
$$;
revoke all on function valequest_privado.valequest_establecer_clave(uuid, text) from public, anon;
grant execute on function valequest_privado.valequest_establecer_clave(uuid, text) to authenticated;

create function public.valequest_establecer_clave(p_perfil uuid, p_clave text)
returns void language sql security invoker set search_path = '' as $$
  select valequest_privado.valequest_establecer_clave(p_perfil, p_clave)
$$;
revoke all on function public.valequest_establecer_clave(uuid, text) from public, anon;
grant execute on function public.valequest_establecer_clave(uuid, text) to authenticated;

-- La función de acceso es el único consumidor de esta operación.
create function valequest_privado.valequest_verificar_alias(p_alias text, p_clave text)
returns text language plpgsql security definer set search_path = '' as $$
declare entrada valequest_privado.alias_jugadora%rowtype; correo text; ahora timestamptz := now();
begin
  if p_alias is null or p_clave is null or octet_length(p_clave) > 72 then return null; end if;
  select * into entrada from valequest_privado.alias_jugadora where alias = lower(btrim(p_alias)) for update;
  if not found or entrada.clave_hash is null then return null; end if;
  if entrada.ventana_inicio <= ahora - interval '5 minutes' then
    entrada.ventana_inicio := ahora;
    entrada.intentos := 0;
  end if;
  if entrada.intentos >= 10 then return null; end if;
  if extensions.crypt(p_clave, entrada.clave_hash) = entrada.clave_hash then
    select u.email into correo from auth.users u join public.valequest_accesos a on a.usuario_id = u.id
    where a.perfil_id = entrada.perfil_id and a.rol = 'jugadora' and u.email_confirmed_at is not null
      and not exists (select 1 from public.valequest_accesos otro where otro.usuario_id = u.id and otro.rol = 'adulto');
    entrada.intentos := 0;
  else
    entrada.intentos := entrada.intentos + 1;
  end if;
  update valequest_privado.alias_jugadora set intentos = entrada.intentos, ventana_inicio = entrada.ventana_inicio
  where perfil_id = entrada.perfil_id;
  return correo;
end;
$$;
grant usage on schema valequest_privado to service_role;
revoke all on function valequest_privado.valequest_verificar_alias(text, text) from public, anon, authenticated;
grant execute on function valequest_privado.valequest_verificar_alias(text, text) to service_role;
create function public.valequest_verificar_alias(p_alias text, p_clave text)
returns text language sql security invoker set search_path = '' as $$
  select valequest_privado.valequest_verificar_alias(p_alias, p_clave)
$$;
revoke all on function public.valequest_verificar_alias(text, text) from public, anon, authenticated;
grant execute on function public.valequest_verificar_alias(text, text) to service_role;

create function valequest_privado.valequest_reponer_oro(p_perfil uuid, p_id uuid, p_cantidad integer, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
declare ajustes jsonb; previo jsonb;
begin
  if not valequest_privado.es_adulto(p_perfil) then
    raise exception 'Solo una cuenta adulta vinculada puede reponer oro' using errcode = '42501';
  end if;
  if p_id is null or p_cantidad is null or p_cantidad not between 1 and 10000
    or p_motivo is null or length(btrim(p_motivo)) not between 1 and 200 then
    raise exception 'Indica entre 1 y 10000 monedas y un motivo' using errcode = '22023';
  end if;
  select coalesce(datos->'ajustesOro', '[]'::jsonb) into ajustes
  from public.valequest_partidas where perfil_id = p_perfil for update;
  if not found then raise exception 'La partida no está disponible' using errcode = '22023'; end if;
  select a into previo from jsonb_array_elements(ajustes) a where a->>'id' = p_id::text;
  if found then
    if previo->>'cantidad' = p_cantidad::text and previo->>'motivo' = btrim(p_motivo) then return; end if;
    raise exception 'El identificador ya corresponde a otro ajuste' using errcode = '22023';
  end if;
  update public.valequest_partidas
  set datos = jsonb_set(datos, '{ajustesOro}', ajustes || jsonb_build_array(jsonb_build_object(
    'id', p_id, 'cantidad', p_cantidad, 'motivo', btrim(p_motivo),
    'momento', floor(extract(epoch from clock_timestamp()) * 1000)::bigint)))
  where perfil_id = p_perfil;
end;
$$;
revoke all on function valequest_privado.valequest_reponer_oro(uuid, uuid, integer, text) from public, anon;
grant execute on function valequest_privado.valequest_reponer_oro(uuid, uuid, integer, text) to authenticated;

create function public.valequest_reponer_oro(p_perfil uuid, p_id uuid, p_cantidad integer, p_motivo text)
returns void language sql security invoker set search_path = '' as $$
  select valequest_privado.valequest_reponer_oro(p_perfil, p_id, p_cantidad, p_motivo)
$$;
revoke all on function public.valequest_reponer_oro(uuid, uuid, integer, text) from public, anon;
grant execute on function public.valequest_reponer_oro(uuid, uuid, integer, text) to authenticated;

-- El cliente de juego no puede crear, editar ni borrar las reposiciones.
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
  nueva := (p_datos - 'notasReales' - 'notasLocales' - 'ajustesOro')
    || case when previa ? 'notasReales' then jsonb_build_object('notasReales', previa->'notasReales') else '{}'::jsonb end
    || case when previa ? 'ajustesOro' then jsonb_build_object('ajustesOro', previa->'ajustesOro') else '{}'::jsonb end;
  if coalesce((select sum((c->>'precio')::numeric) from jsonb_array_elements(nueva->'compras') c), 0)
    > jsonb_array_length(nueva->'xpIds')
      + coalesce((select sum((p->>'cantidad')::numeric) from jsonb_array_elements(nueva->'premios') p), 0)
      + coalesce((select sum((a->>'cantidad')::numeric) from jsonb_array_elements(nueva->'ajustesOro') a), 0) then
    raise exception 'El oro guardado no cubre las compras' using errcode = '22023';
  end if;
  update public.valequest_partidas set datos = nueva
    where perfil_id = p_perfil and revision = p_revision returning revision into nueva_revision;
  insert into public.valequest_xp (perfil_id, pregunta_id, materia_id)
    select p_perfil, x.pregunta_id, x.materia_id from jsonb_to_recordset(p_xp) as x(pregunta_id text, materia_id text)
    on conflict (perfil_id, pregunta_id) do nothing;
  return nueva_revision;
end;
$$;
