import { mastery } from "./mastery.mjs";
import { currentRules } from "./game-rules.mjs";

// The map and the suggestions of the sheet use the same calculation.
export function evaluateTopic(samples, pending = 0, now = Date.now(), { masteryPercent, reviewAfterDays } = currentRules()) {
  const ordered = [...samples].sort((a, b) => a.moment - b.moment);
  const knowledge = mastery(ordered);
  const lastConcept = new Map();
  for (const sample of ordered) lastConcept.set(sample.conceptId, sample);
  const concepts = [...lastConcept.values()].filter(m => m.status === "incorrect").map(m => m.conceptId);
  const value = Number.parseInt(knowledge, 10);
  const difficulty = pending > 0 || concepts.length > 0 || Number.isFinite(value) && value < masteryPercent;
  const last = ordered.at(-1)?.moment;
  const review = !difficulty && Number.isFinite(value) && value >= masteryPercent && now - last >= reviewAfterDays * 86400000;
  const reason = pending ? "Hay respuestas pendientes de una misión."
    : concepts.length ? "Algunas respuestas recientes necesitan práctica."
      : difficulty ? "Practica un poco más para fortalecer este tema."
        : review ? "Hace tiempo que no practicas este tema." : "";
  return { knowledge, concepts, difficulty, review, reason, mastered: Number.isFinite(value) && value >= masteryPercent && !difficulty };
}

// Order of presentation; it does not change how mastery is worked out.
export function trainingPriority(info, samples = [], pending = 0, { priorityPercent } = currentRules()) {
  const value = Number.parseInt(info.knowledge, 10);
  const errors = samples.filter(m => m.status === "incorrect").length;
  const priority = info.difficulty && (pending >= 2 || errors >= 2 || Number.isFinite(value) && value < priorityPercent);
  const category = priority ? "Entrenamiento prioritario" : info.difficulty ? "Reforzar habilidad"
    : info.review ? "Ampliar conocimientos" : info.mastered ? "Habilidad dominada" : "Ampliar conocimientos";
  const group = priority ? 0 : info.difficulty ? 1 : info.review ? 2 : 3;
  return { category, group, errors, mastery: Number.isFinite(value) ? value : null };
}

export function compareTrainings(a, b) {
  return a.priority.group - b.priority.group || b.priority.errors - a.priority.errors
    || (a.priority.mastery ?? 101) - (b.priority.mastery ?? 101)
    || a.topic.name.localeCompare(b.topic.name, "es");
}
