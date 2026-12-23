// Writes the content of a project's database to content/, the copy the build embeds to play without connection.
// Usage: SUPABASE_SECRET_KEY=<service_role JWT> node scripts/export-content.mjs --environment=dev|prod
import { existsSync, writeFileSync } from "node:fs";
import { isContent } from "../src/models/content-model.mjs";
import { formatContent } from "./content.mjs";
import { chosenProject, eachInGroups, runSql } from "./content-server.mjs";

const project = chosenProject();
const answer = runSql(project, "select valequest_privado.content_rows() as content");
const content = (answer.rows ?? answer)[0]?.content;
if (!isContent(content)) throw new Error("The database has no content.");
const files = [...new Set(content.tables.content_images.map(image => image.file))];
const target = file => new URL(`../content/images/${file}`, import.meta.url);
await eachInGroups(files.filter(file => !existsSync(target(file))), async file => {
  const response = await fetch(`${project.url}/storage/v1/object/lesson-images/${file}`, { headers: project.headers, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  writeFileSync(target(file), Buffer.from(await response.arrayBuffer()));
});
writeFileSync(new URL("../content/content.json", import.meta.url), formatContent(content));
console.log(`${project.environment}: ${content.tables.questions.length} questions exported.`);
