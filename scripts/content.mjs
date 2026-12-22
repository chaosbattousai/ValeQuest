// The offline copy of the content (content/) for the build, the checks and the tests.
// It is written by scripts/export-content.mjs from the database: do not edit it by hand.
import { readFileSync } from "node:fs";
import { buildContent, imageType } from "../juego/content-model.mjs";

const folder = new URL("../content/", import.meta.url);
export const readContent = () => JSON.parse(readFileSync(new URL("content.json", folder), "utf8"));
export const readImage = file => readFileSync(new URL(`images/${file}`, folder));
export const imageSource = file => `data:${imageType(file)};base64,${readImage(file).toString("base64")}`;

let built;
export const gameContent = () => built ??= buildContent(readContent(), imageSource);
// A fresh copy of the only term of a subject, for tests that change it.
export const firstTerm = subject => structuredClone(gameContent().capitulos[gameContent().catalogo.materias.find(({ id }) => id === subject).capitulos[0].id]);

// One row per line, so the history shows which question changed.
export const formatContent = ({ schema, version, tables }) => `{\n  "schema": ${schema},\n  "version": ${JSON.stringify(version)},\n  "tables": {\n${
  Object.entries(tables).map(([name, rows]) => `    ${JSON.stringify(name)}: [\n${rows.map(row => `      ${JSON.stringify(row)}`).join(",\n")}\n    ]`).join(",\n")}\n  }\n}\n`;

// Fills empty content tables. Refuses when there is content: from then on it is edited in the application.
export function contentSql({ tables }) {
  const text = value => { const tag = "$content$"; if (value.includes(tag)) throw new Error("Unexpected tag in the content"); return tag + value + tag; };
  // Defaults only apply to columns that are not named, and a missing value would arrive as null.
  const defaults = { questions: { show_solution: false, in_exams: true } };
  return `begin;
do $$ begin if exists (select 1 from public.subjects) then raise exception 'The database already has content'; end if; end $$;
${Object.entries(tables).filter(([, rows]) => rows.length).map(([name, rows]) => {
    const columns = [...new Set(rows.flatMap(row => Object.keys(row)))].join(", ");
    const complete = defaults[name] ? rows.map(row => ({ ...defaults[name], ...row })) : rows;
    return `insert into public.${name} (${columns}) select ${columns} from jsonb_populate_recordset(null::public.${name}, ${text(JSON.stringify(complete))});`;
  }).join("\n")}
do $$ declare item text; begin for item in select id from public.questions loop perform valequest_privado.check_question(item); end loop; end $$;
commit;
`;
}
