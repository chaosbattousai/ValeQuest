// Character sheet: progress, backpack of the pets and medals.
import { accesorioEquipable, piezasMedallero, repisaMedallas, vitrinaMedallas } from "./accesorios.mjs";
import { topicsToReinforce } from "./adventure-summary.mjs";
import { saldoTienda, tieneAccesorio } from "./compras.mjs";
import { evidenciasDe } from "./evidencias.mjs";
import { medallasDeLogro } from "./logros.mjs";
import { alternarLucida, normalizarLucidas } from "./medallero.mjs";
import { missedQuestions, reviewDue } from "./mission-flow.mjs";
import { fichaAventurera } from "./pantallas-rpg.mjs";
import { indicadorTienda, mochilaTienda } from "./tienda.mjs";

const $ = selector => document.querySelector(selector);

export function createSheetController(app) {
  const { catalog, terms, topics, pets, accessories, avatar } = app;
  let pet = "loki"; // the one shown in the backpack
  const preferences = () => app.game().preferencias;

  // Medals: bought and earned; the player chooses up to three to show here and at home.
  const boughtMedals = () => accessories.filter(item => item.ranura === "medalla" && accesorioEquipable(item) && tieneAccesorio(app.game(), item.id));
  const pieces = () => piezasMedallero(boughtMedals(), medallasDeLogro(app.achievements.all()), accessories);
  const owned = list => new Set(list.filter(piece => piece.poseida).map(piece => piece.clave));
  const shown = list => normalizarLucidas(preferences().medallasLucidas, owned(list));
  const medalCase = () => vitrinaMedallas(boughtMedals(), undefined, medallasDeLogro(app.achievements.all()), accessories, { lucidas: shown(pieces()), interactivo: true });
  const shelf = () => { const list = pieces(); return repisaMedallas(list, shown(list)); };
  const backpack = () => mochilaTienda(pet, pets, app.companion.outfits(), accessories, app.game());

  function open(origin) {
    app.achievements.registerAll();
    app.achievements.syncStars();
    const game = app.game(), evidence = evidenciasDe(game, topics);
    app.screens.show("ficha", fichaAventurera({
      nombreJugador: app.playerName, catalogo: catalog, capitulos: terms, evidencias: evidence, xpIds: new Set(game.xpIds), oro: saldoTienda(game),
      medallero: medalCase(), repisa: shelf(), estrellasDe: id => app.achievements.starsOf(topics.get(id).tema).estrellas, avatar, sprites: pets.loki,
      superado: app.passed, repaso: reviewDue(game, evidence), recomendaciones: topicsToReinforce(game, topics), equipoLoki: app.companion.outfit("loki"),
      accesorios: accessories, mochilaCompras: backpack(), logros: app.achievements.all(), errores: id => missedQuestions(game.misiones[id]).length
    }), origin);
  }

  function drawBackpack(origin) {
    const area = $("#mochila-tienda");
    if (!area) return;
    area.innerHTML = backpack();
    if (origin) area.querySelector(`[data-action="${CSS.escape(origin.dataset.action)}"][data-id="${CSS.escape(origin.dataset.id)}"]`)?.focus({ preventScroll: true });
  }
  function toggleAccessory(origin) {
    const item = accessories.find(accessory => accessory.id === origin.dataset.id);
    if (!accesorioEquipable(item) || !tieneAccesorio(app.game(), item.id)) return;
    const worn = (preferences().equipoTienda ??= {}), slot = `${pet}-${item.ranura}`, before = worn[slot];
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
    $("#medallero-rpg").innerHTML = medalCase();
    $("#repisa-rpg").innerHTML = shelf();
  }

  return {
    shelf, drawBackpack,
    refreshAfterStore() {
      $(".ficha-oro").innerHTML = indicadorTienda(saldoTienda(app.game()));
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
