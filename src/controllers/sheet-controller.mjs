// Character sheet: progress, backpack of the pets and medals.
import { topicsToReinforce } from "../models/adventure-summary.mjs";
import { saldoTienda, tieneAccesorio } from "../models/purchases.mjs";
import { evidenciasDe } from "../models/evidence.mjs";
import { slotKey } from "../models/equipment-slots.mjs";
import { medalCase, medalShelf } from "../views/medal-case-view.mjs";
import { alternarLucida, medalPieces, normalizarLucidas } from "../models/medals.mjs";
import { missedQuestions, reviewDue } from "../models/mission-flow.mjs";
import { fichaAventurera } from "../views/sheet-view.mjs";
import { isWorn } from "../models/store-model.mjs";
import { backpack, balanceBadge } from "../views/store-view.mjs";

const $ = selector => document.querySelector(selector);

export function createSheetController(app) {
  const { catalog, terms, topics, pets, accessories, avatar } = app;
  let pet = "loki"; // the one shown in the backpack
  const preferences = () => app.game().preferencias;

  // Medals: bought and earned; the player chooses up to three to show here and at home.
  const boughtMedals = () => accessories.filter(item => !isWorn(item) && tieneAccesorio(app.game(), item.id));
  const pieces = () => medalPieces(boughtMedals(), app.achievements.medals(), accessories);
  const owned = list => new Set(list.filter(piece => piece.owned).map(piece => piece.key));
  const shown = list => normalizarLucidas(preferences().medallasLucidas, owned(list));
  const medals = () => medalCase(boughtMedals(), undefined, app.achievements.medals(), accessories, { shown: shown(pieces()), interactive: true });
  const shelf = () => { const list = pieces(); return medalShelf(list, shown(list)); };
  const packed = () => backpack(pet, pets, app.companion.outfits(), accessories, app.game());

  function open(origin) {
    app.achievements.registerAll();
    app.achievements.syncStars();
    const game = app.game(), evidence = evidenciasDe(game, topics);
    app.screens.show("ficha", fichaAventurera({
      nombreJugador: app.playerName, catalogo: catalog, capitulos: terms, evidencias: evidence, xpIds: new Set(game.xpIds), oro: saldoTienda(game),
      medallero: medals(), repisa: shelf(), estrellasDe: id => app.achievements.starsOf(topics.get(id).tema).estrellas, avatar, sprites: pets.loki,
      superado: app.passed, repaso: reviewDue(game, evidence), recomendaciones: topicsToReinforce(game, topics), equipoLoki: app.companion.outfit("loki"),
      accesorios: accessories, mochilaCompras: packed(), logros: app.achievements.all(), errores: id => missedQuestions(game.misiones[id]).length
    }), origin);
  }

  function drawBackpack(origin) {
    const area = $("#mochila-tienda");
    if (!area) return;
    area.innerHTML = packed();
    if (origin) area.querySelector(`[data-action="${CSS.escape(origin.dataset.action)}"][data-id="${CSS.escape(origin.dataset.id)}"]`)?.focus({ preventScroll: true });
  }
  function toggleAccessory(origin) {
    const item = accessories.find(accessory => accessory.id === origin.dataset.id);
    if (!isWorn(item) || !tieneAccesorio(app.game(), item.id)) return;
    const worn = (preferences().equipoTienda ??= {}), slot = slotKey(pet, item.slot), before = worn[slot];
    worn[slot] = { id: before?.id === item.id ? null : item.id, momento: Math.max(Date.now(), (before?.momento ?? 0) + 1) };
    app.save();
    drawBackpack(origin);
    if (pet !== "loki") return;
    app.companion.paint();
    app.companion.paintPortraits('[data-mascota="loki"]');
  }
  function toggleMedal({ dataset: { clave: key } }) {
    const { lista: list, lleno: full } = alternarLucida(preferences().medallasLucidas, key, owned(pieces()));
    if (!full) {
      preferences().medallasLucidas = list;
      app.save();
    }
    drawMedals();
    const notice = $("#aviso-medallero");
    notice.textContent = ""; // emptied first so a screen reader repeats an identical notice
    requestAnimationFrame(() => {
      notice.textContent = full ? "Ya luces 3 medallas; quita una para elegir otra." : list.includes(key) ? "Medalla elegida." : "Medalla quitada.";
    });
    $(`#medallero-rpg [data-clave="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  function drawMedals() {
    $("#medallero-rpg").innerHTML = medals();
    $("#repisa-rpg").innerHTML = shelf();
  }

  return {
    shelf, drawBackpack,
    refreshAfterStore() {
      $(".ficha-oro").innerHTML = balanceBadge(saldoTienda(app.game()));
      drawBackpack();
      drawMedals();
    },
    actions: {
      ficha: open, "mochila-desde-tienda": origin => { open(origin); $("#titulo-equipo-tienda").focus(); },
      "elegir-mascota-equipo": origin => {
        if (!Object.hasOwn(pets, origin.dataset.id)) return;
        pet = origin.dataset.id;
        drawBackpack(origin);
      },
      "alternar-accesorio-tienda": toggleAccessory, "lucir-medalla": toggleMedal
    }
  };
}
