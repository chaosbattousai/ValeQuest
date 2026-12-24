-- scripts/export-content.mjs reads the content without write access. This role of the Supabase CLI already reads every table;
-- it only lacked the function that puts the rows together. It does not exist outside Supabase.
do $$
begin
    if exists (select 1 from pg_roles where rolname = 'supabase_read_only_user') then
        grant usage on schema valequest_privado to supabase_read_only_user;
        grant execute on function valequest_privado.content_rows() to supabase_read_only_user;
    end if;
end $$;
