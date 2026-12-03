-- Definición gráfica de los accesorios y ajustes de renderizado editables por adultos.
-- El catálogo comercial (precios, compras) no cambia.

create table public.valequest_render_accesorio (
    id text primary key references public.valequest_catalogo_tienda(id) on update cascade on delete cascade,
    tipo text not null check (tipo in ('simple', 'capas', 'bolso', 'alas', 'aura')),
    capas jsonb not null check (jsonb_typeof(capas) = 'object'),
    config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object')
);

-- Una fila por nivel de ajuste. Claves: cat:<ranura>, cat:<ranura>|<mascota>|<pose>,
-- acc:<id>, acc:<id>|<mascota>|<pose>. Los valores más específicos prevalecen en el cliente.
create table public.valequest_render_ajustes (
    clave text primary key check (clave ~ '^(cat|acc):[a-z0-9-]+(\|(haru|loki)\|[a-z]+)?$'),
    valores jsonb not null check (jsonb_typeof(valores) = 'object' and pg_column_size(valores) < 8192),
    actualizado_en timestamptz not null default now(),
    actualizado_por uuid default auth.uid()
);

alter table public.valequest_render_accesorio enable row level security;
alter table public.valequest_render_ajustes enable row level security;
revoke all on public.valequest_render_accesorio, public.valequest_render_ajustes from public, anon, authenticated;
grant select on public.valequest_render_accesorio, public.valequest_render_ajustes to authenticated;
grant select, insert, update on public.valequest_render_accesorio to service_role;
grant select, insert, update, delete on public.valequest_render_ajustes to authenticated, service_role;

create policy render_accesorio_lectura on public.valequest_render_accesorio
    for select to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol in ('jugadora', 'adulto')
    )));

create policy render_ajustes_lectura on public.valequest_render_ajustes
    for select to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol in ('jugadora', 'adulto')
    )));

create policy render_ajustes_adulto_insertar on public.valequest_render_ajustes
    for insert to authenticated
    with check ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));

create policy render_ajustes_adulto_actualizar on public.valequest_render_ajustes
    for update to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )))
    with check ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));

create policy render_ajustes_adulto_borrar on public.valequest_render_ajustes
    for delete to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));

-- Los adultos también ven el catálogo y las imágenes privadas para usar el editor de equipamiento.
create policy catalogo_tienda_adulto on public.valequest_catalogo_tienda
    for select to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));

create policy imagenes_tienda_adulto on storage.objects
    for select to authenticated
    using (bucket_id = 'valequest-tienda' and (select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));
