-- Conserva el perfil importado completo y su procedencia para poder verificarlo
-- y recuperar datos que no tengan una columna propia en el modelo relacional.
create table public.valequest_importaciones (
    perfil_id uuid primary key references public.valequest_perfiles(id) on delete cascade,
    origen_sha256 text not null unique check (origen_sha256 ~ '^[0-9a-f]{64}$'),
    clase text not null check (clase in ('prueba', 'real')),
    version_origen integer not null check (version_origen in (1, 2)),
    perfil_original jsonb not null check (jsonb_typeof(perfil_original) = 'object'),
    importado_en timestamptz not null default now()
);

alter table public.valequest_importaciones enable row level security;
revoke all on public.valequest_importaciones from public, anon, authenticated;
grant select on public.valequest_importaciones to authenticated;
create policy valequest_leer on public.valequest_importaciones for select to authenticated
    using (valequest_privado.tiene_acceso(perfil_id, 'leer'));
