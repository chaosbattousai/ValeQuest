// In-memory PostgreSQL with the real migrations and the parts of Supabase they need.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";

const migrationsUrl = new URL("../../supabase/migrations/", import.meta.url);

export const ids = {
  profile: "11000000-0000-0000-0000-000000000001",
  otherProfile: "11000000-0000-0000-0000-000000000002",
  player: "01000000-0000-0000-0000-000000000001",
  adult: "01000000-0000-0000-0000-000000000002",
  readerAdult: "01000000-0000-0000-0000-000000000003",
  stranger: "01000000-0000-0000-0000-000000000004"
};

// `beforeMigration(name, db)` runs before each file, to seed data an older version would have left.
// Without it, the migrated database is built once per file and copied: running every migration takes seconds.
let migrated;
export async function createTestDatabase(beforeMigration) {
  if (beforeMigration) return migrate(beforeMigration);
  migrated ??= migrate(async () => {}).then(async db => { const copy = await db.dumpDataDir("none"); await db.close(); return copy; });
  return PGlite.create({ extensions: { pgcrypto }, loadDataDir: await migrated });
}
async function migrate(beforeMigration) {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema extensions; create schema auth; create schema storage;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid, bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated; grant select, insert on storage.objects to authenticated;`);
  for (const name of readdirSync(migrationsUrl).sort()) {
    await beforeMigration(name, db);
    await db.exec(readFileSync(new URL(name, migrationsUrl), "utf8"));
  }
  return db;
}

const seedUsers = `insert into auth.users values ('${ids.player}', 'player@example.invalid', now()), ('${ids.adult}', 'adult@example.invalid', now()),
  ('${ids.readerAdult}', 'reader@example.invalid', now()), ('${ids.stranger}', 'stranger@example.invalid', now());
  insert into public.valequest_perfiles (id) values ('${ids.profile}'), ('${ids.otherProfile}');`;
async function seedGames(db, game) {
  for (const profile of [ids.profile, ids.otherProfile]) {
    await db.query("insert into public.valequest_partidas (perfil_id, datos) values ($1, $2)", [profile, game]);
  }
}
const emptyGame = '{"version":2,"xpIds":[]}';

// Accounts as they were before roles existed, to test the migrations over existing data.
export async function seedLegacyAccounts(db, game = emptyGame) {
  await db.exec(`${seedUsers}
    insert into public.valequest_accesos values ('${ids.profile}', '${ids.player}', 'jugadora', false),
      ('${ids.profile}', '${ids.adult}', 'adulto', true), ('${ids.profile}', '${ids.readerAdult}', 'adulto', false),
      ('${ids.otherProfile}', '${ids.stranger}', 'adulto', true);`);
  await seedGames(db, game);
}

export async function seedAccounts(db, game = emptyGame) {
  await db.exec(`${seedUsers}
    insert into public.accounts (user_id, display_name, role_id) values ('${ids.player}', 'Vale', 'player'),
      ('${ids.adult}', 'Ana', 'administrator'), ('${ids.readerAdult}', 'Leo', 'adult'), ('${ids.stranger}', 'Eva', 'administrator');
    insert into public.account_profiles (user_id, profile_id, is_player) values ('${ids.player}', '${ids.profile}', true),
      ('${ids.adult}', '${ids.profile}', false), ('${ids.readerAdult}', '${ids.profile}', false), ('${ids.stranger}', '${ids.otherProfile}', false);
    insert into valequest_privado.alias_jugadora (perfil_id, alias) values ('${ids.profile}', 'vale');`);
  await seedGames(db, game);
}

export const signIn = (db, userId) => db.exec(`reset role; set role authenticated;
  set request.jwt.claims = '{"sub":"${userId}","role":"authenticated"}';`);
export const signOut = db => db.exec("reset role; reset request.jwt.claims;");
export const signInAsServer = db => db.exec("reset role; reset request.jwt.claims; set role service_role;");
