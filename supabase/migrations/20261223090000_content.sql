-- Study content in tables: subjects, terms, topics, concepts, questions, help sheets, glossary, images and sources.
-- The game and the build read it from here. The rows are loaded with scripts/load-content.mjs.
--
-- A published question is never deleted: saved games point to it. Deleting it retires it, and changing its answer key
-- creates a new question and retires the old one. Drafts are deleted for good.

insert into public.permissions (id, name, position) values ('edit_content', 'Editar contenido', 10);
insert into public.role_permissions (role_id, permission_id) values ('administrator', 'edit_content');

-- The markup a lesson may use: plain tags without attributes, except the "key" box.
create function valequest_privado.is_lesson_html(p_html text)
returns boolean language sql immutable set search_path = '' as $$
    select length(btrim(p_html)) > 0 and position('<' in regexp_replace(p_html,
        '</?(p|b|i|ul|ol|li|table|thead|tbody|tr|th|td|strong|em|div)>|<br\s*/?>|<div class="key">', '', 'g')) = 0
$$;
create function valequest_privado.is_text(p_text text, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
    select length(btrim(p_text)) between 1 and p_max
$$;

create table public.subjects (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name text not null unique check (valequest_privado.is_text(name, 60)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.terms (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    subject_id text not null references public.subjects(id) on delete restrict,
    name text not null check (valequest_privado.is_text(name, 60)),
    -- Language of the "translated_" columns of this term; null when it offers no translation.
    translation_language text check (translation_language ~ '^[a-z]{2}$'),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (subject_id, name)
);

create table public.content_sources (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    term_id text not null references public.terms(id) on delete restrict,
    title text not null check (valequest_privado.is_text(title, 200)),
    scope text check (valequest_privado.is_text(scope, 500)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index content_sources_by_term on public.content_sources (term_id);

create table public.content_images (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    term_id text not null references public.terms(id) on delete restrict,
    -- Object of the lesson-images bucket, named after its contents: a changed picture is another file.
    file text not null check (file ~ '^[0-9a-f]{32}\.(svg|png|webp|jpg)$'),
    title text not null check (valequest_privado.is_text(title, 200)),
    description text not null check (valequest_privado.is_text(description, 500)),
    alt text not null check (valequest_privado.is_text(alt, 1000)),
    translated_title text check (valequest_privado.is_text(translated_title, 200)),
    translated_description text check (valequest_privado.is_text(translated_description, 500)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (id, term_id)
);
create index content_images_by_term on public.content_images (term_id);

create table public.concepts (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    term_id text not null references public.terms(id) on delete restrict,
    name text not null check (valequest_privado.is_text(name, 200)),
    -- Concepts with a priority come first in a new mission, lowest number first.
    priority integer check (priority > 0),
    image_id text,
    translated_name text check (valequest_privado.is_text(translated_name, 200)),
    translated_definition text check (valequest_privado.is_text(translated_definition, 2000)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    foreign key (image_id, term_id) references public.content_images(id, term_id) on delete restrict
);
create index concepts_by_term on public.concepts (term_id);
create index concepts_by_image on public.concepts (image_id, term_id);

create table public.glossary_entries (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    term_id text not null references public.terms(id) on delete restrict,
    word text not null check (valequest_privado.is_text(word, 120)),
    definition text not null check (valequest_privado.is_text(definition, 2000)),
    translated_word text check (valequest_privado.is_text(translated_word, 120)),
    translated_definition text check (valequest_privado.is_text(translated_definition, 2000)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (term_id, word)
);

create table public.help_sheets (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    term_id text not null references public.terms(id) on delete restrict,
    title text not null check (valequest_privado.is_text(title, 200)),
    label text not null check (valequest_privado.is_text(label, 120)),
    -- Null shows the glossary of the term.
    html text check (valequest_privado.is_lesson_html(html)),
    translated_title text check (valequest_privado.is_text(translated_title, 200)),
    translated_label text check (valequest_privado.is_text(translated_label, 120)),
    translated_html text check (valequest_privado.is_lesson_html(translated_html)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index help_sheets_by_term on public.help_sheets (term_id);

create table public.topics (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    term_id text not null references public.terms(id) on delete restrict,
    name text not null check (valequest_privado.is_text(name, 200)),
    summary text not null check (valequest_privado.is_text(summary, 2000)),
    explanation_html text not null check (valequest_privado.is_lesson_html(explanation_html)),
    example_html text not null check (valequest_privado.is_lesson_html(example_html)),
    mission_size integer not null default 8 check (mission_size between 3 and 60),
    -- Old saved missions carry no mark telling a full mission from a review: this is the size a full one had.
    legacy_mission_size integer check (legacy_mission_size > 0),
    translated_name text check (valequest_privado.is_text(translated_name, 200)),
    translated_summary text check (valequest_privado.is_text(translated_summary, 2000)),
    translated_explanation_html text check (valequest_privado.is_lesson_html(translated_explanation_html)),
    translated_example_html text check (valequest_privado.is_lesson_html(translated_example_html)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index topics_by_term on public.topics (term_id);

create table public.topic_objectives (
    topic_id text not null references public.topics(id) on delete cascade,
    position integer not null,
    text text not null check (valequest_privado.is_text(text, 500)),
    translated_text text check (valequest_privado.is_text(translated_text, 500)),
    primary key (topic_id, position)
);
create table public.topic_help_sheets (
    topic_id text not null references public.topics(id) on delete cascade,
    help_sheet_id text not null references public.help_sheets(id) on delete restrict,
    position integer not null,
    primary key (topic_id, help_sheet_id)
);
create index topic_help_sheets_by_sheet on public.topic_help_sheets (help_sheet_id);
create table public.topic_images (
    topic_id text not null references public.topics(id) on delete cascade,
    image_id text not null references public.content_images(id) on delete restrict,
    position integer not null,
    primary key (topic_id, image_id)
);
create index topic_images_by_image on public.topic_images (image_id);

create table public.questions (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    topic_id text not null references public.topics(id) on delete restrict,
    concept_id text not null references public.concepts(id) on delete restrict,
    source_id text not null references public.content_sources(id) on delete restrict,
    status text not null default 'draft' check (status in ('draft', 'active', 'retired')),
    type text not null check (type in ('single_choice', 'multiple_choice', 'true_false', 'written', 'match', 'classify', 'order')),
    difficulty integer not null check (difficulty between 1 and 4),
    level text check (level in ('comprehension', 'application', 'mastery')),
    instruction text check (valequest_privado.is_text(instruction, 160)),
    context text check (valequest_privado.is_text(context, 4000)),
    statement text not null check (valequest_privado.is_text(statement, 2000)),
    image_id text references public.content_images(id) on delete restrict,
    true_false_answer boolean check ((true_false_answer is not null) = (type = 'true_false')),
    ignore_accents boolean check ((ignore_accents is not null) = (type = 'written')),
    first_hint text not null check (valequest_privado.is_text(first_hint, 1000)),
    second_hint text not null check (valequest_privado.is_text(second_hint, 1000)),
    explanation text not null check (valequest_privado.is_text(explanation, 2000)),
    show_solution boolean not null default false,
    -- False keeps it out of boss fights and exams.
    in_exams boolean not null default true,
    editor_note text check (valequest_privado.is_text(editor_note, 1000)),
    translated_statement text check (valequest_privado.is_text(translated_statement, 2000)),
    translated_first_hint text check (valequest_privado.is_text(translated_first_hint, 1000)),
    translated_second_hint text check (valequest_privado.is_text(translated_second_hint, 1000)),
    translated_explanation text check (valequest_privado.is_text(translated_explanation, 2000)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (lower(btrim(first_hint)) <> lower(btrim(second_hint)))
);
create index questions_by_topic on public.questions (topic_id);
create index questions_by_concept on public.questions (concept_id);
create index questions_by_source on public.questions (source_id);
create index questions_by_image on public.questions (image_id);

-- Choices of single_choice and multiple_choice; categories of match and classify.
create table public.question_options (
    question_id text not null references public.questions(id) on delete cascade,
    id text not null check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    position integer not null,
    text text not null check (valequest_privado.is_text(text, 1000)),
    translated_text text check (valequest_privado.is_text(translated_text, 1000)),
    is_correct boolean not null default false,
    primary key (question_id, id)
);
-- Rows to place: each one belongs to an option (match, classify) or has a place in the order (order).
create table public.question_items (
    question_id text not null references public.questions(id) on delete cascade,
    id text not null check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    position integer not null,
    text text not null check (valequest_privado.is_text(text, 1000)),
    option_id text,
    correct_position integer check (correct_position > 0),
    primary key (question_id, id),
    unique (question_id, correct_position),
    foreign key (question_id, option_id) references public.question_options(question_id, id),
    check ((option_id is null) <> (correct_position is null))
);
create index question_items_by_option on public.question_items (question_id, option_id);
-- Answers accepted in a written question. The note, when there is one, replaces the explanation.
create table public.question_answers (
    question_id text not null references public.questions(id) on delete cascade,
    position integer not null,
    text text not null check (valequest_privado.is_text(text, 500)),
    note text check (valequest_privado.is_text(note, 1000)),
    primary key (question_id, position)
);
create table public.question_help_sheets (
    question_id text not null references public.questions(id) on delete cascade,
    help_sheet_id text not null references public.help_sheets(id) on delete restrict,
    position integer not null,
    primary key (question_id, help_sheet_id)
);
create index question_help_sheets_by_sheet on public.question_help_sheets (help_sheet_id);

-- Any change gives the content a new version: devices with another one download it when they start.
create table public.content_version (
    is_only boolean primary key default true check (is_only),
    version uuid not null default gen_random_uuid()
);
insert into public.content_version default values;
create function valequest_privado.renew_content_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    update public.content_version set version = gen_random_uuid();
    return null;
end;
$$;
revoke all on function valequest_privado.renew_content_version() from public, anon, authenticated;

alter table public.content_version enable row level security;
revoke all on public.content_version from public, anon, authenticated;

-- Everyone who plays or follows a player reads the content; writing needs "edit_content".
do $$
declare name text;
begin
    foreach name in array array['subjects', 'terms', 'content_sources', 'content_images', 'concepts', 'glossary_entries', 'help_sheets',
        'topics', 'topic_objectives', 'topic_help_sheets', 'topic_images', 'questions', 'question_options', 'question_items',
        'question_answers', 'question_help_sheets'] loop
        execute format('alter table public.%I enable row level security', name);
        execute format('revoke all on public.%I from public, anon, authenticated', name);
        execute format('create trigger %I after insert or update or delete or truncate on public.%I for each statement execute function valequest_privado.renew_content_version()',
            name || '_version', name);
    end loop;
    foreach name in array array['subjects', 'terms', 'content_sources', 'content_images', 'concepts', 'glossary_entries', 'help_sheets', 'topics', 'questions'] loop
        execute format('create trigger %I before update on public.%I for each row execute function valequest_privado.touch_record()', name || '_touch', name);
    end loop;
    -- One-row records are written straight to their table. Topics and questions have parts: they go through functions.
    foreach name in array array['subjects', 'terms', 'content_sources', 'content_images', 'concepts', 'glossary_entries', 'help_sheets', 'topics'] loop
        execute format('grant select, delete on public.%I to authenticated', name);
        execute format('create policy %I on public.%I for select to authenticated using ((select valequest_privado.has_permission(''view_progress'')))', name || '_read', name);
        execute format('create policy %I on public.%I for delete to authenticated using ((select valequest_privado.has_permission(''edit_content'')))', name || '_delete', name);
        continue when name = 'topics';
        execute format('create policy %I on public.%I for insert to authenticated with check ((select valequest_privado.has_permission(''edit_content'')))', name || '_create', name);
        execute format('create policy %I on public.%I for update to authenticated using ((select valequest_privado.has_permission(''edit_content''))) with check ((select valequest_privado.has_permission(''edit_content'')))',
            name || '_update', name);
    end loop;
end $$;
grant insert (id, name, position), update (name, position) on public.subjects to authenticated;
grant insert (id, subject_id, name, translation_language, position), update (name, translation_language, position) on public.terms to authenticated;
grant insert (id, term_id, title, scope, position), update (title, scope, position) on public.content_sources to authenticated;
grant insert (id, term_id, file, title, description, alt, translated_title, translated_description, position),
    update (file, title, description, alt, translated_title, translated_description, position) on public.content_images to authenticated;
grant insert (id, term_id, name, priority, image_id, translated_name, translated_definition, position),
    update (name, priority, image_id, translated_name, translated_definition, position) on public.concepts to authenticated;
grant insert (id, term_id, word, definition, translated_word, translated_definition, position),
    update (word, definition, translated_word, translated_definition, position) on public.glossary_entries to authenticated;
grant insert (id, term_id, title, label, html, translated_title, translated_label, translated_html, position),
    update (title, label, html, translated_title, translated_label, translated_html, position) on public.help_sheets to authenticated;

-- Pictures --------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-images', 'lesson-images', false, 524288, array['image/svg+xml', 'image/png', 'image/webp', 'image/jpeg']);
create policy lesson_images_read on storage.objects for select to authenticated
    using (bucket_id = 'lesson-images' and (select valequest_privado.has_permission('view_progress')));
create policy lesson_images_create on storage.objects for insert to authenticated
    with check (bucket_id = 'lesson-images' and (select valequest_privado.has_permission('edit_content')));

-- Read --------------------------------------------------------------------------------------------------------

-- Every row, in order, in the same shape as the offline copy (content/content.json).
create function valequest_privado.content_rows()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb := '{}'; rows jsonb; item record;
begin
    for item in select * from (values
        ('subjects', 'position, id'), ('terms', 'position, id'), ('content_sources', 'position, id'), ('content_images', 'position, id'),
        ('concepts', 'position, id'), ('glossary_entries', 'position, id'), ('help_sheets', 'position, id'), ('topics', 'position, id'),
        ('topic_objectives', 'topic_id, position'), ('topic_help_sheets', 'topic_id, position'), ('topic_images', 'topic_id, position'),
        ('questions', 'position, id'), ('question_options', 'question_id, position'), ('question_items', 'question_id, position'),
        ('question_answers', 'question_id, position'), ('question_help_sheets', 'question_id, position')) as t(name, sorting) loop
        execute format('select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(r) - ''created_at'' - ''updated_at'') order by %s), ''[]'') from public.%I r',
            item.sorting, item.name) into rows;
        result := result || jsonb_build_object(item.name, rows);
    end loop;
    return jsonb_build_object('schema', 1, 'version', (select version from public.content_version), 'tables', result);
end;
$$;

create function valequest_privado.read_content()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    if not valequest_privado.has_permission('view_progress') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
    return valequest_privado.content_rows();
end;
$$;
create function valequest_privado.read_content_version()
returns uuid language sql stable security definer set search_path = '' as $$
    select version from public.content_version where valequest_privado.has_permission('view_progress')
$$;

-- Write -------------------------------------------------------------------------------------------------------

create function valequest_privado.require_content_editor()
returns void language plpgsql stable set search_path = '' as $$
begin
    if not valequest_privado.has_permission('edit_content') then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
end;
$$;

-- Bosses and exams take questions from every published topic, so none can run out of them.
create function valequest_privado.require_exam_question(p_topic text)
returns void language plpgsql stable set search_path = '' as $$
begin
    if exists (select 1 from public.questions where topic_id = p_topic and status <> 'draft')
        and not exists (select 1 from public.questions where topic_id = p_topic and status = 'active' and in_exams) then
        raise exception 'El tema necesita al menos una pregunta publicada para jefes.' using errcode = '22023';
    end if;
end;
$$;

create function valequest_privado.save_topic(p_topic jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare saved public.topics%rowtype; entry public.topics%rowtype; topic_key text := p_topic->>'id';
begin
    perform valequest_privado.require_content_editor();
    entry := jsonb_populate_record(null::public.topics, p_topic);
    if topic_key is null then
        insert into public.topics (term_id, name, summary, explanation_html, example_html, mission_size,
            translated_name, translated_summary, translated_explanation_html, translated_example_html, position)
        values (entry.term_id, entry.name, entry.summary, entry.explanation_html, entry.example_html, entry.mission_size,
            entry.translated_name, entry.translated_summary, entry.translated_explanation_html, entry.translated_example_html, coalesce(entry.position, 0))
        returning * into saved;
        topic_key := saved.id;
    else
        select * into saved from public.topics where id = topic_key for update;
        if not found or saved.revision is distinct from entry.revision then
            raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
        end if;
        update public.topics set name = entry.name, summary = entry.summary, explanation_html = entry.explanation_html, example_html = entry.example_html,
            legacy_mission_size = case when entry.mission_size <> saved.mission_size then coalesce(saved.legacy_mission_size, saved.mission_size) else saved.legacy_mission_size end,
            mission_size = entry.mission_size, translated_name = entry.translated_name, translated_summary = entry.translated_summary,
            translated_explanation_html = entry.translated_explanation_html, translated_example_html = entry.translated_example_html,
            position = coalesce(entry.position, 0) where id = topic_key;
        delete from public.topic_objectives where topic_id = topic_key;
        delete from public.topic_help_sheets where topic_id = topic_key;
        delete from public.topic_images where topic_id = topic_key;
    end if;
    insert into public.topic_objectives (topic_id, position, text, translated_text)
        select topic_key, n, item->>'text', item->>'translated_text' from jsonb_array_elements(coalesce(p_topic->'objectives', '[]')) with ordinality as x(item, n);
    if not found then raise exception 'Escribe al menos un objetivo.' using errcode = '22023'; end if;
    insert into public.topic_help_sheets (topic_id, help_sheet_id, position)
        select topic_key, item, n from jsonb_array_elements_text(coalesce(p_topic->'help_sheets', '[]')) with ordinality as x(item, n);
    insert into public.topic_images (topic_id, image_id, position)
        select topic_key, item, n from jsonb_array_elements_text(coalesce(p_topic->'images', '[]')) with ordinality as x(item, n);
    if exists (select 1 from public.topic_help_sheets l join public.help_sheets h on h.id = l.help_sheet_id where l.topic_id = topic_key and h.term_id <> saved.term_id)
        or exists (select 1 from public.topic_images l join public.content_images i on i.id = l.image_id where l.topic_id = topic_key and i.term_id <> saved.term_id) then
        raise exception 'Las ayudas y las imágenes deben ser del mismo parcial.' using errcode = '22023';
    end if;
    return topic_key;
end;
$$;

-- What a saved game is checked against: with another key, old answers would no longer match.
create function valequest_privado.question_key(p_question text)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_array(q.topic_id, q.concept_id, q.type, q.true_false_answer, q.ignore_accents,
        (select jsonb_agg(jsonb_build_array(id, is_correct) order by id) from public.question_options where question_id = q.id),
        (select jsonb_agg(jsonb_build_array(id, option_id, correct_position) order by id) from public.question_items where question_id = q.id),
        (select jsonb_agg(distinct lower(btrim(text))) from public.question_answers where question_id = q.id))
    from public.questions q where q.id = p_question
$$;

create function valequest_privado.check_question(p_question text)
returns void language plpgsql stable set search_path = '' as $$
declare q public.questions%rowtype; term text; options integer; right_options integer; items integer; answers integer; problem text;
begin
    select * into q from public.questions where id = p_question;
    select term_id into term from public.topics where id = q.topic_id;
    select count(*), count(*) filter (where is_correct) into options, right_options from public.question_options where question_id = q.id;
    select count(*) into items from public.question_items where question_id = q.id;
    select count(*) into answers from public.question_answers where question_id = q.id;
    problem := case
        when (select term_id from public.concepts where id = q.concept_id) <> term or (select term_id from public.content_sources where id = q.source_id) <> term
            or (select term_id from public.content_images where id = q.image_id) <> term
            or exists (select 1 from public.question_help_sheets l join public.help_sheets h on h.id = l.help_sheet_id where l.question_id = q.id and h.term_id <> term)
            then 'Todo debe ser del mismo parcial.'
        when exists (select 1 from public.question_options where question_id = q.id group by lower(btrim(text)) having count(*) > 1)
            or exists (select 1 from public.question_items where question_id = q.id group by lower(btrim(text)) having count(*) > 1)
            then 'Hay opciones repetidas.'
        when q.type in ('single_choice', 'multiple_choice', 'match', 'classify') and options < 2 then 'Escribe al menos dos opciones.'
        when q.type in ('match', 'classify', 'order') and items < 2 then 'Escribe al menos dos elementos.'
        when q.type = 'single_choice' and right_options <> 1 then 'Marca una respuesta correcta.'
        when q.type = 'multiple_choice' and right_options < 1 then 'Marca las respuestas correctas.'
        when q.type = 'written' and answers < 1 then 'Escribe al menos una respuesta.'
        when q.type in ('match', 'classify') and exists (select 1 from public.question_items where question_id = q.id and option_id is null) then 'Asigna cada elemento.'
        when q.type = 'match' and (items <> options or (select count(distinct option_id) from public.question_items where question_id = q.id) <> items)
            then 'Cada pareja debe ser única.'
        when q.type = 'order' and (select max(correct_position) from public.question_items where question_id = q.id) is distinct from items then 'Revisa el orden.'
        -- Parts that belong to another type.
        when (q.type in ('true_false', 'written', 'order') and options > 0) or (q.type in ('single_choice', 'multiple_choice', 'true_false', 'written') and items > 0)
            or (q.type <> 'written' and answers > 0) or (q.type in ('match', 'classify') and right_options > 0) then 'Las respuestas no corresponden al tipo.'
    end;
    if problem is not null then raise exception '%', problem using errcode = '22023'; end if;
end;
$$;

-- Writes one question with its parts. `p_key` is the id to write; the row is created when it does not exist.
create function valequest_privado.write_question(p_key text, p_question jsonb, p_status text)
returns void language plpgsql set search_path = '' as $$
declare entry public.questions%rowtype := jsonb_populate_record(null::public.questions, p_question);
begin
    insert into public.questions (id, topic_id, concept_id, source_id, status, type, difficulty, level, instruction, context, statement, image_id,
        true_false_answer, ignore_accents, first_hint, second_hint, explanation, show_solution, in_exams, editor_note,
        translated_statement, translated_first_hint, translated_second_hint, translated_explanation, position)
    values (p_key, entry.topic_id, entry.concept_id, entry.source_id, p_status, entry.type, entry.difficulty, entry.level, entry.instruction, entry.context,
        entry.statement, entry.image_id, entry.true_false_answer, entry.ignore_accents, entry.first_hint, entry.second_hint, entry.explanation,
        coalesce(entry.show_solution, false), coalesce(entry.in_exams, true), entry.editor_note,
        entry.translated_statement, entry.translated_first_hint, entry.translated_second_hint, entry.translated_explanation, coalesce(entry.position, 0))
    on conflict (id) do update set topic_id = excluded.topic_id, concept_id = excluded.concept_id, source_id = excluded.source_id, status = excluded.status,
        type = excluded.type, difficulty = excluded.difficulty, level = excluded.level, instruction = excluded.instruction, context = excluded.context,
        statement = excluded.statement, image_id = excluded.image_id, true_false_answer = excluded.true_false_answer, ignore_accents = excluded.ignore_accents,
        first_hint = excluded.first_hint, second_hint = excluded.second_hint, explanation = excluded.explanation, show_solution = excluded.show_solution,
        in_exams = excluded.in_exams, editor_note = excluded.editor_note, translated_statement = excluded.translated_statement,
        translated_first_hint = excluded.translated_first_hint, translated_second_hint = excluded.translated_second_hint,
        translated_explanation = excluded.translated_explanation, position = excluded.position;
    delete from public.question_items where question_id = p_key;
    delete from public.question_options where question_id = p_key;
    delete from public.question_answers where question_id = p_key;
    delete from public.question_help_sheets where question_id = p_key;
    insert into public.question_options (question_id, id, position, text, translated_text, is_correct)
        select p_key, item->>'id', n, item->>'text', item->>'translated_text', coalesce((item->>'is_correct')::boolean, false)
        from jsonb_array_elements(coalesce(p_question->'options', '[]')) with ordinality as x(item, n);
    insert into public.question_items (question_id, id, position, text, option_id, correct_position)
        select p_key, item->>'id', n, item->>'text', item->>'option_id', (item->>'correct_position')::integer
        from jsonb_array_elements(coalesce(p_question->'items', '[]')) with ordinality as x(item, n);
    insert into public.question_answers (question_id, position, text, note)
        select p_key, n, item->>'text', item->>'note' from jsonb_array_elements(coalesce(p_question->'answers', '[]')) with ordinality as x(item, n);
    insert into public.question_help_sheets (question_id, help_sheet_id, position)
        select p_key, item, n from jsonb_array_elements_text(coalesce(p_question->'help_sheets', '[]')) with ordinality as x(item, n);
    perform valequest_privado.check_question(p_key);
end;
$$;

-- Returns the id the question ends up with: another one when a published answer key changed.
create function valequest_privado.save_question(p_question jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare saved public.questions%rowtype; question_key text := p_question->>'id'; status text := coalesce(p_question->>'status', 'draft');
    old_key jsonb; replaced boolean := false;
begin
    perform valequest_privado.require_content_editor();
    if status not in ('draft', 'active') then raise exception 'Estado desconocido.' using errcode = '22023'; end if;
    if question_key is null then
        question_key := gen_random_uuid()::text;
        perform valequest_privado.write_question(question_key, p_question, status);
    else
        select * into saved from public.questions where id = question_key for update;
        if not found or saved.revision is distinct from (p_question->>'revision')::bigint then
            raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
        end if;
        if saved.status <> 'draft' and status = 'draft' then raise exception 'Una pregunta publicada no vuelve a borrador.' using errcode = '22023'; end if;
        old_key := valequest_privado.question_key(question_key);
        begin
            perform valequest_privado.write_question(question_key, p_question, status);
            if saved.status <> 'draft' and valequest_privado.question_key(question_key) is distinct from old_key then
                raise exception 'key changed' using errcode = 'VQ003'; -- undoes the write above
            end if;
        exception when sqlstate 'VQ003' then replaced := true;
        end;
        if replaced then
            update public.questions set status = 'retired' where id = question_key;
            question_key := gen_random_uuid()::text;
            perform valequest_privado.write_question(question_key, p_question, status);
        end if;
        perform valequest_privado.require_exam_question(saved.topic_id);
    end if;
    perform valequest_privado.require_exam_question(p_question->>'topic_id');
    return question_key;
end;
$$;

-- A draft disappears; a published question is retired. Returns which one happened.
create function valequest_privado.delete_question(p_question text, p_revision bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare saved public.questions%rowtype;
begin
    perform valequest_privado.require_content_editor();
    select * into saved from public.questions where id = p_question for update;
    if not found or saved.revision is distinct from p_revision then
        raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
    end if;
    if saved.status = 'draft' then
        delete from public.questions where id = p_question;
        return 'deleted';
    end if;
    update public.questions set status = 'retired' where id = p_question;
    perform valequest_privado.require_exam_question(saved.topic_id);
    return 'retired';
end;
$$;

create function public.read_content() returns jsonb language sql stable security invoker set search_path = '' as
    $$ select valequest_privado.read_content() $$;
create function public.read_content_version() returns uuid language sql stable security invoker set search_path = '' as
    $$ select valequest_privado.read_content_version() $$;
create function public.save_topic(p_topic jsonb) returns text language sql security invoker set search_path = '' as
    $$ select valequest_privado.save_topic(p_topic) $$;
create function public.save_question(p_question jsonb) returns text language sql security invoker set search_path = '' as
    $$ select valequest_privado.save_question(p_question) $$;
create function public.delete_question(p_question text, p_revision bigint) returns text language sql security invoker set search_path = '' as
    $$ select valequest_privado.delete_question(p_question, p_revision) $$;

do $$
declare entry record;
begin
    for entry in select p.oid::regprocedure as signature, p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'valequest_privado') and p.proname in ('is_lesson_html', 'is_text', 'content_rows', 'read_content', 'read_content_version',
            'require_content_editor', 'require_exam_question', 'save_topic', 'question_key', 'check_question', 'write_question', 'save_question', 'delete_question') loop
        execute format('revoke all on function %s from public, anon, authenticated', entry.signature);
        -- The checks of a table run as whoever writes the row.
        if entry.name in ('is_lesson_html', 'is_text', 'read_content', 'read_content_version', 'save_topic', 'save_question', 'delete_question') then
            execute format('grant execute on function %s to authenticated', entry.signature);
        end if;
    end loop;
end $$;
