-- Permisos de valequest_precios_tienda. Ejecutar en una base de pruebas con las migraciones aplicadas.
-- Todo se deshace al final (rollback); los datos son ficticios.
begin;

create function pg_temp.asegurar(condicion boolean, detalle text) returns void
language plpgsql as $$
begin
    if condicion is distinct from true then
        raise exception '%', detalle;
    end if;
end;
$$;

create function pg_temp.rechazar(sentencia text, error_esperado text default '42501') returns void
language plpgsql as $$
begin
    execute sentencia;
    raise exception 'La operación debió fallar con SQLSTATE %: %', error_esperado, sentencia;
exception when others then
    if sqlstate <> error_esperado then
        raise;
    end if;
end;
$$;

insert into auth.users (id, email) values
    ('00000000-0000-0000-0000-0000000000a1', 'jugadora-precios@example.invalid'),
    ('00000000-0000-0000-0000-0000000000a2', 'adulto-precios@example.invalid'),
    ('00000000-0000-0000-0000-0000000000a3', 'sin-acceso-precios@example.invalid');
insert into public.valequest_perfiles (id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.valequest_accesos (perfil_id, usuario_id, rol, editar_notas) values
    ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'jugadora', false),
    ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'adulto', false);
insert into public.valequest_catalogo_tienda (id, nombre, ranura, precio, imagen, capa) values
    ('prueba-precios-a', 'Sombrero de prueba', 'cabeza', 50, 'hats/prueba_a.png', 'hats/prueba_a.png');

-- Siembra un ajuste (este script corre como propietario de la base).
insert into public.valequest_precios_tienda (id, precio) values ('prueba-precios-a', 70);

-- anon no ve nada.
set local role anon;
select pg_temp.rechazar('select count(*) from public.valequest_precios_tienda');
reset role;

-- La jugadora lee, pero no escribe.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select pg_temp.asegurar((select count(*) from public.valequest_precios_tienda where id = 'prueba-precios-a') = 1, 'La jugadora debe poder leer los precios');
select pg_temp.rechazar($$insert into public.valequest_precios_tienda (id, precio) values ('prueba-precios-a', 10)$$);
update public.valequest_precios_tienda set precio = 1 where id = 'prueba-precios-a';
delete from public.valequest_precios_tienda where id = 'prueba-precios-a';
select pg_temp.asegurar((select precio from public.valequest_precios_tienda where id = 'prueba-precios-a') = 70, 'La jugadora no debe poder cambiar ni borrar un precio');
reset role;

-- Una sesión sin acceso no ve precios.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select pg_temp.asegurar((select count(*) from public.valequest_precios_tienda) = 0, 'Una sesión sin acceso no debe ver precios');
select pg_temp.rechazar($$insert into public.valequest_precios_tienda (id, precio) values ('prueba-precios-a', 10)$$);
reset role;

-- El adulto lee, cambia, borra e inserta; los límites del precio se respetan.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select pg_temp.asegurar((select count(*) from public.valequest_precios_tienda where id = 'prueba-precios-a') = 1, 'El adulto debe poder leer los precios');
update public.valequest_precios_tienda set precio = 90 where id = 'prueba-precios-a';
select pg_temp.asegurar((select precio from public.valequest_precios_tienda where id = 'prueba-precios-a') = 90, 'El adulto debe poder cambiar un precio');
select pg_temp.rechazar($$update public.valequest_precios_tienda set precio = 0 where id = 'prueba-precios-a'$$, '23514');
select pg_temp.rechazar($$update public.valequest_precios_tienda set precio = 1000001 where id = 'prueba-precios-a'$$, '23514');
delete from public.valequest_precios_tienda where id = 'prueba-precios-a';
select pg_temp.asegurar((select count(*) from public.valequest_precios_tienda) = 0, 'El adulto debe poder borrar un precio');
insert into public.valequest_precios_tienda (id, precio) values ('prueba-precios-a', 1000000);
-- El camino real del cliente es un upsert (POST con merge-duplicates).
insert into public.valequest_precios_tienda (id, precio) values ('prueba-precios-a', 55)
    on conflict (id) do update set precio = excluded.precio;
select pg_temp.asegurar((select precio from public.valequest_precios_tienda where id = 'prueba-precios-a') = 55, 'El adulto debe poder hacer upsert de un precio');
select pg_temp.rechazar($$insert into public.valequest_precios_tienda (id, precio) values ('no-existe', 10)$$, '23503');
reset role;

rollback;
