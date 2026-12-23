// Character sheet: progress, backpack of the pets and medals.
import { topicsToReinforce } from "../models/adventure-summary.mjs";
import { storeBalance, hasAccessory } from "../models/purchases.mjs";
import { evidenceOf } from "../models/evidence.mjs";
import { slotKey } from "../models/equipment-slots.mjs";
import { medalCase, medalShelf } from "../views/medal-case-view.mjs";
import { toggleDisplayedMedal, medalPieces, normalizeDisplayed } from "../models/medals.mjs";
import { missedQuestions, reviewDue } from "../models/mission-flow.mjs";
import { characterSheet } from "../views/sheet-view.mjs";
import { isWorn } from "../models/store-model.mjs";
import { backpack, balanceBadge } from "../views/store-view.mjs";

const $ = selector => document.querySelector(selector);

export function createSheetController(app) {
  const { catalog, terms, topics, pets, accessories, avatar } = app;
  let pet = "loki"; // the one shown in the backpack
  const preferences = () => app.game().preferences;

  // Medals: bought and earned; the player chooses up to three to show here and at home.
  const boughtMedals = () => accessories.filter(item => !isWorn(item) && hasAccessory(app.game(), item.id));
  const pieces = () => medalPieces(boughtMedals(), app.achievements.medals(), accessories);
  const owned = list => new Set(list.filter(piece => piece.owned).map(piece => piece.key));
  const shown = list => normalizeDisplayed(preferences().displayedMedals, owned(list));
  const medals = () => medalCase(boughtMedals(), undefined, app.achievements.medals(), accessories, { shown: shown(pieces()), interactive: true });
  const shelf = () => { const list = pieces(); return medalShelf(list, shown(list)); };
  const packed = () => backpack(pet, pets, app.companion.outfits(), accessories, app.game());

  function open(origin) {
    app.achievements.registerAll();
    app.achievements.syncStars();
    const game = app.game(), evidence = evidenceOf(game, topics);
    app.screens.show("card", characterSheet({
      playerName: app.playerName, catalogue: catalog, terms, evidence, xpIds: new Set(game.xpIds), gold: storeBalance(game),
      medals: medals(), shelf: shelf(), starsOf: id => app.achievements.starsOf(topics.get(id).topic).stars, avatar, sprites: pets.loki,
      passed: app.passed, review: reviewDue(game, evidence), recommendations: topicsToReinforce(game, topics), lokiOutfit: app.companion.outfit("loki"),
      accessories, backpackPurchases: packed(), achievements: app.achievements.all(), errors: id => missedQuestions(game.missions[id]).length
    }), origin);
  }

  function drawBackpack(origin) {
    const area = $("#backpack-store");
    if (!area) return;
    area.innerHTML = packed();
    if (origin) area.querySelector(`[data-action="${CSS.escape(origin.dataset.action)}"][data-id="${CSS.escape(origin.dataset.id)}"]`)?.focus({ preventScroll: true });
  }
  function toggleAccessory(origin) {
    const item = accessories.find(accessory => accessory.id === origin.dataset.id);
    if (!isWorn(item) || !hasAccessory(app.game(), item.id)) return;
    const worn = (preferences().storeEquipment ??= {}), slot = slotKey(pet, item.slot), before = worn[slot];
    worn[slot] = { id: before?.id === item.id ? null : item.id, moment: Math.max(Date.now(), (before?.moment ?? 0) + 1) };
    app.save();
    drawBackpack(origin);
    if (pet !== "loki") return;
    app.companion.paint();
    app.companion.paintPortraits('[data-pet="loki"]');
  }
  function toggleMedal({ dataset: { key } }) {
    const { list, full } = toggleDisplayedMedal(preferences().displayedMedals, key, owned(pieces()));
    if (!full) {
      preferences().displayedMedals = list;
      app.save();
    }
    drawMedals();
    const notice = $("#notice-medals");
    notice.textContent = ""; // emptied first so a screen reader repeats an identical notice
    requestAnimationFrame(() => {
      notice.textContent = full ? "Ya luces 3 medallas; quita una para elegir otra." : list.includes(key) ? "Medalla elegida." : "Medalla quitada.";
    });
    $(`#medals-rpg [data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  function drawMedals() {
    $("#medals-rpg").innerHTML = medals();
    $("#shelf-rpg").innerHTML = shelf();
  }

  return {
    shelf, drawBackpack,
    refreshAfterStore() {
      $(".card-gold").innerHTML = balanceBadge(storeBalance(app.game()));
      drawBackpack();
      drawMedals();
    },
    actions: {
      card: open, "backpack-from-store": origin => { open(origin); $("#title-equipment-store").focus(); },
      "choose-pet-equipment": origin => {
        if (!Object.hasOwn(pets, origin.dataset.id)) return;
        pet = origin.dataset.id;
        drawBackpack(origin);
      },
      "toggle-accessory-store": toggleAccessory, "display-medal": toggleMedal
    }
  };
}
