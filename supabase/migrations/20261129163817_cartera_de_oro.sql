-- Cada pregunta que concedió XP aporta una sola moneda. La clave de origen
-- permite reintentar la importación sin duplicar premios.
create table public.valequest_oro (
    perfil_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    pregunta_id text not null,
    cantidad integer not null default 1 check (cantidad = 1),
    primary key (perfil_id, pregunta_id),
    foreign key (perfil_id, pregunta_id)
        references public.valequest_xp(perfil_id, pregunta_id) on delete cascade
);

alter table public.valequest_oro enable row level security;
revoke all on public.valequest_oro from public, anon, authenticated;
grant select on public.valequest_oro to authenticated;

create policy valequest_leer on public.valequest_oro for select to authenticated
    using (valequest_privado.tiene_acceso(perfil_id, 'leer'));

-- Función privada llamada por el trigger. Los clientes no pueden modificar el oro.
create function valequest_privado.conceder_oro_por_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.valequest_oro (perfil_id, pregunta_id)
    values (new.perfil_id, new.pregunta_id)
    on conflict (perfil_id, pregunta_id) do nothing;
    return new;
end;
$$;

revoke all on function valequest_privado.conceder_oro_por_xp() from public, anon, authenticated;

create trigger valequest_oro_por_xp after insert on public.valequest_xp
    for each row execute function valequest_privado.conceder_oro_por_xp();

insert into public.valequest_oro (perfil_id, pregunta_id)
select perfil_id, pregunta_id from public.valequest_xp
on conflict (perfil_id, pregunta_id) do nothing;
