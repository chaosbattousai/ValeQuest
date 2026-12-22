-- Accounts, roles and permissions replace valequest_accesos (one role column and one flag).
-- A permission is what the server checks; a role is an editable group of permissions; an account has one role.

create table public.permissions (
    id text primary key check (id ~ '^[a-z_]+$'),
    name text not null unique,
    position integer not null unique
);
comment on table public.permissions is 'Fixed by migrations: each one exists because a policy or a function checks it. Not editable from the application.';
insert into public.permissions (id, name, position) values
    ('play', 'Jugar', 1),
    ('view_progress', 'Ver progreso', 2),
    ('edit_grades', 'Editar notas', 3),
    ('adjust_coins', 'Reponer monedas', 4),
    ('edit_store', 'Editar precios', 5),
    ('edit_equipment', 'Editar equipamiento', 6),
    ('reset_player_password', 'Cambiar contraseñas de juego', 7),
    ('manage_accounts', 'Administrar cuentas', 8),
    ('manage_roles', 'Administrar roles', 9);

create table public.roles (
    id text primary key default gen_random_uuid()::text,
    name text not null check (name = btrim(name) and length(name) between 1 and 40),
    -- The application relies on these two: they cannot be edited or deleted.
    is_locked boolean not null generated always as (id in ('administrator', 'player')) stored,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index roles_unique_name on public.roles (lower(name));
insert into public.roles (id, name) values ('administrator', 'Administrador'), ('adult', 'Adulto'), ('player', 'Jugador');

create table public.role_permissions (
    role_id text not null references public.roles(id) on delete cascade,
    permission_id text not null references public.permissions(id) on delete restrict,
    primary key (role_id, permission_id),
    -- Only players play, and playing plus reading their own progress is all they do.
    check ((permission_id = 'play') <= (role_id = 'player')),
    check ((role_id = 'player') <= (permission_id in ('play', 'view_progress')))
);
create index role_permissions_by_permission on public.role_permissions (permission_id);
insert into public.role_permissions (role_id, permission_id)
    select 'administrator', id from public.permissions where id <> 'play'
    union all select 'player', unnest(array['play', 'view_progress'])
    -- What an adult without the "edit grades" flag could already do.
    union all select 'adult', unnest(array['view_progress', 'adjust_coins', 'edit_store', 'edit_equipment', 'reset_player_password']);

create table public.accounts (
    user_id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null check (display_name = btrim(display_name) and length(display_name) between 1 and 40),
    role_id text not null references public.roles(id) on delete restrict,
    is_player boolean not null generated always as (role_id = 'player') stored,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, is_player)
);
create index accounts_by_role on public.accounts (role_id);

-- is_player travels in the key: a linked account cannot turn from player into adult or back.
create table public.account_profiles (
    user_id uuid not null,
    profile_id uuid not null references public.valequest_perfiles(id) on delete cascade,
    is_player boolean not null,
    primary key (user_id, profile_id),
    foreign key (user_id, is_player) references public.accounts(user_id, is_player) on delete cascade
);
create index account_profiles_by_profile on public.account_profiles (profile_id);
create unique index one_player_per_profile on public.account_profiles (profile_id) where is_player;
create unique index one_profile_per_player on public.account_profiles (user_id) where is_player;

create trigger roles_touch before update on public.roles for each row execute function valequest_privado.touch_record();
create trigger accounts_touch before update on public.accounts for each row execute function valequest_privado.touch_record();

-- Existing accounts. An account that is both player and adult has no equivalent: stop instead of guessing.
do $$ begin
    if exists (select 1 from public.valequest_accesos group by usuario_id having count(distinct rol) > 1) then
        raise exception 'An account is both player and adult: fix valequest_accesos first';
    end if;
end $$;
insert into public.accounts (user_id, display_name, role_id)
select u.id,
       left(coalesce(nullif(btrim(u.raw_user_meta_data->>'name'), ''), initcap(min(l.alias)), nullif(btrim(split_part(u.email, '@', 1)), ''), 'Cuenta'), 40),
       case when bool_or(a.rol = 'jugadora') then 'player' when bool_or(a.editar_notas) then 'administrator' else 'adult' end
from public.valequest_accesos a
join auth.users u on u.id = a.usuario_id
left join valequest_privado.alias_jugadora l on l.perfil_id = a.perfil_id and a.rol = 'jugadora'
group by u.id;
insert into public.account_profiles (user_id, profile_id, is_player)
select usuario_id, perfil_id, rol = 'jugadora' from public.valequest_accesos;

-- Permission checks. Security definer: the caller cannot read these tables directly.
create function valequest_privado.account_has_permission(p_user uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.accounts a join public.role_permissions r on r.role_id = a.role_id
        where a.user_id = p_user and r.permission_id = p_permission
    )
$$;
create function valequest_privado.has_permission(p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
    select valequest_privado.account_has_permission((select auth.uid()), p_permission)
$$;
create function valequest_privado.has_profile_permission(p_profile uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.account_profiles where profile_id = p_profile and user_id = (select auth.uid()))
        and valequest_privado.account_has_permission((select auth.uid()), p_permission)
$$;
revoke all on function valequest_privado.account_has_permission(uuid, text), valequest_privado.has_permission(text),
    valequest_privado.has_profile_permission(uuid, text) from public, anon, authenticated;
grant execute on function valequest_privado.has_permission(text), valequest_privado.has_profile_permission(uuid, text) to authenticated;

-- Every policy now asks for a permission.
do $$
declare item record;
begin
    for item in select schemaname, tablename, policyname from pg_policies
        where concat(qual, with_check) ~ '(valequest_accesos|tiene_acceso|es_adulto)' loop
        execute format('drop policy %I on %I.%I', item.policyname, item.schemaname, item.tablename);
    end loop;
    for item in select * from (values
        ('valequest_perfiles', 'id'), ('valequest_partidas', 'perfil_id'), ('valequest_xp', 'perfil_id'),
        ('valequest_preferencias', 'perfil_id'), ('valequest_intentos', 'perfil_id'), ('valequest_revisiones', 'perfil_id'),
        ('valequest_desbloqueos', 'perfil_id'), ('valequest_importaciones', 'perfil_id'),
        ('school_grades', 'profile_id'), ('coin_adjustments', 'profile_id')) as t(name, profile_column) loop
        execute format('create policy %I on public.%I for select to authenticated using (valequest_privado.has_profile_permission(%I, ''view_progress''))',
            item.name || '_read', item.name, item.profile_column);
    end loop;
    for item in select * from (values ('school_grades', 'edit_grades'), ('coin_adjustments', 'adjust_coins')) as t(name, permission) loop
        execute format('create policy %I on public.%I for insert to authenticated with check (valequest_privado.has_profile_permission(profile_id, %L))',
            item.name || '_create', item.name, item.permission);
        execute format('create policy %I on public.%I for update to authenticated using (valequest_privado.has_profile_permission(profile_id, %L)) with check (valequest_privado.has_profile_permission(profile_id, %L))',
            item.name || '_update', item.name, item.permission, item.permission);
        execute format('create policy %I on public.%I for delete to authenticated using (valequest_privado.has_profile_permission(profile_id, %L))',
            item.name || '_delete', item.name, item.permission);
    end loop;
    for item in select * from (values ('valequest_catalogo_tienda', null), ('valequest_render_accesorio', null),
        ('valequest_render_ajustes', 'edit_equipment'), ('valequest_precios_tienda', 'edit_store')) as t(name, permission) loop
        execute format('create policy %I on public.%I for select to authenticated using ((select valequest_privado.has_permission(''view_progress'')))',
            item.name || '_read', item.name);
        continue when item.permission is null;
        execute format('create policy %I on public.%I for insert to authenticated with check ((select valequest_privado.has_permission(%L)))',
            item.name || '_create', item.name, item.permission);
        execute format('create policy %I on public.%I for update to authenticated using ((select valequest_privado.has_permission(%L))) with check ((select valequest_privado.has_permission(%L)))',
            item.name || '_update', item.name, item.permission, item.permission);
        execute format('create policy %I on public.%I for delete to authenticated using ((select valequest_privado.has_permission(%L)))',
            item.name || '_delete', item.name, item.permission);
    end loop;
end $$;
create policy store_images_read on storage.objects for select to authenticated
    using (bucket_id = 'valequest-tienda' and (select valequest_privado.has_permission('view_progress')));
-- XP is written only by valequest_guardar_partida.
revoke insert on public.valequest_xp from authenticated;

-- Existing functions, with the new checks.
create or replace function valequest_privado.valequest_guardar_partida(p_perfil uuid, p_revision bigint, p_datos jsonb, p_xp jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare previa jsonb; nueva jsonb; nueva_revision bigint;
begin
  if not valequest_privado.has_profile_permission(p_perfil, 'play') then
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
  nueva := p_datos - 'notasReales' - 'notasLocales' - 'ajustesOro';
  if valequest_privado.coin_balance(p_perfil, nueva) < 0 then
    raise exception 'Las monedas no cubren las compras' using errcode = 'VQ001';
  end if;
  update public.valequest_partidas set datos = nueva
    where perfil_id = p_perfil and revision = p_revision returning revision into nueva_revision;
  insert into public.valequest_xp (perfil_id, pregunta_id, materia_id)
    select p_perfil, x.pregunta_id, x.materia_id from jsonb_to_recordset(p_xp) as x(pregunta_id text, materia_id text)
    on conflict (perfil_id, pregunta_id) do nothing;
  return nueva_revision;
end;
$$;

-- Hash of a player's password, or an error when it is not acceptable.
create function valequest_privado.hash_player_password(p_password text)
returns text language plpgsql set search_path = '' as $$
begin
    if p_password is null or char_length(p_password) < 8 or octet_length(p_password) > 72 then
        raise exception 'La contraseña debe tener entre 8 y 72 caracteres.' using errcode = '22023';
    end if;
    return extensions.crypt(p_password, extensions.gen_salt('bf', 11));
end;
$$;
revoke all on function valequest_privado.hash_player_password(text) from public, anon, authenticated;

create or replace function valequest_privado.valequest_establecer_clave(p_perfil uuid, p_clave text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not valequest_privado.has_profile_permission(p_perfil, 'reset_player_password') then
    raise exception 'No tienes permiso.' using errcode = '42501';
  end if;
  update valequest_privado.alias_jugadora
  set clave_hash = valequest_privado.hash_player_password(p_clave), intentos = 0, ventana_inicio = now()
  where perfil_id = p_perfil and exists (select 1 from public.account_profiles where profile_id = p_perfil and is_player);
  if not found then raise exception 'Este jugador no tiene usuario.' using errcode = '22023'; end if;
end;
$$;

create or replace function valequest_privado.valequest_verificar_alias(p_alias text, p_clave text)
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
    select u.email into correo from auth.users u join public.account_profiles l on l.user_id = u.id
    where l.profile_id = entrada.perfil_id and l.is_player and u.email_confirmed_at is not null;
    entrada.intentos := 0;
  else
    entrada.intentos := entrada.intentos + 1;
  end if;
  update valequest_privado.alias_jugadora set intentos = entrada.intentos, ventana_inicio = entrada.ventana_inicio
  where perfil_id = entrada.perfil_id;
  return correo;
end;
$$;

drop table public.valequest_accesos;
drop function valequest_privado.tiene_acceso(uuid, text);
drop function valequest_privado.es_adulto(uuid);

alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.accounts enable row level security;
alter table public.account_profiles enable row level security;
revoke all on public.permissions, public.roles, public.role_permissions, public.accounts, public.account_profiles
    from public, anon, authenticated;
-- Reads of one's own rows; everything else goes through the functions below.
grant select on public.accounts, public.account_profiles to authenticated;
create policy accounts_read_own on public.accounts for select to authenticated using (user_id = (select auth.uid()));
create policy account_profiles_read_own on public.account_profiles for select to authenticated using (user_id = (select auth.uid()));

-- For installed copies of the application older than 1.2.0, until they update. Read only.
create view public.valequest_accesos with (security_invoker = true) as
    select l.profile_id as perfil_id, l.user_id as usuario_id,
           case when l.is_player then 'jugadora' else 'adulto' end as rol,
           (select valequest_privado.has_permission('edit_grades')) as editar_notas
    from public.account_profiles l where l.user_id = (select auth.uid());
revoke all on public.valequest_accesos from public, anon, authenticated;
grant select on public.valequest_accesos to authenticated;

-- Rules shared by the management functions ----------------------------------------------------------------

create function valequest_privado.lock_account_management()
returns void language sql set search_path = '' as $$
    -- One change at a time: two administrators cannot remove each other at the same moment.
    select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('valequest.accounts'))
$$;

-- Nobody hands out, or manages someone with, a permission they do not have. "play" belongs to players only.
create function valequest_privado.covers_role(p_actor uuid, p_role text)
returns boolean language sql stable set search_path = '' as $$
    select not exists (select 1 from public.role_permissions where role_id = p_role and permission_id <> 'play'
        and not valequest_privado.account_has_permission(p_actor, permission_id))
$$;

create function valequest_privado.covers_profiles(p_actor uuid, p_profiles uuid[])
returns boolean language sql stable set search_path = '' as $$
    select cardinality(p_profiles) > 0 and not exists (select 1 from unnest(p_profiles) as p(id) where p.id is null
        or not exists (select 1 from public.account_profiles where user_id = p_actor and profile_id = p.id))
$$;

create function valequest_privado.can_manage_account(p_actor uuid, p_user uuid)
returns boolean language sql stable set search_path = '' as $$
    select valequest_privado.account_has_permission(p_actor, 'manage_accounts')
        and exists (select 1 from public.accounts where user_id = p_user and valequest_privado.covers_role(p_actor, role_id))
        and valequest_privado.covers_profiles(p_actor, array(select profile_id from public.account_profiles where user_id = p_user))
$$;

create function valequest_privado.require_other_administrator(p_user uuid)
returns void language plpgsql stable set search_path = '' as $$
begin
    if exists (select 1 from public.accounts where user_id = p_user and role_id = 'administrator')
        and not exists (select 1 from public.accounts where user_id <> p_user and role_id = 'administrator') then
        raise exception 'Debe quedar al menos un administrador.' using errcode = '22023';
    end if;
end;
$$;

create function valequest_privado.valid_username(p_username text)
returns text language plpgsql immutable set search_path = '' as $$
declare username text := lower(btrim(p_username));
begin
    if username is null or username !~ '^[a-z0-9._-]{3,30}$' then
        raise exception 'Usuario: de 3 a 30 letras sin tilde, números, punto o guion.' using errcode = '22023';
    end if;
    return username;
end;
$$;
revoke all on function valequest_privado.lock_account_management(), valequest_privado.covers_role(uuid, text),
    valequest_privado.covers_profiles(uuid, uuid[]), valequest_privado.can_manage_account(uuid, uuid),
    valequest_privado.require_other_administrator(uuid), valequest_privado.valid_username(text) from public, anon, authenticated;

create function valequest_privado.profile_name(p_profile uuid)
returns text language sql stable set search_path = '' as $$
    select coalesce((select a.display_name from public.account_profiles l join public.accounts a on a.user_id = l.user_id
        where l.profile_id = p_profile and l.is_player), 'Sin jugador')
$$;
revoke all on function valequest_privado.profile_name(uuid) from public, anon, authenticated;

-- Read ---------------------------------------------------------------------------------------------------

-- Who the caller is and what they may do. Null when the user has no account here.
create function valequest_privado.my_access()
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('user_id', a.user_id, 'name', a.display_name, 'role', a.role_id,
        'permissions', (select coalesce(jsonb_agg(permission_id order by permission_id), '[]') from public.role_permissions where role_id = a.role_id),
        'profiles', (select coalesce(jsonb_agg(jsonb_build_object('id', profile_id, 'name', valequest_privado.profile_name(profile_id))
            order by valequest_privado.profile_name(profile_id), profile_id), '[]') from public.account_profiles where user_id = a.user_id))
    from public.accounts a where a.user_id = (select auth.uid())
$$;

-- Accounts the caller may manage, plus the roles. Each part is empty without its permission.
create function valequest_privado.accounts_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
    sees_accounts boolean := valequest_privado.has_permission('manage_accounts');
    sees_roles boolean := valequest_privado.has_permission('manage_roles');
begin
    if not (sees_accounts or sees_roles) then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    return jsonb_build_object(
        'accounts', case when not sees_accounts then '[]'::jsonb else (
            select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', a.display_name, 'role_id', a.role_id,
                'login', case when a.is_player then (select l.alias from valequest_privado.alias_jugadora l join public.account_profiles p
                    on p.profile_id = l.perfil_id where p.user_id = a.user_id) else u.email end,
                'profile_ids', (select coalesce(jsonb_agg(profile_id), '[]') from public.account_profiles where user_id = a.user_id),
                'revision', a.revision) order by a.is_player desc, a.display_name, a.user_id), '[]')
            from public.accounts a join auth.users u on u.id = a.user_id where valequest_privado.can_manage_account(actor, a.user_id)) end,
        'roles', (select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'is_locked', r.is_locked, 'revision', r.revision,
                'permission_ids', (select coalesce(jsonb_agg(permission_id), '[]') from public.role_permissions where role_id = r.id),
                'account_count', (select count(*) from public.accounts where role_id = r.id),
                'can_assign', r.id <> 'player' and valequest_privado.covers_role(actor, r.id)) order by not r.is_locked, r.name) from public.roles r),
        'permissions', (select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by position) from public.permissions where id <> 'play'));
end;
$$;

-- Accounts: create, update, delete -----------------------------------------------------------------------

-- Creates the account of a sign-in user. Called by the "accounts" edge function, first with p_user null
-- (validates, writes nothing) and again once Supabase Auth has created the user.
create function valequest_privado.register_account(p_actor uuid, p_user uuid, p_name text, p_role text, p_profiles uuid[],
    p_username text, p_password text)
returns void language plpgsql security definer set search_path = '' as $$
declare player boolean := p_role = 'player'; username text; password_hash text; profile uuid;
begin
    perform valequest_privado.lock_account_management();
    if not valequest_privado.account_has_permission(p_actor, 'manage_accounts') then
        raise exception 'No tienes permiso.' using errcode = '42501';
    end if;
    if p_name is null or length(btrim(p_name)) not between 1 and 40 then
        raise exception 'Escribe un nombre de hasta 40 letras.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.roles where id = p_role) then raise exception 'Elige un rol.' using errcode = '22023'; end if;
    if not valequest_privado.covers_role(p_actor, p_role) then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    if player then
        username := valequest_privado.valid_username(p_username);
        password_hash := valequest_privado.hash_player_password(p_password);
        if exists (select 1 from valequest_privado.alias_jugadora where alias = username) then
            raise exception 'Ese usuario ya existe.' using errcode = '23505';
        end if;
    elsif not coalesce(valequest_privado.covers_profiles(p_actor, p_profiles), false) then
        raise exception 'Elige al menos un jugador.' using errcode = '22023';
    end if;
    if p_user is null then return; end if;

    insert into public.accounts (user_id, display_name, role_id) values (p_user, btrim(p_name), p_role);
    if player then
        insert into public.valequest_perfiles default values returning id into profile;
        insert into public.valequest_partidas (perfil_id, datos) values (profile,
            '{"version":2,"economia":2,"temaActivo":null,"misiones":{},"historial":{},"preferencias":{},"xpIds":[]}');
        insert into valequest_privado.alias_jugadora (perfil_id, alias, clave_hash) values (profile, username, password_hash);
        insert into public.account_profiles (user_id, profile_id, is_player) values (p_user, profile, true), (p_actor, profile, false);
    else
        insert into public.account_profiles (user_id, profile_id, is_player)
            select distinct p_user, id, false from unnest(p_profiles) as p(id);
    end if;
end;
$$;

-- May this caller change the e-mail or password an adult signs in with? Called by the "accounts" edge function.
create function valequest_privado.can_change_login(p_actor uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select valequest_privado.can_manage_account(p_actor, p_user)
        and exists (select 1 from public.accounts where user_id = p_user and not is_player)
$$;

create function valequest_privado.update_account(p_user uuid, p_revision bigint, p_name text, p_role text, p_profiles uuid[], p_username text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); saved public.accounts%rowtype; current_profiles uuid[]; username text;
begin
    perform valequest_privado.lock_account_management();
    if not valequest_privado.can_manage_account(actor, p_user) then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    select * into saved from public.accounts where user_id = p_user for update;
    if saved.revision is distinct from p_revision then
        raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
    end if;
    if p_name is null or length(btrim(p_name)) not between 1 and 40 then
        raise exception 'Escribe un nombre de hasta 40 letras.' using errcode = '22023';
    end if;
    if saved.is_player then
        if p_role is distinct from 'player' then raise exception 'Un jugador no puede cambiar de rol.' using errcode = '22023'; end if;
        username := valequest_privado.valid_username(p_username);
        begin
            update valequest_privado.alias_jugadora set alias = username
                where perfil_id = (select profile_id from public.account_profiles where user_id = p_user);
            -- A player imported without a username gets one here; the password is set afterwards.
            if not found then
                insert into valequest_privado.alias_jugadora (perfil_id, alias)
                    select profile_id, username from public.account_profiles where user_id = p_user;
            end if;
        exception when unique_violation then raise exception 'Ese usuario ya existe.' using errcode = '23505';
        end;
    else
        current_profiles := array(select profile_id from public.account_profiles where user_id = p_user);
        if p_role is null or p_role = 'player' or not exists (select 1 from public.roles where id = p_role) then
            raise exception 'Elige un rol.' using errcode = '22023';
        end if;
        if not coalesce(valequest_privado.covers_profiles(actor, p_profiles), false) then
            raise exception 'Elige al menos un jugador.' using errcode = '22023';
        end if;
        if p_user = actor and (p_role <> saved.role_id or not (p_profiles @> current_profiles and p_profiles <@ current_profiles)) then
            raise exception 'No puedes cambiar tu propio rol ni tus jugadores.' using errcode = '22023';
        end if;
        if not valequest_privado.covers_role(actor, p_role) then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
        if p_role <> 'administrator' then perform valequest_privado.require_other_administrator(p_user); end if;
        delete from public.account_profiles where user_id = p_user and profile_id <> all (p_profiles);
        insert into public.account_profiles (user_id, profile_id, is_player)
            select distinct p_user, id, false from unnest(p_profiles) as p(id) on conflict do nothing;
    end if;
    update public.accounts set display_name = btrim(p_name), role_id = p_role where user_id = p_user;
end;
$$;

-- Deleting a player also deletes the game, grades and coins: the caller must repeat the username.
create function valequest_privado.delete_account(p_user uuid, p_revision bigint, p_confirmation text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); saved public.accounts%rowtype; profile uuid; expected text;
begin
    perform valequest_privado.lock_account_management();
    if not valequest_privado.can_manage_account(actor, p_user) then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    if p_user = actor then raise exception 'No puedes eliminar tu propia cuenta.' using errcode = '22023'; end if;
    select * into saved from public.accounts where user_id = p_user for update;
    if saved.revision is distinct from p_revision then
        raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
    end if;
    perform valequest_privado.require_other_administrator(p_user);
    if saved.is_player then
        select profile_id into profile from public.account_profiles where user_id = p_user;
        select coalesce((select alias from valequest_privado.alias_jugadora where perfil_id = profile), saved.display_name) into expected;
        if lower(btrim(p_confirmation)) is distinct from lower(expected) then
            raise exception 'El usuario escrito no coincide.' using errcode = '22023';
        end if;
        if exists (select 1 from public.account_profiles l where l.profile_id = profile and not l.is_player
            and not exists (select 1 from public.account_profiles o where o.user_id = l.user_id and o.profile_id <> profile)) then
            raise exception 'Hay un adulto que solo sigue a este jugador. Asígnale otro antes.' using errcode = '22023';
        end if;
        delete from public.valequest_perfiles where id = profile;
    end if;
    -- Sessions, identities and the account row go with it.
    delete from auth.users where id = p_user;
end;
$$;

-- Roles: create, update, delete --------------------------------------------------------------------------

create function valequest_privado.save_role(p_role text, p_revision bigint, p_name text, p_permissions text[])
returns text language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); saved public.roles%rowtype; role_key text; wanted text[];
begin
    perform valequest_privado.lock_account_management();
    if not valequest_privado.account_has_permission(actor, 'manage_roles') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    if p_name is null or length(btrim(p_name)) not between 1 and 40 then
        raise exception 'Escribe un nombre de hasta 40 letras.' using errcode = '22023';
    end if;
    -- Every screen of the panel starts from the progress, so every role can see it.
    wanted := array(select distinct x from unnest(coalesce(p_permissions, '{}') || 'view_progress'::text) x);
    if exists (select 1 from unnest(wanted) as w(id) where w.id = 'play' or not exists (select 1 from public.permissions p where p.id = w.id)) then
        raise exception 'Permiso desconocido.' using errcode = '22023';
    end if;
    if exists (select 1 from unnest(wanted) as w(id) where not valequest_privado.account_has_permission(actor, w.id)) then
        raise exception 'No puedes dar un permiso que no tienes.' using errcode = '42501';
    end if;
    begin
        if p_role is null then
            insert into public.roles (name) values (btrim(p_name)) returning id into role_key;
        else
            select * into saved from public.roles where id = p_role for update;
            if not found or saved.revision is distinct from p_revision then
                raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
            end if;
            if saved.is_locked then raise exception 'Este rol no se puede cambiar.' using errcode = '22023'; end if;
            if not valequest_privado.covers_role(actor, p_role) then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
            update public.roles set name = btrim(p_name) where id = p_role returning id into role_key;
        end if;
    exception when unique_violation then raise exception 'Ese rol ya existe.' using errcode = '23505';
    end;
    delete from public.role_permissions where role_id = role_key and permission_id <> all (wanted);
    insert into public.role_permissions (role_id, permission_id) select role_key, id from unnest(wanted) as w(id) on conflict do nothing;
    return role_key;
end;
$$;

create function valequest_privado.delete_role(p_role text, p_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); saved public.roles%rowtype;
begin
    perform valequest_privado.lock_account_management();
    if not valequest_privado.account_has_permission(actor, 'manage_roles') or not valequest_privado.covers_role(actor, p_role) then
        raise exception 'No tienes permiso.' using errcode = '42501';
    end if;
    select * into saved from public.roles where id = p_role for update;
    if not found or saved.revision is distinct from p_revision then
        raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
    end if;
    if saved.is_locked then raise exception 'Este rol no se puede eliminar.' using errcode = '22023'; end if;
    if exists (select 1 from public.accounts where role_id = p_role) then
        raise exception 'Hay cuentas con este rol. Cámbialas antes.' using errcode = '22023';
    end if;
    delete from public.roles where id = p_role;
end;
$$;

-- What the API exposes: thin wrappers, as in the previous migrations -------------------------------------

create function public.my_access() returns jsonb language sql stable security invoker set search_path = '' as
    $$ select valequest_privado.my_access() $$;
create function public.accounts_overview() returns jsonb language sql stable security invoker set search_path = '' as
    $$ select valequest_privado.accounts_overview() $$;
create function public.update_account(p_user uuid, p_revision bigint, p_name text, p_role text, p_profiles uuid[], p_username text)
    returns void language sql security invoker set search_path = '' as
    $$ select valequest_privado.update_account(p_user, p_revision, p_name, p_role, p_profiles, p_username) $$;
create function public.delete_account(p_user uuid, p_revision bigint, p_confirmation text)
    returns void language sql security invoker set search_path = '' as
    $$ select valequest_privado.delete_account(p_user, p_revision, p_confirmation) $$;
create function public.save_role(p_role text, p_revision bigint, p_name text, p_permissions text[])
    returns text language sql security invoker set search_path = '' as
    $$ select valequest_privado.save_role(p_role, p_revision, p_name, p_permissions) $$;
create function public.delete_role(p_role text, p_revision bigint) returns void language sql security invoker set search_path = '' as
    $$ select valequest_privado.delete_role(p_role, p_revision) $$;
create function public.register_account(p_actor uuid, p_user uuid, p_name text, p_role text, p_profiles uuid[], p_username text, p_password text)
    returns void language sql security invoker set search_path = '' as
    $$ select valequest_privado.register_account(p_actor, p_user, p_name, p_role, p_profiles, p_username, p_password) $$;
create function public.can_change_login(p_actor uuid, p_user uuid) returns boolean language sql stable security invoker set search_path = '' as
    $$ select valequest_privado.can_change_login(p_actor, p_user) $$;

do $$
declare entry record;
begin
    for entry in select p.oid::regprocedure as signature, p.proname in ('register_account', 'can_change_login') as server_only
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'valequest_privado')
          and p.proname in ('my_access', 'accounts_overview', 'update_account', 'delete_account', 'save_role', 'delete_role', 'register_account', 'can_change_login') loop
        execute format('revoke all on function %s from public, anon, authenticated', entry.signature);
        execute format('grant execute on function %s to %I', entry.signature, case when entry.server_only then 'service_role' else 'authenticated' end);
    end loop;
end $$;
