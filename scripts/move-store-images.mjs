// One time per environment, after the migration 20261226090000: copies the pictures of the store to the bucket "store-images".
// Usage: SUPABASE_SECRET_KEY=<service_role> node scripts/move-store-images.mjs --environment=dev|prod [--remove-old]
// `--remove-old` empties and deletes the old bucket, only when every picture is already in the new one.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const environment = process.argv.find(option => option.startsWith("--environment="))?.split("=")[1];
const environments = JSON.parse(readFileSync(new URL("../src/config/environments.json", import.meta.url)));
assert.ok(environment && Object.hasOwn(environments, environment), "Elige --environment=dev o --environment=prod.");
const key = process.env.SUPABASE_SECRET_KEY;
assert.ok(key, "Falta SUPABASE_SECRET_KEY.");
const oldBucket = "valequest-tienda", newBucket = "store-images";

async function storage(method, path, body) {
  const response = await fetch(`${environments[environment].url}/storage/v1/${path}`, { method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${data?.message ?? ""}`);
  return data;
}
// Every picture of a bucket with its size; a folder has no id.
async function picturesOf(bucket, prefix = "") {
  const found = new Map(), limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const page = await storage("POST", `object/list/${bucket}`, { prefix, limit, offset, sortBy: { column: "name", order: "asc" } });
    for (const { id, name, metadata } of page) {
      const path = prefix ? `${prefix}/${name}` : name;
      if (id) found.set(path, metadata?.size);
      else for (const [inner, size] of await picturesOf(bucket, path)) found.set(inner, size);
    }
    if (page.length < limit) return found;
  }
}

const wanted = await picturesOf(oldBucket), ready = await picturesOf(newBucket);
const missing = [...wanted].filter(([path, size]) => ready.get(path) !== size).map(([path]) => path);
for (let i = 0; i < missing.length; i += 8) {
  await Promise.all(missing.slice(i, i + 8).map(path => storage("POST", "object/copy", { bucketId: oldBucket, sourceKey: path, destinationBucket: newBucket, destinationKey: path })));
}
const copied = await picturesOf(newBucket);
assert.deepEqual([...wanted].filter(([path, size]) => copied.get(path) !== size), [], "Faltan imágenes por copiar.");
console.log(`${environment}: ${copied.size} imágenes en ${newBucket} (${missing.length} copiadas ahora).`);
if (process.argv.includes("--remove-old")) {
  await storage("POST", `bucket/${oldBucket}/empty`);
  // The server empties it in the background: the bucket can be deleted a few seconds later.
  for (let attempt = 1; ; attempt++) {
    try { await storage("DELETE", `bucket/${oldBucket}`); break; }
    catch (error) {
      if (attempt === 10 || !/not empty/.test(error.message)) throw error;
      await new Promise(done => setTimeout(done, 3000));
    }
  }
  console.log(`${environment}: ${oldBucket} eliminado.`);
}
