alter function public.valequest_guardar_partida(uuid, bigint, jsonb, jsonb) set schema valequest_privado;
create function public.valequest_guardar_partida(p_perfil uuid, p_revision bigint, p_datos jsonb, p_xp jsonb)
returns bigint language sql security invoker set search_path = '' as $$
  select valequest_privado.valequest_guardar_partida(p_perfil, p_revision, p_datos, p_xp)
$$;
revoke all on function public.valequest_guardar_partida(uuid, bigint, jsonb, jsonb) from public, anon;
grant execute on function public.valequest_guardar_partida(uuid, bigint, jsonb, jsonb) to authenticated;
