// Applies the pending migrations to dev and fails unless every one of them is really there.
// Chain it before anything that needs the new tables: node scripts/push-migrations.mjs && gh pr merge <n> -R chaosbattousai/ValeQuest-dev --merge
// Do not pipe it: a pipe hides its exit code. It never touches prod: that promotion goes by hand, in the order of documentacion/pendientes.md.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const attempts = 5;

// `run` receives the arguments of the Supabase CLI and gives back its JSON, or throws with what it printed.
export async function pushMigrations({ run, project, pause }) {
  const { projects } = await run(["projects", "list"]);
  const status = projects.find(({ ref }) => ref === project)?.status;
  if (status !== "ACTIVE_HEALTHY") throw new Error(`El proyecto ${project} no está activo: ${status ?? "no encontrado"}.`);

  await withRetries(() => run(["db", "push", `--remote=${project}`, "--yes"]), pause);
  const { migrations } = await withRetries(() => run(["migration", "list", `--remote=${project}`]), pause);
  if (!migrations.length) throw new Error("La lista de migraciones está vacía.");
  const pending = migrations.filter(({ local, remote }) => !local || local !== remote).map(({ local, remote }) => local || remote);
  if (pending.length) throw new Error(`Migraciones sin aplicar: ${pending.join(", ")}.`);
  return migrations.at(-1).remote;
}

// This network fails from time to time with DbConfigIpv6Error. Any other error is real.
async function withRetries(action, pause) {
  for (let attempt = 1; ; attempt++) {
    try { return await action(); }
    catch (error) {
      if (attempt === attempts || !error.message.includes("DbConfigIpv6Error")) throw error;
      await pause();
    }
  }
}

function supabase(args) {
  return new Promise((resolve, reject) => {
    // The arguments are fixed words and a project reference, so the shell that npx needs on Windows is safe.
    const child = spawn(["npx", "supabase", ...args, "--output-format", "json"].join(" "), { shell: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "", messages = "";
    child.stdout.on("data", data => { output += data; });
    child.stderr.on("data", data => { messages += data; });
    child.on("error", reject);
    child.on("close", code => {
      if (code !== 0) return reject(new Error(`supabase ${args.join(" ")}: ${messages}${output}`));
      try { resolve(JSON.parse(output)); }
      catch { reject(new Error(`supabase ${args.join(" ")}: respuesta ilegible: ${output}`)); }
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { dev } = JSON.parse(readFileSync(new URL("../src/config/environments.json", import.meta.url), "utf8"));
  const project = new URL(dev.url).hostname.split(".")[0];
  try {
    const last = await pushMigrations({ run: supabase, project, pause: () => new Promise(done => setTimeout(done, 5000)) });
    console.log(`dev al día: ${last}.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
