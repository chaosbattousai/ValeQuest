-- Precios de la tienda fijados por el adulto. Prevalecen sobre el precio del catálogo y no los pisa
-- `cargar-tienda.mjs`, que solo escribe valequest_catalogo_tienda. Borrar una fila devuelve el precio original.

create table public.valequest_precios_tienda (
    id text primary key references public.valequest_catalogo_tienda(id) on update cascade on delete cascade,
    precio integer not null check (precio between 1 and 1000000),
    actualizado_en timestamptz not null default now(),
    actualizado_por uuid default auth.uid()
);

alter table public.valequest_precios_tienda enable row level security;
revoke all on public.valequest_precios_tienda from public, anon, authenticated;
grant select, insert, update, delete on public.valequest_precios_tienda to authenticated, service_role;

create policy precios_tienda_lectura on public.valequest_precios_tienda
    for select to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol in ('jugadora', 'adulto')
    )));

create policy precios_tienda_adulto_insertar on public.valequest_precios_tienda
    for insert to authenticated
    with check ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));

create policy precios_tienda_adulto_actualizar on public.valequest_precios_tienda
    for update to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )))
    with check ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));

create policy precios_tienda_adulto_borrar on public.valequest_precios_tienda
    for delete to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos where usuario_id = (select auth.uid()) and rol = 'adulto'
    )));
