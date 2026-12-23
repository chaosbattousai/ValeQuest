-- The last Spanish names of the database, and the help codes saved with the answers.
-- Rows, permissions, policies and triggers stay: only names change. The previous sign-in function of the server
-- ("acceso-vale") stops working here: deploy "player-sign-in" before this migration.

alter schema valequest_privado rename to private;

alter table public.valequest_perfiles rename to profiles;
alter table public.profiles rename column creado_en to created_at;
alter table public.profiles rename constraint valequest_perfiles_pkey to profiles_pkey;
alter policy valequest_perfiles_read on public.profiles rename to profiles_read;

alter table private.alias_jugadora rename to player_logins;
alter table private.player_logins rename column perfil_id to profile_id;
alter table private.player_logins rename column alias to login;
alter table private.player_logins rename column clave_hash to password_hash;
alter table private.player_logins rename column intentos to failed_attempts;
alter table private.player_logins rename column ventana_inicio to attempts_since;
alter table private.player_logins rename constraint alias_jugadora_pkey to player_logins_pkey;
alter table private.player_logins rename constraint alias_jugadora_alias_key to player_logins_login_key;
alter table private.player_logins rename constraint alias_jugadora_alias_check to player_logins_login_check;
alter table private.player_logins rename constraint alias_jugadora_perfil_id_fkey to player_logins_profile_id_fkey;

-- These two are written again below: their parameters also had Spanish names.
drop function public.valequest_establecer_clave(uuid, text);
drop function public.valequest_verificar_alias(text, text);
drop function private.valequest_establecer_clave(uuid, text);
drop function private.valequest_verificar_alias(text, text);

-- The body of a function is text: every one that says an old name is created again with the new one.
-- Replacing it keeps its owner and who may call it.
set local check_function_bodies = off;
do $$
declare routine record; definition text;
begin
    for routine in select p.oid, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and p.prosrc ~ 'valequest_(privado|perfiles)' loop
        definition := replace(replace(pg_get_functiondef(routine.oid), 'valequest_privado', 'private'), 'valequest_perfiles', 'profiles');
        if routine.prosrc like '%alias_jugadora%' then
            definition := replace(definition, 'alias_jugadora', 'player_logins');
            definition := regexp_replace(definition, '\mperfil_id\M', 'profile_id', 'g');
            definition := regexp_replace(definition, '\mclave_hash\M', 'password_hash', 'g');
            definition := regexp_replace(definition, '\malias\M', 'login', 'g');
        end if;
        execute definition;
    end loop;
end;
$$;

-- How a player signs in --------------------------------------------------------------------------------------

create function private.set_player_password(p_profile uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if not private.has_profile_permission(p_profile, 'reset_player_password') then
        raise exception 'No tienes permiso.' using errcode = '42501';
    end if;
    update private.player_logins set password_hash = private.hash_player_password(p_password), failed_attempts = 0, attempts_since = now()
        where profile_id = p_profile and exists (select 1 from public.account_profiles where profile_id = p_profile and is_player);
    if not found then raise exception 'Este jugador no tiene usuario.' using errcode = '22023'; end if;
end;
$$;

-- The internal e-mail of the player when the password is right; null otherwise. After ten failures it waits five minutes.
create function private.verify_player_password(p_username text, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare entry private.player_logins%rowtype; found_email text; moment timestamptz := now();
begin
    if p_username is null or p_password is null or octet_length(p_password) > 72 then return null; end if;
    select * into entry from private.player_logins where login = lower(btrim(p_username)) for update;
    if not found or entry.password_hash is null then return null; end if;
    if entry.attempts_since <= moment - interval '5 minutes' then
        entry.attempts_since := moment;
        entry.failed_attempts := 0;
    end if;
    if entry.failed_attempts >= 10 then return null; end if;
    if extensions.crypt(p_password, entry.password_hash) = entry.password_hash then
        select u.email into found_email from auth.users u join public.account_profiles l on l.user_id = u.id
            where l.profile_id = entry.profile_id and l.is_player and u.email_confirmed_at is not null;
        entry.failed_attempts := 0;
    else
        entry.failed_attempts := entry.failed_attempts + 1;
    end if;
    update private.player_logins set failed_attempts = entry.failed_attempts, attempts_since = entry.attempts_since
        where profile_id = entry.profile_id;
    return found_email;
end;
$$;

create function public.set_player_password(p_profile uuid, p_password text) returns void
language sql set search_path = '' as $$ select private.set_player_password(p_profile, p_password) $$;
create function public.verify_player_password(p_username text, p_password text) returns text
language sql set search_path = '' as $$ select private.verify_player_password(p_username, p_password) $$;

revoke all on function private.set_player_password(uuid, text), public.set_player_password(uuid, text),
    private.verify_player_password(text, text), public.verify_player_password(text, text) from public, anon, authenticated;
grant execute on function private.set_player_password(uuid, text), public.set_player_password(uuid, text) to authenticated;
grant execute on function private.verify_player_password(text, text), public.verify_player_password(text, text) to service_role;

-- The pictures of the store move to a bucket with an English name. SQL cannot move files:
-- run scripts/move-store-images.mjs after this migration; it also removes the old bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('store-images', 'store-images', false, 1048576, array['image/png']);
drop policy store_images_read on storage.objects;
drop policy store_images_create on storage.objects;
create policy store_images_read on storage.objects for select to authenticated
    using (bucket_id = 'store-images' and (select private.has_permission('view_progress')));
create policy store_images_create on storage.objects for insert to authenticated
    with check (bucket_id = 'store-images' and (select private.has_permission('edit_store')));

-- The helps a player opened ----------------------------------------------------------------------------------

update public.attempt_helps set help = case help when 'solucion' then 'solution' when 'concepto' then 'concept' when 'ejemplo' then 'example' when 'glosario' then 'glossary'
        else regexp_replace(regexp_replace(help, '^pista-', 'hint-'), '^tabla-', 'table-') end
    where help in ('solucion', 'concepto', 'ejemplo', 'glosario') or help like 'pista-%' or help like 'tabla-%';
