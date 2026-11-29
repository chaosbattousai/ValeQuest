create schema valequest_privado;
revoke all on schema valequest_privado from public, anon, authenticated;
grant usage on schema valequest_privado to authenticated;

create table public.valequest_perfiles (
    id uuid primary key default gen_random_uuid(),
    creado_en timestamptz not null default now()
);

-- Las vinculaciones se crean y revocan desde la administración del proyecto.
create table public.valequest_accesos (
    perfil_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    usuario_id uuid not null references auth.users(id) on delete cascade,
    rol text not null check (rol in ('jugadora', 'adulto')),
    editar_notas boolean not null default false,
    primary key (perfil_id, usuario_id),
    check (rol = 'adulto' or not editar_notas)
);

create unique index valequest_una_jugadora_por_perfil
    on public.valequest_accesos (perfil_id) where rol = 'jugadora';
create index valequest_accesos_por_usuario
    on public.valequest_accesos (usuario_id, perfil_id);

create table public.valequest_preferencias (
    perfil_id uuid primary key references public.valequest_perfiles(id) on delete cascade,
    datos jsonb not null check (jsonb_typeof(datos) = 'object'),
    revision bigint not null default 1,
    actualizado_en timestamptz not null default now()
);

create table public.valequest_intentos (
    perfil_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    id uuid not null,
    tipo text not null check (tipo in ('mision', 'jefe', 'dragon')),
    materia_id text not null,
    parcial_id text not null,
    tema_id text,
    catalogo_revision text not null check (length(catalogo_revision) > 0),
    estado text not null check (estado in ('activo', 'archivado', 'finalizado')),
    version_sesion integer not null default 1 check (version_sesion > 0),
    sesion jsonb not null check (jsonb_typeof(sesion) = 'object'),
    resultado jsonb check (jsonb_typeof(resultado) = 'object'),
    revision bigint not null default 1,
    actualizado_en timestamptz not null default now(),
    primary key (perfil_id, id),
    check (tipo <> 'mision' or tema_id is not null)
);

comment on column public.valequest_intentos.sesion is
    'Estado versionado para reanudar el mismo intento. Incluye etapa, indices, preguntas, ordenes, borradores, ayudas, refuerzo y parciales elegidos.';

create index valequest_intentos_por_materia
    on public.valequest_intentos (perfil_id, materia_id, parcial_id, estado);

create table public.valequest_revisiones (
    perfil_id uuid not null,
    intento_id uuid not null,
    id uuid not null,
    orden integer not null check (orden >= 0),
    pregunta_id text not null,
    tema_id text not null,
    concepto_id text not null,
    pregunta_base_id text,
    respuesta jsonb not null,
    estado text not null check (estado in ('correcta', 'incorrecta')),
    ayudas text[] not null default '{}',
    momento timestamptz,
    primary key (perfil_id, intento_id, id),
    unique (perfil_id, intento_id, orden),
    foreign key (perfil_id, intento_id)
        references public.valequest_intentos(perfil_id, id) on delete cascade
);

create table public.valequest_xp (
    perfil_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    pregunta_id text not null,
    materia_id text not null,
    puntos integer not null default 10 check (puntos = 10),
    primary key (perfil_id, pregunta_id)
);

create table public.valequest_desbloqueos (
    perfil_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    tipo text not null check (tipo in ('logro', 'accesorio', 'recompensa')),
    clave text not null,
    primary key (perfil_id, tipo, clave)
);

create table public.valequest_notas (
    perfil_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    id text not null default gen_random_uuid()::text check (length(id) > 0),
    materia_id text not null,
    parcial_id text not null,
    fecha date not null check (isfinite(fecha)),
    nota numeric not null check (nota >= 0 and nota < 'Infinity'::numeric),
    maximo numeric not null check (maximo > 0 and maximo < 'Infinity'::numeric),
    conceptos text[] not null default '{}',
    formato text not null default '',
    observaciones text not null default '',
    revision bigint not null default 1,
    actualizado_en timestamptz not null default now(),
    primary key (perfil_id, id),
    check (nota <= maximo)
);

create index valequest_notas_por_parcial
    on public.valequest_notas (perfil_id, materia_id, parcial_id, fecha desc);

create function valequest_privado.tiene_acceso(perfil uuid, permiso text)
returns boolean
language sql
stable
set search_path = ''
as $$
    select exists (
        select 1
        from public.valequest_accesos as acceso
        where acceso.perfil_id = perfil
          and acceso.usuario_id = (select auth.uid())
          and case permiso
                when 'leer' then true
                when 'jugar' then acceso.rol = 'jugadora'
                when 'editar_notas' then acceso.rol = 'adulto' and acceso.editar_notas
                else false
              end
    )
$$;

create function valequest_privado.incrementar_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.revision := old.revision + 1;
    new.actualizado_en := statement_timestamp();
    return new;
end;
$$;

revoke all on function valequest_privado.tiene_acceso(uuid, text),
    valequest_privado.incrementar_revision() from public, anon, authenticated;
grant execute on function valequest_privado.tiene_acceso(uuid, text) to authenticated;

create trigger valequest_revision_preferencias before update on public.valequest_preferencias
    for each row execute function valequest_privado.incrementar_revision();
create trigger valequest_revision_intentos before update on public.valequest_intentos
    for each row execute function valequest_privado.incrementar_revision();
create trigger valequest_revision_notas before update on public.valequest_notas
    for each row execute function valequest_privado.incrementar_revision();

alter table public.valequest_perfiles enable row level security;
alter table public.valequest_accesos enable row level security;

revoke all on public.valequest_perfiles, public.valequest_accesos from public, anon, authenticated;
grant select on public.valequest_perfiles, public.valequest_accesos to authenticated;

create policy valequest_leer on public.valequest_perfiles for select to authenticated
    using (valequest_privado.tiene_acceso(id, 'leer'));
create policy valequest_leer_propio on public.valequest_accesos for select to authenticated
    using (usuario_id = (select auth.uid()));

-- Las tablas de progreso comparten el mismo criterio de lectura por perfil.
do $$
declare
    tabla text;
begin
    foreach tabla in array array[
        'valequest_preferencias', 'valequest_intentos', 'valequest_revisiones',
        'valequest_xp', 'valequest_desbloqueos', 'valequest_notas'
    ] loop
        execute format('alter table public.%I enable row level security', tabla);
        execute format('revoke all on public.%I from public, anon, authenticated', tabla);
        execute format('grant select on public.%I to authenticated', tabla);
        execute format('create policy valequest_leer on public.%I for select to authenticated
            using (valequest_privado.tiene_acceso(perfil_id, ''leer''))', tabla);
    end loop;

    foreach tabla in array array[
        'valequest_preferencias', 'valequest_intentos', 'valequest_revisiones',
        'valequest_xp', 'valequest_desbloqueos'
    ] loop
        execute format('create policy valequest_insertar_partida on public.%I for insert to authenticated
            with check (valequest_privado.tiene_acceso(perfil_id, ''jugar''))', tabla);
    end loop;
end;
$$;

grant insert (perfil_id, datos), update (datos) on public.valequest_preferencias to authenticated;
grant insert (perfil_id, id, tipo, materia_id, parcial_id, tema_id, catalogo_revision, estado, version_sesion, sesion, resultado),
    update (estado, version_sesion, sesion, resultado) on public.valequest_intentos to authenticated;
grant insert on public.valequest_revisiones, public.valequest_xp, public.valequest_desbloqueos to authenticated;
grant insert (perfil_id, id, materia_id, parcial_id, fecha, nota, maximo, conceptos, formato, observaciones),
    update (materia_id, parcial_id, fecha, nota, maximo, conceptos, formato, observaciones)
    on public.valequest_notas to authenticated;

create policy valequest_actualizar_partida on public.valequest_preferencias for update to authenticated
    using (valequest_privado.tiene_acceso(perfil_id, 'jugar'))
    with check (valequest_privado.tiene_acceso(perfil_id, 'jugar'));
create policy valequest_actualizar_partida on public.valequest_intentos for update to authenticated
    using (valequest_privado.tiene_acceso(perfil_id, 'jugar') and (tipo = 'mision' or estado <> 'finalizado'))
    with check (valequest_privado.tiene_acceso(perfil_id, 'jugar'));
create policy valequest_insertar_notas on public.valequest_notas for insert to authenticated
    with check (valequest_privado.tiene_acceso(perfil_id, 'editar_notas'));
create policy valequest_actualizar_notas on public.valequest_notas for update to authenticated
    using (valequest_privado.tiene_acceso(perfil_id, 'editar_notas'))
    with check (valequest_privado.tiene_acceso(perfil_id, 'editar_notas'));
