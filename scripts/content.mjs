// The offline copy of the content (content/) for the build, the checks and the tests.
// It is written by scripts/export-content.mjs from the database: do not edit it by hand.
import { readFileSync } from "node:fs";
import { buildContent, imageType } from "../src/models/content-model.mjs";

const folder = new URL("../content/", import.meta.url);
export const readContent = () => JSON.parse(readFileSync(new URL("content.json", folder), "utf8"));
export const readImage = file => readFileSync(new URL(`images/${file}`, folder));
export const imageSource = file => `data:${imageType(file)};base64,${readImage(file).toString("base64")}`;

let built;
export const gameContent = () => built ??= buildContent(readContent(), imageSource);
// A fresh copy of the only term of a subject, for tests that change it.
export const firstTerm = subject => structuredClone(gameContent().terms[gameContent().catalogue.subjects.find(({ id }) => id === subject).terms[0].id]);

// Each table after the ones it points to. The database answers them in another order.
const tableOrder = ["game_rules", "creatures", "creature_phases", "achievements", "subjects", "terms", "content_sources", "content_images", "concepts", "glossary_entries", "help_sheets", "topics", "topic_objectives",
  "topic_help_sheets", "topic_images", "questions", "question_options", "question_items", "question_answers", "question_help_sheets"];
function inOrder(tables) {
  const unknown = Object.keys(tables).filter(name => !tableOrder.includes(name));
  if (unknown.length) throw new Error(`Unknown content tables: ${unknown}`);
  return tableOrder.map(name => [name, tables[name] ?? []]);
}

// One row per line, so the history shows which question changed.
export const formatContent = ({ schema, version, tables }) => `{\n  "schema": ${schema},\n  "version": ${JSON.stringify(version)},\n  "tables": {\n${
  inOrder(tables).map(([name, rows]) => `    ${JSON.stringify(name)}: [\n${rows.map(row => `      ${JSON.stringify(row)}`).join(",\n")}\n    ]`).join(",\n")}\n  }\n}\n`;

// Fills empty content tables. Refuses when there is content: from then on it is edited in the application.
export function contentSql({ version, tables }) {
  if (!/^[0-9a-f-]{36}$/u.test(version)) throw new Error("Unexpected content version");
  const text = value => { const tag = "$content$"; if (value.includes(tag)) throw new Error("Unexpected tag in the content"); return tag + value + tag; };
  // Defaults only apply to columns that are not named, and a missing value would arrive as null.
  const defaults = { questions: { show_solution: false, in_exams: true } };
  return `begin;
do $$ begin if exists (select 1 from public.subjects) then raise exception 'The database already has content'; end if; end $$;
-- The migrations leave the first rules, creatures and achievements; the copy brings its own.
delete from public.achievements; delete from public.creatures; delete from public.game_rules;
${inOrder(tables).filter(([, rows]) => rows.length).map(([name, rows]) => {
    const columns = [...new Set(rows.flatMap(row => Object.keys(row)))].join(", ");
    const complete = defaults[name] ? rows.map(row => ({ ...defaults[name], ...row })) : rows;
    return `insert into public.${name} (${columns}) select ${columns} from jsonb_populate_recordset(null::public.${name}, ${text(JSON.stringify(complete))});`;
  }).join("\n")}
-- The private schema had another name before the migration 20261226090000, and the content is loaded before it.
do $$ declare item text; owner text := (select nspname from pg_namespace where nspname in ('private', 'valequest_privado'));
begin for item in select id from public.questions loop execute format('select %I.check_question($1)', owner) using item; end loop; end $$;
-- Same content, same version: devices with this copy download nothing.
update public.content_version set version = '${version}';
commit;
`;
}
