// The store without a database or a screen: what it builds, how things fit, prices, medals and what the editors send.
import test from "node:test";
import assert from "node:assert/strict";
import { changesToSave, fitsFile, levelFor, readFitsFile, valueOf, withDraft, withValue } from "../src/models/equipment-draft.mjs";
import { equipoValido, outfitOf } from "../src/models/purchases.mjs";
import { fitOf, guidePoints, levelKey } from "../src/models/item-fit.mjs";
import { itemThumbnail } from "../src/views/medal-case-view.mjs";
import { itemLayers, outfitLayers } from "../src/views/pet-view.mjs";
import { createStoreCatalogue } from "../src/controllers/store-catalogue.mjs";
import { storeRows } from "../src/views/store-editor-view.mjs";
import { MAX_PRICE, buildStore, inCopper, isStore, priceChanges, samePrice, validPrice } from "../src/models/store-model.mjs";
import { itemProblem, itemRow, newItem } from "../src/models/store-records.mjs";
import { fittingPreview, storeShelves } from "../src/views/store-view.mjs";

const item = (id, slot_id, extra = {}) => ({ id, slot_id, name: `Artículo ${id}`, price: 50, for_sale: true, kind: "simple", icon: `${id}.png`, revision: 1, layers: [], ...extra });
const rows = {
  schema: 1, slots: [{ id: "head", name: "Sombreros", position: 1, revision: 1 }, { id: "backpack", name: "Mochilas", position: 2, revision: 1 }, { id: "medal", name: "Medallas", position: 3, revision: 1 }],
  items: [item("hat", "head"), item("bag", "backpack", { kind: "bag", layers: [{ role: "body", image: "body.png" }] }), item("medal", "medal", { for_sale: false, earned_by: "boss_beaten", number_x: 128, number_y: 128 }),
    item("cape", "head", { kind: "layered", layers: [{ role: "back", image: "back.png" }, { role: "front", image: "front.png" }] })],
  fits: [{ id: "1", slot_id: "head", x: 1, y: 1, revision: 1, layers: [] }, { id: "2", slot_id: "head", pet: "loki", pose: "idle", y: 2, revision: 1, layers: [] },
    { id: "3", item_id: "hat", y: 3, scale: 2, revision: 4, layers: [] }, { id: "4", item_id: "hat", pet: "loki", pose: "idle", scale: 3, revision: 1, layers: [] },
    { id: "5", item_id: "cape", revision: 1, layers: [{ role: "back", visible: false }] }]
};
const pet = { character: "loki", width: 384, height: 384, states: { idle: { src: "i" }, sleep: { src: "s" }, blink: { src: "b" } }, anclajes: { idle: { cabeza: [190, 80, 1, 0], cuello: [190, 150, 1, 0] }, sleep: { cabeza: [90, 250, 1, 0], cuello: [100, 280, 1, 0] } } };
const store = buildStore(rows), find = id => store.items.find(entry => entry.id === id);

test("a broken copy of the store is refused", () => {
  assert.ok(isStore(rows));
  for (const change of [{ schema: 2 }, { items: null }, { items: [item("a", "nowhere")] }, { items: [item("a", "head"), item("a", "head")] }, { items: [item("a", "head", { price: 0 })] },
    { items: [item("a", "head", { icon: "../x.png" })] }, { fits: [{ layers: [] }] }]) assert.equal(isStore({ ...rows, ...change }), false, JSON.stringify(change));
  for (const nothing of [null, undefined, [], "x"]) assert.equal(isStore(nothing), false);
});

test("the particular fit wins over the general one, and what is empty is inherited", () => {
  const fit = fitOf(find("hat"), "loki", "idle");
  assert.deepEqual([fit.x, fit.y, fit.scale, fit.pivot_y], [1, 3, 3, 70]);
  assert.equal(fitOf(find("hat"), "haru", "idle").scale, 2);
  assert.equal(fitOf(find("cape"), "loki", "idle").y, 2);
  assert.deepEqual(fitOf(find("hat"), "loki", "blink"), fit, "a blink is not another pose");
});

test("bags hide while sleeping and draw a strap; layers can be hidden one by one", () => {
  assert.deepEqual(itemLayers(find("bag"), pet, "sleep"), []);
  assert.match(itemLayers(find("bag"), pet, "idle").map(({ svg }) => svg).join(""), /data-correa="bag".*body\.png/su);
  assert.deepEqual(guidePoints(find("bag"), pet, "idle").map(({ id }) => id), ["anchor", "pivot", "shoulder", "connection"]);
  const drawn = outfitLayers(pet, "idle", { head: "cape", medal: "medal" }, store.items);
  assert.equal(drawn.behind, "");
  assert.match(drawn.front, /front\.png/u);
  assert.doesNotMatch(drawn.front, /medal\.png/u, "medals are not worn");
});

test("the saved outfit keeps its old names and only what is owned is worn", () => {
  const game = { compras: [{ accesorio: "hat" }], preferencias: { equipoTienda: { "loki-cabeza": { id: "hat", momento: 1 }, "loki-mochila": { id: "bag", momento: 1 } } } };
  assert.equal(outfitOf(game, "loki").head, "hat");
  assert.equal(outfitOf(game, "loki").backpack, null);
  assert.equal(equipoValido(game), false, "wearing what was never bought is not a valid game");
  assert.equal(equipoValido({ ...game, preferencias: { equipoTienda: { "loki-head": { id: "hat", momento: 1 } } } }), false);
});

test("prices are whole numbers of copper", () => {
  assert.deepEqual([inCopper(5, 10), inCopper(2, 100), inCopper(10000, 100)], [50, 200, MAX_PRICE]);
  for (const [amount, unit] of [[1.5, 1], [0, 1], [-3, 10], [10001, 100], ["5", 1], [NaN, 1]]) assert.equal(inCopper(amount, unit), null);
  for (const wrong of [0, -1, MAX_PRICE + 1, 1.5, "5", null, undefined, NaN]) assert.equal(validPrice(wrong), false);
  assert.deepEqual(priceChanges(rows.items, new Map([["hat", 70], ["bag", 50], ["cape", 0], ["gone", 5]])), [{ id: "hat", revision: 1, price: 70 }]);
  assert.deepEqual([...samePrice(rows.items, "head", 60)], [["hat", 60], ["cape", 60]]);
  assert.deepEqual([...samePrice(rows.items, "medal", 60)], [], "a medal that is won has no price to set");
});

test("the form of an item sends what the database expects", () => {
  const typed = { slot_id: "head", name: "  Gorra ", price: "70", for_sale: true, kind: "simple", earned_by: "boss_beaten", number_x: "3", number_y: "" };
  assert.deepEqual(itemRow(rows.items[3], typed), { id: "cape", revision: 1, slot_id: "head", name: "Gorra", price: 70, for_sale: true, kind: "simple", icon: "cape.png",
    earned_by: null, subject_id: null, number_x: null, number_y: null, layers: [] });
  const award = itemRow(newItem("medal"), { ...typed, slot_id: "medal", earned_by: "term_passed", subject_id: "sociales", number_y: "4" }, { icon: ["i.png"] });
  assert.deepEqual([award.for_sale, award.earned_by, award.subject_id, award.number_x, award.number_y, award.icon], [false, "term_passed", "sociales", 3, 4, "i.png"]);
  const kept = itemRow(rows.items[3], { ...typed, kind: "layered" }, { front: ["new.png"] });
  assert.deepEqual(kept.layers, [{ role: "front", image: "new.png" }, { role: "back", image: "back.png" }]);
  const problem = (entry, change, chosen) => itemProblem(entry, itemRow(entry, { ...typed, ...change }), chosen);
  assert.equal(problem(newItem("head"), {}, []), "icon");
  assert.equal(problem(newItem("head"), {}, ["icon"]), null);
  assert.equal(problem(newItem("head"), { name: " " }, ["icon"]), "name");
  assert.equal(problem(newItem("head"), { price: "0" }, ["icon"]), "price");
  assert.equal(problem(newItem("head"), { kind: "wings" }, ["icon", "left"]), "layers");
  assert.equal(problem(newItem("aura"), { kind: "aura" }, ["icon", "base"]), null, "particles are optional");
  assert.equal(problem(newItem("medal"), { slot_id: "medal", earned_by: "term_passed", subject_id: "", number_x: "" }, ["icon"]), "subject");
  assert.equal(problem(newItem("medal"), { slot_id: "medal" }, ["icon"]), "number");
});

test("changes to a fit stay in a draft and are sent with the revision that was read", () => {
  const level = levelFor("item", find("hat"), "loki", "idle"), always = levelFor("item-always", find("hat"), "loki", "idle"), category = levelFor("slot-always", find("bag"), "loki", "idle");
  assert.deepEqual([level, always, category].map(levelKey), ["item:hat|loki|idle", "item:hat", "slot:backpack"]);
  const draft = new Map([[levelKey(level), withValue(rows.fits[3], level, "x", 9)], [levelKey(always), null], [levelKey(category), withValue(undefined, category, "layers.strap.visible", false)], ["item:cape|haru|idle", null]]);
  const fits = withDraft(rows.fits, draft);
  assert.equal(fits.size, 5);
  assert.deepEqual([fitOf(find("hat"), "loki", "idle", fits).x, fitOf(find("hat"), "haru", "idle", fits).scale], [9, 1]);
  assert.equal(valueOf(fitOf(find("bag"), "haru", "idle", fits), "layers.strap.visible"), false);
  assert.deepEqual(changesToSave(rows.fits, draft), [{ scale: 3, layers: [], x: 9, item_id: "hat", pet: "loki", pose: "idle", revision: 1 },
    { item_id: "hat", revision: 4, remove: true }, { layers: [{ role: "strap", visible: false }], slot_id: "backpack" }]);
  const file = JSON.parse(JSON.stringify(fitsFile(fits)));
  assert.deepEqual([...readFitsFile(file, store.items, store.slots).keys()].sort(), [...fits.keys()].sort());
  assert.equal(readFitsFile({ ...file, fits: [{ item_id: "gone", layers: [] }] }, store.items, store.slots), null);
  assert.equal(readFitsFile({ formato: "valequest-equipo" }, store.items, store.slots), null);
});

test("the store shows what is for sale, by category, and escapes names", () => {
  const state = { slots: store.slots, items: [...store.items, { ...find("hat"), id: "x", name: "<b>X</b>" }], game: { xpIds: Array.from({ length: 60 }, (_, i) => `q${i}`), premios: [], compras: [{ id: "c", accesorio: "bag", precio: 5 }] },
    isPending: () => false, category: "", status: "ready" };
  const html = storeShelves(state);
  assert.match(html, /&lt;b&gt;X/u);
  assert.doesNotMatch(html, /data-accesorio="medal"/u);
  assert.match(html, /En tu mochila/u);
  assert.match(storeShelves({ ...state, category: "medal" }), /No hay accesorios a la venta en esta categoría/u);
  assert.match(storeShelves({ ...state, items: [], status: "offline" }), /Conéctate/u);
  assert.match(storeRows(rows.items, new Map([["hat", 150]])), /data-store-price="hat"[^>]*value="150"/u);
  assert.doesNotMatch(storeRows(rows.items, new Map()), /data-store-price="medal"/u);
});

test("trying a medal shows it in the case; a hidden item says so; the number goes on the medal", () => {
  const pets = { loki: pet, haru: { ...pet, character: "haru" } }, outfits = { loki: {}, haru: {} };
  assert.match(fittingPreview(find("medal"), { pet: "loki", pose: "idle" }, pets, outfits, store.items).medals, /vitrina-destacada/u);
  assert.match(fittingPreview(find("bag"), { pet: "loki", pose: "sleep" }, pets, outfits, store.items).note, /se oculta/u);
  assert.equal(fittingPreview(find("bag"), { pet: "loki", pose: "idle" }, pets, outfits, store.items).note, "");
  assert.match(itemThumbnail(find("medal"), 2), /x="48\.0" y="48\.0"[\s\S]*>2</u);
  assert.doesNotMatch(itemThumbnail(find("hat"), 2), /<text/u);
});

test("the last store that was read works without connection and goes away without permission", async () => {
  globalThis.MutationObserver ??= class { observe() {} };
  const saved = new Map([["valequest.tienda:t", "old"]]);
  const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) };
  const open = read => createStoreCatalogue({ data: { read, image: async () => null }, storage, space: "t", url: "https://x.invalid", root: { querySelectorAll: () => [] }, onChange() {} });
  const online = open(async () => rows);
  assert.deepEqual([online.status(), online.rows()], ["loading", null]);
  await online.refresh();
  assert.deepEqual([online.status(), online.items().length, online.slots()[0].name], ["ready", 4, "Sombreros"]);
  assert.deepEqual([...saved.keys()], ["valequest.store:t"], "the copies of older versions are gone");
  const offline = open(async () => { throw new Error("network"); });
  assert.equal(offline.items().length, 4);
  await offline.refresh();
  assert.deepEqual([offline.status(), offline.items().length], ["offline", 4]);
  const refused = open(async () => { throw Object.assign(new Error("no"), { status: 403 }); });
  await refused.refresh();
  assert.deepEqual([refused.items().length, saved.size], [0, 0]);
  const broken = open(async () => ({ schema: 9 }));
  await broken.refresh();
  assert.equal(broken.status(), "offline");
});
