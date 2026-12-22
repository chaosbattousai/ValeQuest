-- The store in proper tables: slots, items with their drawings, and how each item fits on each pet.
-- Replaces valequest_catalogo_tienda, valequest_render_accesorio, valequest_render_ajustes and valequest_precios_tienda.
-- The pictures stay in the private bucket "valequest-tienda".

-- Fixed by migrations: the drawing code knows how each one is worn. Names and order can be changed; none can be created or deleted.
create table public.store_slots (
    id text primary key check (id in ('head', 'neck', 'backpack', 'medal', 'shield', 'wings', 'aura')),
    name text not null unique check (valequest_privado.is_text(name, 40)),
    position integer not null,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
insert into public.store_slots (id, name, position) values ('head', 'Sombreros', 1), ('neck', 'Pañuelos', 2), ('backpack', 'Mochilas', 3),
    ('medal', 'Medallas', 4), ('shield', 'Escudos', 5), ('wings', 'Alas', 6), ('aura', 'Auras', 7);

create table public.store_items (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    slot_id text not null references public.store_slots(id) on delete restrict,
    name text not null check (valequest_privado.is_text(name, 80)),
    -- In copper.
    price integer not null check (price between 1 and 1000000),
    for_sale boolean not null default false,
    -- How it is drawn: "simple" wears its icon; the others wear their layers.
    kind text not null check (kind in ('simple', 'layered', 'bag', 'wings', 'aura')),
    icon text not null check (icon ~ '^[a-z0-9_/-]+\.png$'),
    -- A medal that is won, not bought. The one for passing terms belongs to a subject.
    earned_by text check (earned_by in ('term_passed', 'boss_beaten', 'final_boss_beaten')),
    subject_id text references public.subjects(id) on delete restrict,
    -- Where the number of the term goes, in pixels of its 256 x 256 icon.
    number_x integer check (number_x between 0 and 256),
    number_y integer check (number_y between 0 and 256),
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (earned_by is null or (slot_id = 'medal' and not for_sale)),
    check ((subject_id is not null) = (coalesce(earned_by, '') = 'term_passed')),
    check ((number_x is null) = (number_y is null))
);
create index store_items_by_slot on public.store_items (slot_id);
create index store_items_by_subject on public.store_items (subject_id);
create unique index store_items_one_medal on public.store_items (earned_by, coalesce(subject_id, '')) where earned_by is not null;

create table public.store_item_layers (
    item_id text not null references public.store_items(id) on delete cascade,
    role text not null check (role in ('front', 'back', 'body', 'left', 'right', 'base', 'particle')),
    position integer not null default 1 check (position between 1 and 6 and (position = 1 or role = 'particle')),
    image text not null check (image ~ '^[a-z0-9_/-]+\.png$'),
    primary key (item_id, role, position)
);

-- How something fits, in units of the 384 x 384 drawing of the pets. An empty value is inherited, from the general to the
-- particular: slot, slot in one pose of one pet, item, item in one pose of one pet.
create table public.store_fits (
    id text primary key default gen_random_uuid()::text,
    slot_id text references public.store_slots(id) on delete cascade,
    item_id text references public.store_items(id) on delete cascade,
    pet text check (pet in ('haru', 'loki')),
    pose text check (pose ~ '^[a-z]{1,20}$'),
    x double precision check (x between -400 and 400),
    y double precision check (y between -400 and 400),
    scale double precision check (scale between 0.01 and 10),
    width double precision check (width between 0.05 and 5),
    height double precision check (height between 0.05 and 5),
    rotation double precision check (rotation between -360 and 360),
    flipped boolean,
    pivot_x double precision check (pivot_x between -200 and 200),
    pivot_y double precision check (pivot_y between -200 and 200),
    depth double precision check (depth between -100 and 100),
    hidden boolean,
    -- Bags: a strap from the shoulder to the bag, with its buckle.
    shoulder_x double precision check (shoulder_x between -400 and 400),
    shoulder_y double precision check (shoulder_y between -400 and 400),
    connection_x double precision check (connection_x between -200 and 200),
    connection_y double precision check (connection_y between -200 and 200),
    strap_curve double precision check (strap_curve between -5 and 5),
    strap_width double precision check (strap_width between 0 and 60),
    strap_color text check (strap_color ~ '^#[0-9a-fA-F]{6}$'),
    strap_edge_color text check (strap_edge_color ~ '^#[0-9a-fA-F]{6}$'),
    buckle_position double precision check (buckle_position between 0 and 1),
    buckle_size double precision check (buckle_size between 0 and 60),
    buckle_color text check (buckle_color ~ '^#[0-9a-fA-F]{6}$'),
    -- Wings.
    wing_spread double precision check (wing_spread between -180 and 180),
    left_wing_x double precision check (left_wing_x between -400 and 400),
    left_wing_y double precision check (left_wing_y between -400 and 400),
    left_wing_rotation double precision check (left_wing_rotation between -360 and 360),
    left_wing_pivot_x double precision check (left_wing_pivot_x between -200 and 200),
    left_wing_pivot_y double precision check (left_wing_pivot_y between -200 and 200),
    right_wing_x double precision check (right_wing_x between -400 and 400),
    right_wing_y double precision check (right_wing_y between -400 and 400),
    right_wing_rotation double precision check (right_wing_rotation between -360 and 360),
    right_wing_pivot_x double precision check (right_wing_pivot_x between -200 and 200),
    right_wing_pivot_y double precision check (right_wing_pivot_y between -200 and 200),
    -- Auras.
    particle_count double precision check (particle_count between 0 and 6),
    particle_opacity double precision check (particle_opacity between 0 and 1),
    particle_speed double precision check (particle_speed between 0.1 and 10),
    particle_size double precision check (particle_size between 1 and 100),
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check ((slot_id is null) <> (item_id is null)),
    check ((pet is null) = (pose is null))
);
create unique index store_fits_one_per_level on public.store_fits
    (coalesce(slot_id, ''), coalesce(item_id, ''), coalesce(pet, ''), coalesce(pose, ''));
create index store_fits_by_slot on public.store_fits (slot_id);
create index store_fits_by_item on public.store_fits (item_id);

create table public.store_fit_layers (
    fit_id text not null references public.store_fits(id) on delete cascade,
    role text not null check (role in ('strap', 'front', 'back', 'body', 'left', 'right')),
    visible boolean,
    x double precision check (x between -400 and 400),
    y double precision check (y between -400 and 400),
    scale double precision check (scale between 0.01 and 10),
    rotation double precision check (rotation between -360 and 360),
    depth double precision check (depth between -100 and 100),
    primary key (fit_id, role)
);

-- What there was --------------------------------------------------------------------------------------------

do $$ begin
    if exists (select 1 from public.valequest_catalogo_tienda) and not exists (select 1 from public.subjects) then
        raise exception 'Load the study content first: the medals belong to its subjects.';
    end if;
end $$;

create temp table slot_names (old text, new text) on commit drop;
insert into slot_names values ('cabeza', 'head'), ('cuello', 'neck'), ('mochila', 'backpack'), ('medalla', 'medal'), ('escudo', 'shield'), ('alas', 'wings'), ('aura', 'aura');
create temp table old_medals (item text, metric text, subject text, x integer, y integer) on commit drop;
insert into old_medals values
    ('medals-social-studies', 'term_passed', 'sociales', 130, 187), ('medals-language', 'term_passed', 'lenguaje', 132, 187),
    ('medals-english', 'term_passed', 'ingles', 128, 187), ('medals-science', 'term_passed', 'science', 129, 187),
    ('medals-math', 'term_passed', 'matematicas', 131, 187), ('medals-french', 'term_passed', 'frances', 130, 187),
    ('medals-boss-victory', 'boss_beaten', null, 125, 189), ('medals-dragon-victory', 'final_boss_beaten', null, null, null);

-- The price set by an adult becomes the price. A medal of a subject that does not exist yet stays without an owner.
insert into public.store_items (id, slot_id, name, price, for_sale, kind, icon, earned_by, subject_id, number_x, number_y)
select i.id, s.new, btrim(i.nombre), coalesce(p.precio, i.precio), i.en_venta,
    case r.tipo when 'capas' then 'layered' when 'bolso' then 'bag' when 'alas' then 'wings' when 'aura' then 'aura' else 'simple' end,
    i.imagen, case when m.subject is null or b.id is not null then m.metric end, b.id, m.x, m.y
from public.valequest_catalogo_tienda i
join slot_names s on s.old = i.ranura
left join public.valequest_render_accesorio r on r.id = i.id
left join public.valequest_precios_tienda p on p.id = i.id
left join old_medals m on m.item = i.id and not i.en_venta
left join public.subjects b on b.id = m.subject;

insert into public.store_item_layers (item_id, role, position, image)
select r.id, case l.role when 'particulas' then 'particle' else l.role end, coalesce(f.position, 1), coalesce(f.image, l.value #>> '{}')
from public.valequest_render_accesorio r
cross join lateral jsonb_each(r.capas) as l(role, value)
left join lateral jsonb_array_elements_text(case when jsonb_typeof(l.value) = 'array' then l.value end) with ordinality as f(image, position) on true
where r.tipo <> 'simple' and jsonb_typeof(l.value) <> 'null';

-- The colors of a bag were part of its drawing: now they are its general fit, under what an adult adjusted at that level.
create function pg_temp.old_value(fit jsonb, drawing jsonb, path text) returns text language sql immutable as $$
    select coalesce(fit #>> string_to_array(path, '.'), drawing #>> string_to_array(path, '.'))
$$;
create temp table old_fits on commit drop as
select coalesce(a.clave, 'acc:' || r.id) as key, coalesce(a.valores, '{}') as fit, coalesce(r.config, '{}') as drawing, gen_random_uuid()::text as id
from public.valequest_render_ajustes a
full join (select id, config from public.valequest_render_accesorio where config <> '{}') r on a.clave = 'acc:' || r.id;

insert into public.store_fits (id, slot_id, item_id, pet, pose, x, y, scale, width, height, rotation, flipped, pivot_x, pivot_y, depth, hidden,
    shoulder_x, shoulder_y, connection_x, connection_y, strap_curve, strap_width, strap_color, strap_edge_color, buckle_position, buckle_size, buckle_color,
    wing_spread, left_wing_x, left_wing_y, left_wing_rotation, left_wing_pivot_x, left_wing_pivot_y,
    right_wing_x, right_wing_y, right_wing_rotation, right_wing_pivot_x, right_wing_pivot_y,
    particle_count, particle_opacity, particle_speed, particle_size)
select f.id, s.new, i.id, nullif(split_part(f.key, '|', 2), ''), nullif(split_part(f.key, '|', 3), ''),
    pg_temp.old_value(fit, drawing, 'x')::float, pg_temp.old_value(fit, drawing, 'y')::float, pg_temp.old_value(fit, drawing, 'escala')::float,
    pg_temp.old_value(fit, drawing, 'ancho')::float, pg_temp.old_value(fit, drawing, 'alto')::float, pg_temp.old_value(fit, drawing, 'rotacion')::float,
    pg_temp.old_value(fit, drawing, 'volteo')::boolean, pg_temp.old_value(fit, drawing, 'grip.0')::float, pg_temp.old_value(fit, drawing, 'grip.1')::float,
    pg_temp.old_value(fit, drawing, 'z')::float, pg_temp.old_value(fit, drawing, 'oculto')::boolean,
    pg_temp.old_value(fit, drawing, 'bolso.hombro.0')::float, pg_temp.old_value(fit, drawing, 'bolso.hombro.1')::float,
    pg_temp.old_value(fit, drawing, 'bolso.conexion.0')::float, pg_temp.old_value(fit, drawing, 'bolso.conexion.1')::float,
    pg_temp.old_value(fit, drawing, 'bolso.curvatura')::float, pg_temp.old_value(fit, drawing, 'bolso.grosor')::float,
    pg_temp.old_value(fit, drawing, 'bolso.color'), pg_temp.old_value(fit, drawing, 'bolso.borde'),
    pg_temp.old_value(fit, drawing, 'bolso.hebilla.posicion')::float, pg_temp.old_value(fit, drawing, 'bolso.hebilla.tam')::float, pg_temp.old_value(fit, drawing, 'bolso.hebilla.color'),
    pg_temp.old_value(fit, drawing, 'alas.apertura')::float,
    pg_temp.old_value(fit, drawing, 'alas.izquierda.x')::float, pg_temp.old_value(fit, drawing, 'alas.izquierda.y')::float, pg_temp.old_value(fit, drawing, 'alas.izquierda.rotacion')::float,
    pg_temp.old_value(fit, drawing, 'alas.pivoteIzquierda.0')::float, pg_temp.old_value(fit, drawing, 'alas.pivoteIzquierda.1')::float,
    pg_temp.old_value(fit, drawing, 'alas.derecha.x')::float, pg_temp.old_value(fit, drawing, 'alas.derecha.y')::float, pg_temp.old_value(fit, drawing, 'alas.derecha.rotacion')::float,
    pg_temp.old_value(fit, drawing, 'alas.pivoteDerecha.0')::float, pg_temp.old_value(fit, drawing, 'alas.pivoteDerecha.1')::float,
    pg_temp.old_value(fit, drawing, 'aura.cantidad')::float, pg_temp.old_value(fit, drawing, 'aura.intensidad')::float,
    pg_temp.old_value(fit, drawing, 'aura.velocidad')::float, pg_temp.old_value(fit, drawing, 'aura.tam')::float
from old_fits f
left join slot_names s on f.key like 'cat:%' and s.old = split_part(substr(f.key, 5), '|', 1)
left join public.store_items i on f.key like 'acc:%' and i.id = split_part(substr(f.key, 5), '|', 1)
-- A fit of something that no longer exists was never used.
where s.new is not null or i.id is not null;

insert into public.store_fit_layers (fit_id, role, visible, x, y, scale, rotation, depth)
select f.id, l.role, (l.value->>'visible')::boolean, (l.value->>'x')::float, (l.value->>'y')::float, (l.value->>'escala')::float, (l.value->>'rotacion')::float, (l.value->>'z')::float
from old_fits f join public.store_fits n on n.id = f.id cross join lateral jsonb_each(f.fit->'capas') as l(role, value)
where l.role in ('strap', 'front', 'back', 'body', 'left', 'right');

do $$ begin
    if (select count(*) from public.store_items) <> (select count(*) from public.valequest_catalogo_tienda) then
        raise exception 'Some items of the store were not copied.';
    end if;
end $$;
drop table public.valequest_render_ajustes, public.valequest_render_accesorio, public.valequest_precios_tienda, public.valequest_catalogo_tienda;

-- Access ----------------------------------------------------------------------------------------------------

update public.permissions set name = 'Editar tienda' where id = 'edit_store';

do $$
declare name text;
begin
    foreach name in array array['store_slots', 'store_items', 'store_item_layers', 'store_fits', 'store_fit_layers'] loop
        execute format('alter table public.%I enable row level security', name);
        execute format('revoke all on public.%I from public, anon, authenticated', name);
    end loop;
    foreach name in array array['store_slots', 'store_items'] loop
        execute format('create trigger %I before update on public.%I for each row execute function valequest_privado.touch_record()', name || '_touch', name);
        execute format('create policy %I on public.%I for select to authenticated using ((select valequest_privado.has_permission(''view_progress'')))', name || '_read', name);
    end loop;
end $$;
-- Items and fits have parts: they are written through functions. Deleting an item takes its parts with it.
grant select, update (name, position) on public.store_slots to authenticated;
create policy store_slots_update on public.store_slots for update to authenticated
    using ((select valequest_privado.has_permission('edit_store'))) with check ((select valequest_privado.has_permission('edit_store')));
grant select, delete on public.store_items to authenticated;
create policy store_items_delete on public.store_items for delete to authenticated using ((select valequest_privado.has_permission('edit_store')));
create policy store_images_create on storage.objects for insert to authenticated
    with check (bucket_id = 'valequest-tienda' and (select valequest_privado.has_permission('edit_store')));

-- What somebody bought is never deleted: it is taken off sale.
create function valequest_privado.keep_bought_items()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if exists (select 1 from public.valequest_partidas p cross join lateral jsonb_array_elements(coalesce(p.datos->'compras', '[]')) c where c->>'accesorio' = old.id) then
        raise exception 'Alguien ya lo compró. Quítalo de la venta.' using errcode = 'VQ003';
    end if;
    return old;
end;
$$;
revoke all on function valequest_privado.keep_bought_items() from public, anon, authenticated;
create trigger store_items_keep_bought before delete on public.store_items for each row execute function valequest_privado.keep_bought_items();

-- Read ------------------------------------------------------------------------------------------------------

create function valequest_privado.read_store()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    if not valequest_privado.has_permission('view_progress') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    return jsonb_build_object('schema', 1,
        'slots', (select coalesce(jsonb_agg(to_jsonb(s) - 'created_at' - 'updated_at' order by s.position, s.id), '[]') from public.store_slots s),
        'items', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(i) - 'created_at' - 'updated_at') || jsonb_build_object('layers',
            (select coalesce(jsonb_agg(jsonb_build_object('role', l.role, 'image', l.image) order by l.role, l.position), '[]') from public.store_item_layers l where l.item_id = i.id))
            order by i.name, i.id), '[]') from public.store_items i),
        'fits', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(f) - 'created_at' - 'updated_at') || jsonb_build_object('layers',
            (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(l) - 'fit_id') order by l.role), '[]') from public.store_fit_layers l where l.fit_id = f.id))
            order by f.slot_id, f.item_id, f.pet, f.pose), '[]') from public.store_fits f));
end;
$$;

-- Write -----------------------------------------------------------------------------------------------------

create function valequest_privado.save_store_item(p_item jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare entry public.store_items%rowtype; saved public.store_items%rowtype; roles text[]; expected text[]; optional text[] := '{}';
begin
    if not valequest_privado.has_permission('edit_store') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    entry := jsonb_populate_record(null::public.store_items, p_item);
    if entry.id is null then
        insert into public.store_items (slot_id, name, price, for_sale, kind, icon, earned_by, subject_id, number_x, number_y)
        values (entry.slot_id, entry.name, entry.price, coalesce(entry.for_sale, false), entry.kind, entry.icon, entry.earned_by, entry.subject_id, entry.number_x, entry.number_y)
        returning * into saved;
    else
        select * into saved from public.store_items where id = entry.id for update;
        if not found or saved.revision is distinct from entry.revision then
            raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
        end if;
        update public.store_items set slot_id = entry.slot_id, name = entry.name, price = entry.price, for_sale = coalesce(entry.for_sale, false), kind = entry.kind,
            icon = entry.icon, earned_by = entry.earned_by, subject_id = entry.subject_id, number_x = entry.number_x, number_y = entry.number_y
        where id = entry.id returning * into saved;
        delete from public.store_item_layers where item_id = saved.id;
    end if;
    insert into public.store_item_layers (item_id, role, position, image)
    select saved.id, l->>'role', row_number() over (partition by l->>'role' order by n), l->>'image'
    from jsonb_array_elements(coalesce(p_item->'layers', '[]')) with ordinality as x(l, n);
    -- Every drawing needs its pictures, and only those.
    expected := case saved.kind when 'layered' then array['front'] when 'bag' then array['body'] when 'wings' then array['left', 'right'] when 'aura' then array['base'] else '{}' end;
    if saved.kind = 'layered' then optional := array['back']; elsif saved.kind = 'aura' then optional := array['particle']; end if;
    select coalesce(array_agg(distinct role), '{}') into roles from public.store_item_layers where item_id = saved.id;
    if not (roles @> expected and roles <@ (expected || optional)) then
        raise exception 'Faltan imágenes de ese dibujo.' using errcode = '22023';
    end if;
    return saved.id;
end;
$$;

-- Several prices at once: all of them or none.
create function valequest_privado.save_store_prices(p_prices jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
    if not valequest_privado.has_permission('edit_store') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    update public.store_items i set price = p.price
    from jsonb_to_recordset(p_prices->'items') as p(id text, revision bigint, price integer)
    where i.id = p.id and i.revision = p.revision;
    get diagnostics changed = row_count;
    if changed <> jsonb_array_length(p_prices->'items') then
        raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
    end if;
end;
$$;

-- Several levels at once: all of them or none. A level with "remove" goes back to what it inherits.
create function valequest_privado.save_store_fits(p_fits jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare item jsonb; entry public.store_fits%rowtype; saved public.store_fits%rowtype;
begin
    if not valequest_privado.has_permission('edit_equipment') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    for item in select value from jsonb_array_elements(p_fits->'fits') loop
        entry := jsonb_populate_record(null::public.store_fits, item);
        select * into saved from public.store_fits where slot_id is not distinct from entry.slot_id and item_id is not distinct from entry.item_id
            and pet is not distinct from entry.pet and pose is not distinct from entry.pose for update;
        if saved.revision is distinct from entry.revision then
            raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
        end if;
        delete from public.store_fits where id = saved.id;
        continue when coalesce((item->>'remove')::boolean, false);
        entry.id := coalesce(saved.id, gen_random_uuid()::text);
        entry.revision := coalesce(saved.revision, 0) + 1;
        entry.created_at := coalesce(saved.created_at, now());
        entry.updated_at := now();
        insert into public.store_fits select entry.*;
        insert into public.store_fit_layers select r.* from jsonb_array_elements(coalesce(item->'layers', '[]')) l
            cross join lateral jsonb_populate_record(null::public.store_fit_layers, l || jsonb_build_object('fit_id', entry.id)) r;
    end loop;
end;
$$;

create function public.read_store() returns jsonb language sql stable security invoker set search_path = '' as
$$ select valequest_privado.read_store() $$;
create function public.save_store_item(p_item jsonb) returns text language sql security invoker set search_path = '' as
$$ select valequest_privado.save_store_item(p_item) $$;
create function public.save_store_prices(p_prices jsonb) returns void language sql security invoker set search_path = '' as
$$ select valequest_privado.save_store_prices(p_prices) $$;
create function public.save_store_fits(p_fits jsonb) returns void language sql security invoker set search_path = '' as
$$ select valequest_privado.save_store_fits(p_fits) $$;
do $$
declare signature text;
begin
    foreach signature in array array['read_store()', 'save_store_item(jsonb)', 'save_store_prices(jsonb)', 'save_store_fits(jsonb)'] loop
        execute format('revoke all on function valequest_privado.%s, public.%s from public, anon, authenticated', signature, signature);
        execute format('grant execute on function valequest_privado.%s, public.%s to authenticated', signature, signature);
    end loop;
end $$;
