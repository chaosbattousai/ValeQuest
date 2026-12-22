-- What used to be written in the code of the game: rules and rewards, creatures, achievements and how each subject looks.
-- It travels with the study content (same version, same offline copy) and is edited with "edit_content".
--
-- Fights and missions keep the rules they were played with (the game writes them in each attempt), so changing a rule
-- never takes away something already won.

-- One row: it can be read and changed, but not created or deleted. The game cannot work without rules.
create table public.game_rules (
    id text primary key default 'rules' check (id = 'rules'),
    -- Rewards, in copper.
    mission_reward integer not null check (mission_reward between 1 and 10000),
    daily_review_reward integer not null check (daily_review_reward between 1 and 10000),
    boss_reward integer not null check (boss_reward between 1 and 10000),
    final_boss_reward integer not null check (final_boss_reward between 1 and 10000),
    -- Part of the boss reward that beating every topic separately pays.
    chosen_topics_percent integer not null check (chosen_topics_percent between 1 and 100),
    -- Boss fights.
    win_percent integer not null check (win_percent between 50 and 100),
    two_star_percent integer not null check (two_star_percent <= 100),
    three_star_percent integer not null check (three_star_percent <= 100),
    topic_percent integer not null check (topic_percent between 1 and 100),
    questions_per_topic integer not null check (questions_per_topic between 1 and 10),
    max_questions integer not null check (max_questions between 10 and 200),
    max_reinforcements integer not null check (max_reinforcements >= 0),
    -- Missions and topics.
    mission_pass_percent integer not null check (mission_pass_percent between 50 and 100),
    topic_one_star_percent integer not null check (topic_one_star_percent >= 1),
    topic_two_star_percent integer not null,
    topic_three_star_percent integer not null check (topic_three_star_percent <= 100),
    xp_per_level integer not null check (xp_per_level between 10 and 10000 and xp_per_level % 10 = 0),
    mastery_percent integer not null check (mastery_percent <= 100),
    priority_percent integer not null check (priority_percent >= 1),
    review_after_days integer not null check (review_after_days between 1 and 365),
    retry_after_hours integer not null check (retry_after_hours between 0 and 720),
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (win_percent <= two_star_percent and two_star_percent <= three_star_percent),
    check (topic_one_star_percent <= topic_two_star_percent and topic_two_star_percent <= topic_three_star_percent),
    check (priority_percent <= mastery_percent),
    check (max_reinforcements < max_questions)
);
insert into public.game_rules (mission_reward, daily_review_reward, boss_reward, final_boss_reward, chosen_topics_percent,
    win_percent, two_star_percent, three_star_percent, topic_percent, questions_per_topic, max_questions, max_reinforcements,
    mission_pass_percent, topic_one_star_percent, topic_two_star_percent, topic_three_star_percent, xp_per_level,
    mastery_percent, priority_percent, review_after_days, retry_after_hours)
values (30, 50, 100, 150, 80, 80, 90, 95, 80, 3, 60, 6, 80, 70, 85, 100, 100, 80, 60, 7, 24);

-- The kind says which drawings and which fight it uses: a golem closes a term, a dragon closes the subject.
create table public.creatures (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    kind text not null check (kind in ('golem', 'dragon')),
    name text not null unique check (valequest_privado.is_text(name, 60)),
    short_name text not null check (valequest_privado.is_text(short_name, 30)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create table public.creature_phases (
    creature_id text not null references public.creatures(id) on delete cascade,
    position integer not null check (position > 0),
    text text not null check (valequest_privado.is_text(text, 80)),
    primary key (creature_id, position)
);
insert into public.creatures (id, kind, name, short_name, position) values ('golem', 'golem', 'Gólem Ancestral', 'Gólem', 1), ('dragon', 'dragon', 'Dragón Examen', 'Dragón', 2);
insert into public.creature_phases values ('golem', 1, 'Romper la armadura'), ('golem', 2, 'Encontrar sus debilidades'), ('golem', 3, 'Destruir el núcleo');

-- The metric is what the game counts; the goal, how many are needed. Yes-or-no metrics have goal 1.
create table public.achievements (
    id text primary key default gen_random_uuid()::text check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    metric text not null check (metric in ('correct_answers', 'exams_finished', 'reviews_passed', 'items_bought',
        'subject_passed', 'final_boss_faced', 'final_boss_beaten', 'final_boss_bank_seen',
        'term_passed', 'boss_faced', 'boss_beaten', 'topic_passed')),
    goal integer not null default 1 check (goal between 1 and 100000),
    icon text not null check (icon in ('star', 'laurel', 'trophy', 'book', 'coin', 'castle', 'dragon', 'shield', 'flag')),
    name text not null check (valequest_privado.is_text(name, 80)),
    requirement text not null check (valequest_privado.is_text(requirement, 160)),
    position integer not null default 0,
    revision bigint not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (metric, goal),
    check (goal = 1 or metric in ('correct_answers', 'exams_finished', 'reviews_passed', 'items_bought', 'final_boss_faced'))
);
insert into public.achievements (id, metric, goal, icon, name, requirement, position) values
    ('primer-acierto', 'correct_answers', 1, 'star', 'Primera respuesta acertada', 'Resuelve tu primera pregunta.', 1),
    ('diez-aciertos', 'correct_answers', 10, 'laurel', 'Diez preguntas distintas resueltas', 'Acierta diez preguntas diferentes.', 2),
    ('primer-simulacro', 'exams_finished', 1, 'trophy', 'Primer simulacro terminado', 'Completa un simulacro de principio a fin.', 3),
    ('cien-aciertos', 'correct_answers', 100, 'star', 'Cien preguntas distintas resueltas', 'Acierta cien preguntas diferentes.', 4),
    ('primer-repaso', 'reviews_passed', 1, 'book', 'Memoria de aventurera', 'Supera un repaso espaciado.', 5),
    ('primera-compra', 'items_bought', 1, 'coin', 'Primera compra en Haru', 'Compra un accesorio en la tienda.', 6),
    ('mundo', 'subject_passed', 1, 'castle', 'Mundo superado', 'Supera todas las misiones del mundo.', 7),
    ('enfrentar-dragon', 'final_boss_faced', 1, 'dragon', 'Cara a cara con el Dragón', 'Inicia un desafío contra el Dragón Examen.', 8),
    ('vencer-dragon', 'final_boss_beaten', 1, 'trophy', 'Dragón superado', 'Vence al Dragón Examen.', 9),
    ('dragon-veces-3', 'final_boss_faced', 3, 'dragon', 'Aprendiz de dragones', 'Enfrenta al Dragón 3 veces.', 10),
    ('dragon-veces-10', 'final_boss_faced', 10, 'trophy', 'Cazadora de dragones', 'Enfrenta al Dragón 10 veces.', 11),
    ('dragon-banco', 'final_boss_bank_seen', 1, 'book', 'Memoria de dragón', 'Ve todas las preguntas del banco del Dragón.', 12),
    ('parcial', 'term_passed', 1, 'castle', 'Parcial completado', 'Supera todas sus misiones.', 13),
    ('enfrentar-jefe', 'boss_faced', 1, 'shield', 'Cara a cara con el jefe', 'Inicia el combate del parcial.', 14),
    ('vencer-jefe', 'boss_beaten', 1, 'trophy', 'Jefe del parcial vencido', 'Termina un combate con victoria.', 15),
    ('mision', 'topic_passed', 1, 'flag', 'Misión superada', 'Supera la misión.', 16);

-- How a subject looks at the start, and who waits at the end of it and of each term.
alter table public.subjects
    add column motto text check (valequest_privado.is_text(motto, 60)),
    add column icon text not null default 'castle' check (icon in ('castle', 'book', 'globe', 'flask')),
    add column scene text not null default 'path' check (scene in ('path', 'library', 'refuge', 'valley')),
    -- Point of the scene in the middle of the card, and its size; without size it covers the card.
    add column scene_x integer not null default 50 check (scene_x between 0 and 100),
    add column scene_y integer not null default 38 check (scene_y between 0 and 100),
    add column scene_zoom integer check (scene_zoom between 100 and 400),
    add column final_boss_id text references public.creatures(id) on delete restrict;
alter table public.terms add column boss_id text references public.creatures(id) on delete restrict;
create index subjects_by_final_boss on public.subjects (final_boss_id);
create index terms_by_boss on public.terms (boss_id);
-- Subjects that already exist where this runs; an empty database gets them from content/.
update public.subjects s set motto = v.motto, icon = v.icon, scene = v.scene, scene_x = v.x, scene_y = v.y, scene_zoom = v.zoom
    from (values ('sociales', 'Historia y sociedad', 'castle', 'path', 50, 38, null::integer), ('lenguaje', 'Palabras y lecturas', 'book', 'library', 50, 55, null),
        ('ingles', 'Un idioma, muchos lugares', 'globe', 'refuge', 96, 22, 230), ('science', 'Ciencia en acción', 'flask', 'valley', 82, 72, 260)) as v(id, motto, icon, scene, x, y, zoom)
    where s.id = v.id;
update public.subjects set final_boss_id = 'dragon';
update public.terms set boss_id = 'golem';
alter table public.subjects alter column final_boss_id set not null;
alter table public.terms alter column boss_id set not null;

create function valequest_privado.check_creature_kind()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    creature_key text := coalesce(to_jsonb(new)->>'boss_id', to_jsonb(new)->>'final_boss_id');
    expected text := case tg_table_name when 'terms' then 'golem' else 'dragon' end;
begin
    if exists (select 1 from public.creatures where id = creature_key and kind <> expected) then
        raise exception 'Ese jefe no corresponde.' using errcode = '22023';
    end if;
    return new;
end;
$$;
create trigger subjects_creature before insert or update on public.subjects for each row execute function valequest_privado.check_creature_kind();
create trigger terms_creature before insert or update on public.terms for each row execute function valequest_privado.check_creature_kind();
grant insert (motto, icon, scene, scene_x, scene_y, scene_zoom, final_boss_id), update (motto, icon, scene, scene_x, scene_y, scene_zoom, final_boss_id) on public.subjects to authenticated;
grant insert (boss_id), update (boss_id) on public.terms to authenticated;

do $$
declare name text;
begin
    foreach name in array array['game_rules', 'creatures', 'creature_phases', 'achievements'] loop
        execute format('alter table public.%I enable row level security', name);
        execute format('revoke all on public.%I from public, anon, authenticated', name);
        execute format('create trigger %I after insert or update or delete or truncate on public.%I for each statement execute function valequest_privado.renew_content_version()',
            name || '_version', name);
        continue when name = 'creature_phases'; -- only reached through its creature
        execute format('create trigger %I before update on public.%I for each row execute function valequest_privado.touch_record()', name || '_touch', name);
        execute format('grant select on public.%I to authenticated', name);
        execute format('create policy %I on public.%I for select to authenticated using ((select valequest_privado.has_permission(''view_progress'')))', name || '_read', name);
    end loop;
    foreach name in array array['creatures', 'achievements'] loop
        execute format('grant delete on public.%I to authenticated', name);
        execute format('create policy %I on public.%I for delete to authenticated using ((select valequest_privado.has_permission(''edit_content'')))', name || '_delete', name);
    end loop;
    foreach name in array array['game_rules', 'achievements'] loop
        execute format('create policy %I on public.%I for update to authenticated using ((select valequest_privado.has_permission(''edit_content''))) with check ((select valequest_privado.has_permission(''edit_content'')))',
            name || '_update', name);
    end loop;
end $$;
create policy achievements_create on public.achievements for insert to authenticated with check ((select valequest_privado.has_permission('edit_content')));
grant insert (id, metric, goal, icon, name, requirement, position), update (metric, goal, icon, name, requirement, position) on public.achievements to authenticated;
grant update (mission_reward, daily_review_reward, boss_reward, final_boss_reward, chosen_topics_percent, win_percent, two_star_percent, three_star_percent,
    topic_percent, questions_per_topic, max_questions, max_reinforcements, mission_pass_percent, topic_one_star_percent, topic_two_star_percent,
    topic_three_star_percent, xp_per_level, mastery_percent, priority_percent, review_after_days, retry_after_hours) on public.game_rules to authenticated;

-- A creature is saved with its phases. The kind stays: terms and subjects already count on it.
create function valequest_privado.save_creature(p_creature jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare saved public.creatures%rowtype; entry public.creatures%rowtype := jsonb_populate_record(null::public.creatures, p_creature); creature_key text := p_creature->>'id';
begin
    perform valequest_privado.require_content_editor();
    if creature_key is null then
        insert into public.creatures (kind, name, short_name, position) values (entry.kind, entry.name, entry.short_name, coalesce(entry.position, 0)) returning * into saved;
        creature_key := saved.id;
    else
        select * into saved from public.creatures where id = creature_key for update;
        if not found or saved.revision is distinct from entry.revision then
            raise exception 'Hay cambios de otro editor. Pulsa Actualizar.' using errcode = 'VQ002';
        end if;
        if entry.kind is distinct from saved.kind then raise exception 'El tipo no se puede cambiar.' using errcode = '22023'; end if;
        update public.creatures set name = entry.name, short_name = entry.short_name, position = coalesce(entry.position, 0) where id = creature_key;
        delete from public.creature_phases where creature_id = creature_key;
    end if;
    insert into public.creature_phases (creature_id, position, text)
        select creature_key, n, item->>'text' from jsonb_array_elements(coalesce(p_creature->'phases', '[]')) with ordinality as x(item, n);
    if not found and saved.kind = 'golem' then raise exception 'Escribe al menos una fase.' using errcode = '22023'; end if;
    return creature_key;
end;
$$;
create function public.save_creature(p_creature jsonb) returns text language sql security invoker set search_path = '' as
    $$ select valequest_privado.save_creature(p_creature) $$;
revoke all on function valequest_privado.save_creature(jsonb), public.save_creature(jsonb), valequest_privado.check_creature_kind() from public, anon, authenticated;
grant execute on function valequest_privado.save_creature(jsonb), public.save_creature(jsonb) to authenticated;

-- Schema 2: games from before these tables ignore it and keep the copy they carry.
create or replace function valequest_privado.content_rows()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb := '{}'; rows jsonb; item record;
begin
    for item in select * from (values
        ('game_rules', 'id'), ('creatures', 'position, id'), ('creature_phases', 'creature_id, position'), ('achievements', 'position, id'),
        ('subjects', 'position, id'), ('terms', 'position, id'), ('content_sources', 'position, id'), ('content_images', 'position, id'),
        ('concepts', 'position, id'), ('glossary_entries', 'position, id'), ('help_sheets', 'position, id'), ('topics', 'position, id'),
        ('topic_objectives', 'topic_id, position'), ('topic_help_sheets', 'topic_id, position'), ('topic_images', 'topic_id, position'),
        ('questions', 'position, id'), ('question_options', 'question_id, position'), ('question_items', 'question_id, position'),
        ('question_answers', 'question_id, position'), ('question_help_sheets', 'question_id, position')) as t(name, sorting) loop
        execute format('select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(r) - ''created_at'' - ''updated_at'') order by %s), ''[]'') from public.%I r',
            item.sorting, item.name) into rows;
        result := result || jsonb_build_object(item.name, rows);
    end loop;
    return jsonb_build_object('schema', 2, 'version', (select version from public.content_version), 'tables', result);
end;
$$;
