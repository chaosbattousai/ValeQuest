// Fills the empty content tables of a project with content/ and uploads the pictures. Refuses when there is content.
// Usage: SUPABASE_SECRET_KEY=<service_role JWT> node scripts/load-content.mjs --environment=dev|prod
import { imageType } from "../src/models/content-model.mjs";
import { contentSql, readContent, readImage } from "./content.mjs";
import { chosenProject, eachInGroups, runSql } from "./content-server.mjs";

const project = chosenProject();
const content = readContent();
const files = [...new Set(content.tables.content_images.map(image => image.file))];
// Pictures first: once the rows are there, the game asks for them.
await eachInGroups(files, async file => {
  const response = await fetch(`${project.url}/storage/v1/object/lesson-images/${file}`, { method: "POST",
    headers: { ...project.headers, "Content-Type": imageType(file), "x-upsert": "true" }, body: readImage(file), signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
});
runSql(project, contentSql(content), { write: true });
console.log(`${project.environment}: ${content.tables.questions.length} questions and ${files.length} pictures loaded.`);
