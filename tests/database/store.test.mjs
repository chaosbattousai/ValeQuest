import test from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase, ids, seedAccounts, signIn, signOut } from "./test_database.mjs";

const denied = { code: "42501" }, invalid = { code: "22023" }, stale = { code: "VQ002" }, outOfRange = { code: "23514" };
const call = async (db, name, ...args) => (await db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as result`, args)).rows[0].result;
const open = async game => { const db = await createTestDatabase(); await seedAccounts(db, game); await signIn(db, ids.adult); return db; };
const read = db => call(db, "read_store");
const hat = { slot_id: "head", name: "Gorra", price: 50, for_sale: true, kind: "simple", icon: "items/a.png", layers: [] };
const subject = "insert into public.subjects (id, name, final_boss_id) values ('sociales', 'Sociales', 'dragon')";

test("the old store arrives whole: prices, drawings, fits and the medals of each subject", async () => {
  const db = await createTestDatabase(async (name, db) => {
    if (!name.startsWith("20261224")) return;
    await db.exec(`${subject};
      insert into public.valequest_catalogo_tienda values ('hat', ' Gorra ', 'cabeza', 50, 'h.png', 'h.png', true), ('bag', 'Bolso', 'mochila', 60, 'b.png', 'b.png', true),
        ('glow', 'Aura', 'aura', 70, 'g.png', 'g.png', true), ('medals-social-studies', 'Medalla', 'medalla', 9, 'm.png', 'm.png', false),
        ('medals-math', 'Otra', 'medalla', 9, 'n.png', 'n.png', false), ('medals-boss-victory', 'Jefe', 'medalla', 9, 'j.png', 'j.png', false);
      insert into public.valequest_precios_tienda values ('hat', 75);
      insert into public.valequest_render_accesorio values ('hat', 'simple', '{"front":"h.png"}', '{}'), ('bag', 'bolso', '{"body":"body.png"}', '{"bolso":{"color":"#111111","borde":"#222222","hebilla":{"color":"#333333"}}}'),
        ('glow', 'aura', '{"base":"base.png","particulas":["p1.png","p2.png"]}', '{}');
      insert into public.valequest_render_ajustes (clave, valores) values ('acc:bag', '{"x":4,"bolso":{"color":"#444444","hombro":[1,2]}}'), ('cat:alas|haru|sleep', '{"oculto":false,"alas":{"izquierda":{"x":5}}}'),
        ('acc:hat|loki|idle', '{"escala":1.5,"grip":[7,8],"capas":{"front":{"visible":false,"z":3}}}'), ('acc:gone', '{"x":1}');`);
  });
  await seedAccounts(db); await signIn(db, ids.player);
  const { items, fits, slots } = await read(db), item = id => items.find(entry => entry.id === id);
  assert.equal(slots.length, 7);
  assert.deepEqual([item("hat").name, item("hat").price, item("hat").layers], ["Gorra", 75, []]);
  assert.deepEqual(item("glow").layers, [{ role: "base", image: "base.png" }, { role: "particle", image: "p1.png" }, { role: "particle", image: "p2.png" }]);
  assert.deepEqual(["medals-social-studies", "medals-math", "medals-boss-victory"].map(id => [item(id).earned_by, item(id).subject_id, item(id).number_x]),
    [["term_passed", "sociales", 130], [undefined, undefined, 131], ["boss_beaten", undefined, 125]]);
  const plain = fits.map(({ id, revision, ...fit }) => fit).sort((a, b) => (a.item_id ?? "") < (b.item_id ?? "") ? -1 : 1);
  assert.deepEqual(plain, [{ slot_id: "wings", pet: "haru", pose: "sleep", hidden: false, left_wing_x: 5, layers: [] },
    { item_id: "bag", x: 4, shoulder_x: 1, shoulder_y: 2, strap_color: "#444444", strap_edge_color: "#222222", buckle_color: "#333333", layers: [] },
    { item_id: "hat", pet: "loki", pose: "idle", scale: 1.5, pivot_x: 7, pivot_y: 8, layers: [{ role: "front", visible: false, depth: 3 }] }]);
  await db.close();
});

test("a store with items waits for the study content", async () => {
  await assert.rejects(createTestDatabase(async (name, db) => {
    if (name.startsWith("20261224")) await db.exec("insert into public.valequest_catalogo_tienda values ('hat', 'Gorra', 'cabeza', 50, 'h.png', 'h.png', true)");
  }), /Load the study content first/u);
});

test("an item is created, read, edited and deleted, with the pictures its drawing needs", async () => {
  const db = await open(), get = async id => (await read(db)).items.find(item => item.id === id);
  const id = await call(db, "save_store_item", hat);
  assert.deepEqual((({ name, price, revision }) => [name, price, revision])(await get(id)), ["Gorra", 50, 1]);
  const wings = { ...hat, id, revision: 1, slot_id: "wings", kind: "wings", layers: [{ role: "right", image: "r.png" }, { role: "left", image: "l.png" }] };
  assert.equal(await call(db, "save_store_item", wings), id);
  assert.deepEqual((await get(id)).layers.map(({ role }) => role), ["left", "right"]);
  await assert.rejects(call(db, "save_store_item", wings), stale);
  for (const layers of [[], [{ role: "left", image: "l.png" }], [...wings.layers, { role: "body", image: "b.png" }]]) await assert.rejects(call(db, "save_store_item", { ...wings, revision: 2, layers }), invalid);
  for (const change of [{ price: 0 }, { name: " " }, { icon: "../x.png" }, { kind: "other" }, { earned_by: "boss_beaten" }, { slot_id: "medal", for_sale: false, earned_by: "term_passed" }, { number_x: 3 }]) {
    await assert.rejects(call(db, "save_store_item", { ...hat, ...change }), outOfRange, JSON.stringify(change));
  }
  const removed = revision => db.query("delete from public.store_items where id = $1 and revision = $2 returning id", [id, revision]);
  assert.equal((await removed(1)).rows.length, 0);
  assert.equal((await removed(2)).rows.length, 1);
  assert.equal(await get(id), undefined);
  await db.close();
});

test("one medal per subject and per boss, and the subject stays while it has one", async () => {
  const db = await open(), medal = { ...hat, slot_id: "medal", for_sale: false, earned_by: "term_passed", subject_id: "sociales" };
  await db.exec(subject);
  await call(db, "save_store_item", medal);
  await assert.rejects(call(db, "save_store_item", medal), { code: "23505" });
  await call(db, "save_store_item", { ...medal, earned_by: "boss_beaten", subject_id: null });
  await assert.rejects(call(db, "save_store_item", { ...medal, earned_by: "boss_beaten", subject_id: null }), { code: "23505" });
  await assert.rejects(db.query("delete from public.subjects"), error => ["23503", "23001"].includes(error.code));
  await db.close();
});

test("what somebody bought is not deleted", async () => {
  const db = await open();
  const id = await call(db, "save_store_item", hat);
  await signOut(db);
  await db.query(`update public.valequest_partidas set datos = datos || jsonb_build_object('compras', jsonb_build_array(jsonb_build_object('id', 'c', 'accesorio', $1::text, 'precio', 5))) where perfil_id = $2`, [id, ids.otherProfile]);
  await signIn(db, ids.adult);
  await assert.rejects(db.query("delete from public.store_items"), { code: "VQ003" });
  await call(db, "save_store_item", { ...hat, id, revision: 1, for_sale: false });
  await db.close();
});

test("prices change all together or not at all", async () => {
  const db = await open(), first = await call(db, "save_store_item", hat), second = await call(db, "save_store_item", hat);
  const prices = async () => (await read(db)).items.map(({ price }) => price).sort((a, b) => a - b);
  await assert.rejects(call(db, "save_store_prices", { items: [{ id: first, revision: 1, price: 70 }, { id: second, revision: 9, price: 80 }] }), stale);
  await assert.rejects(call(db, "save_store_prices", { items: [{ id: first, revision: 1, price: 0 }] }), outOfRange);
  assert.deepEqual(await prices(), [50, 50]);
  await call(db, "save_store_prices", { items: [{ id: first, revision: 1, price: 70 }, { id: second, revision: 1, price: 80 }] });
  assert.deepEqual(await prices(), [70, 80]);
  await db.close();
});

test("fits are created, edited and removed by level, and go away with their item", async () => {
  const db = await open(), id = await call(db, "save_store_item", hat), save = (...fits) => call(db, "save_store_fits", { fits });
  const fits = async () => (await read(db)).fits.map(({ id: _, ...fit }) => fit);
  const always = { item_id: id, x: 5, layers: [{ role: "front", visible: false }] }, asleep = { slot_id: "head", pet: "haru", pose: "sleep", hidden: true };
  await save(always, asleep);
  assert.deepEqual(await fits(), [{ slot_id: "head", pet: "haru", pose: "sleep", hidden: true, revision: 1, layers: [] }, { ...always, revision: 1 }]);
  await save({ item_id: id, y: 2, revision: 1 });
  assert.deepEqual((await fits())[1], { item_id: id, y: 2, revision: 2, layers: [] }, "a level is replaced whole");
  await assert.rejects(save({ ...asleep, revision: 1, x: 3 }, { item_id: id, y: 9, revision: 1 }), stale);
  await assert.rejects(save({ item_id: id, y: 9 }), stale, "somebody created it first");
  assert.equal((await fits())[0].x, undefined, "nothing of a refused save stays");
  for (const wrong of [{ x: 1 }, { slot_id: "neck", item_id: id }, { slot_id: "neck", pet: "haru" }, { slot_id: "neck", pet: "cat", pose: "idle" }, { slot_id: "neck", scale: 0 }, { slot_id: "neck", strap_color: "red" }]) {
    await assert.rejects(save(wrong), outOfRange, JSON.stringify(wrong));
  }
  await save({ ...asleep, revision: 1, remove: true });
  assert.equal((await fits()).length, 1);
  await db.query("delete from public.store_items");
  assert.deepEqual(await fits(), []);
  await db.close();
});

test("categories can be renamed but not created or deleted", async () => {
  const db = await open();
  assert.equal((await db.query("update public.store_slots set name = 'Gorros' where id = 'head' and revision = 1 returning revision")).rows[0].revision, 2);
  assert.equal((await read(db)).slots[0].name, "Gorros");
  await assert.rejects(db.query("delete from public.store_slots"), denied);
  await assert.rejects(db.query("insert into public.store_slots (id, name, position) values ('head', 'x', 9)"), denied);
  await db.close();
});

test("the player only reads; each permission opens its part; without an account there is nothing", async () => {
  const db = await open(), id = await call(db, "save_store_item", hat);
  const fit = () => call(db, "save_store_fits", { fits: [{ slot_id: "neck", x: 1 }] });
  const picture = () => db.query("insert into storage.objects (id, bucket_id, name) values (gen_random_uuid(), 'valequest-tienda', 'items/a.png')");
  const refusesStore = async () => {
    await assert.rejects(call(db, "save_store_item", hat), denied);
    await assert.rejects(call(db, "save_store_prices", { items: [{ id, revision: 1, price: 1 }] }), denied);
    assert.equal((await db.query("delete from public.store_items returning id")).rows.length, 0);
    assert.equal((await db.query("update public.store_slots set name = 'x' where id = 'head' returning id")).rows.length, 0);
    await assert.rejects(picture(), denied);
  };
  await signIn(db, ids.player);
  assert.equal((await read(db)).items.length, 1);
  await refusesStore(); await assert.rejects(fit(), denied);
  for (const table of ["store_items", "store_fits", "store_item_layers", "store_fit_layers"]) await assert.rejects(db.query(`insert into public.${table} default values`), denied);
  await signIn(db, ids.adult); await call(db, "save_role", "adult", 1, "Adulto", ["edit_equipment"]);
  await signIn(db, ids.readerAdult); await refusesStore(); await fit();
  await signIn(db, ids.adult); await call(db, "save_role", "adult", 2, "Adulto", ["edit_store"]);
  await signIn(db, ids.readerAdult); await call(db, "save_store_item", hat); await picture(); await assert.rejects(fit(), denied);
  await signIn(db, "01000000-0000-0000-0000-0000000000ff");
  await assert.rejects(read(db), denied);
  await db.exec("reset role; set role anon;");
  await assert.rejects(read(db), denied);
  await db.close();
});
