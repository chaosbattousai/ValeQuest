create table public.valequest_catalogo_tienda (
    id text primary key check (id ~ '^[a-z0-9-]+$'),
    nombre text not null check (length(trim(nombre)) > 0),
    ranura text not null check (ranura in ('aura', 'mochila', 'cabeza', 'medalla', 'cuello', 'escudo', 'alas')),
    precio integer not null check (precio > 0),
    imagen text not null check (imagen ~ '^[a-z0-9_/-]+\.png$'),
    capa text not null check (capa ~ '^[a-z0-9_/-]+\.png$'),
    en_venta boolean not null default true
);

alter table public.valequest_catalogo_tienda enable row level security;
revoke all on public.valequest_catalogo_tienda from public, anon, authenticated;
grant select on public.valequest_catalogo_tienda to authenticated;
grant select, insert, update on public.valequest_catalogo_tienda to service_role;

create policy catalogo_tienda_jugadora on public.valequest_catalogo_tienda
    for select to authenticated
    using ((select exists (
        select 1 from public.valequest_accesos
        where usuario_id = (select auth.uid()) and rol = 'jugadora'
    )));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('valequest-tienda', 'valequest-tienda', false, 1048576, array['image/png']);

create policy imagenes_tienda_jugadora on storage.objects
    for select to authenticated
    using (bucket_id = 'valequest-tienda' and (select exists (
        select 1 from public.valequest_accesos
        where usuario_id = (select auth.uid()) and rol = 'jugadora'
    )));
