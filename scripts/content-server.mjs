// What the content scripts share: which project they work on and how they reach it.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const environments = JSON.parse(readFileSync(new URL("../src/config/environments.json", import.meta.url), "utf8"));

export function chosenProject() {
  const environment = process.argv.find(value => value.startsWith("--environment="))?.split("=")[1];
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!Object.hasOwn(environments, environment ?? "") || !key?.startsWith("eyJ")) {
    throw new Error("Usage: SUPABASE_SECRET_KEY=<service_role JWT> node <script> --environment=dev|prod");
  }
  const { url } = environments[environment];
  return { environment, url, ref: new URL(url).hostname.split(".")[0], headers: { apikey: key, Authorization: `Bearer ${key}` } };
}

// Runs SQL through the Supabase CLI and gives its rows. The statement goes in a file: it can be long.
export function runSql({ ref }, sql, { write = false } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "valequest-")), file = join(folder, "query.sql");
  try {
    writeFileSync(file, sql);
    const { status, stdout, stderr } = spawnSync(`npx supabase db query --remote=${ref} ${write ? "--yes" : "--read-only"} --output json -f "${file}"`,
      { shell: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (status !== 0) throw new Error(`The query failed: ${stderr.trim().slice(-600)}`);
    return stdout.trim() ? JSON.parse(stdout) : [];
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

// A few requests at a time.
export async function eachInGroups(list, work, size = 6) {
  for (let i = 0; i < list.length; i += size) await Promise.all(list.slice(i, i + size).map(work));
}
