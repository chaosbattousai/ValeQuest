// Achievements, rewards and stars: what was earned since the last look, and the notices for it.
import { estrellasDeTema, registrarEstrellas } from "../models/stars.mjs";
import { galeriaDeLogros, logrosObtenidos, medalAwards, registrarAvanceLogros, registrarLogrosDragon } from "../models/achievements.mjs";
import { textoMonedas } from "../models/coins.mjs";
import { crearAvisosLogros } from "../views/sheet-view.mjs";
import { currentRules } from "../models/game-rules.mjs";
import { premiarGolems, premiarMision } from "../models/rewards.mjs";

export function createAchievements(app) {
  const { catalog, terms, topics, achievementList: achievements } = app;
  const notify = crearAvisosLogros(document.querySelector("#aviso-logro"), document.querySelector("#anuncio-logro"));
  const state = () => ({ catalogo: catalog, capitulos: terms, datos: app.game(), superado: app.passed, materiaDeIntento: app.subjectOf, achievements });
  const all = () => galeriaDeLogros(state());
  const earnedIds = () => new Set(logrosObtenidos(all()).map(item => item.id));
  const announceSince = before => notify(logrosObtenidos(all()).filter(item => !before.has(item.id)));
  const reward = (id, nombre, amount) => ({ id: `premio:${id}`, icono: "coin", etiqueta: "Premio", nombre, contexto: `+${textoMonedas(amount)}` });

  return {
    all, earnedIds, announceSince,
    medals: () => medalAwards({ ...state(), items: app.accessories }),
    // Runs an action and announces the achievements it earned.
    during(action) {
      const before = earnedIds();
      action();
      announceSince(before);
    },
    // Rewards are given once (their id is the limit), also for what was done before they existed.
    claimRewards() {
      const game = app.game(), earned = [];
      for (const term of catalog.materias.flatMap(subject => subject.capitulos.map(({ id }) => terms[id]))) {
        for (const topic of term.temas) {
          if (app.passed(topic.id) && premiarMision(game, topic.id)) earned.push(reward(`mision:${topic.id}`, `Misión superada: ${topic.nombre}`, currentRules().missionReward));
        }
        for (const { id, cantidad } of premiarGolems(game, term.id, term.temas.map(topic => topic.id), game.simulacros ?? [])) {
          earned.push(reward(id, `${id.startsWith("golem-tema:") ? "Gólem de temas elegidos" : "Gólem derrotado"}: ${term.nombre}`, cantidad));
        }
      }
      if (earned.length) notify(earned);
      return earned.length > 0;
    },
    registerProgress: subject => registrarAvanceLogros(app.game(), subject, terms, app.passed),
    // Also what was earned before achievements existed.
    registerAll() {
      const changed = catalog.materias.map(subject => [registrarAvanceLogros(app.game(), subject, terms, app.passed),
        registrarLogrosDragon(app.game(), subject, terms, app.subjectOf, achievements)].some(Boolean));
      if (changed.some(Boolean)) app.save();
    },
    starsOf: topic => estrellasDeTema(app.game(), topic),
    // Raises the best star count of every topic; returns the ones that went up.
    syncStars() {
      const raised = registrarEstrellas(app.game(), [...topics.values()].map(entry => entry.tema));
      if (raised.length) app.save();
      return raised;
    }
  };
}
