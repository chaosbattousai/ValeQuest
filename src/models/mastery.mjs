import { currentRules } from "./game-rules.mjs";

export function mastery(samples) {
  if (samples.length < 3) return "Sin evaluar";
  const ordered = [...samples].sort((a, b) => a.moment - b.moment).slice(-12);
  let weight = 0;
  let points = 0;
  ordered.forEach((sample, i) => {
    const factor = i + 1;
    weight += factor;
    points += factor * (sample.status === "correct" ? (sample.helps.length ? .5 : 1) : 0);
  });
  return `${Math.round(100 * points / weight)} %`;
}

export function conceptsForReview(data, reviews, now, { reviewAfterDays, masteryPercent } = currentRules()) {
  return [...new Set(data.map(d => d.conceptId))].filter(id => {
    const evidence = data.filter(d => d.conceptId === id);
    const last = Math.max(...evidence.map(d => d.moment), reviews[id] ?? 0);
    return Number.parseInt(mastery(evidence), 10) >= masteryPercent && now - last >= reviewAfterDays * 86400000;
  });
}
