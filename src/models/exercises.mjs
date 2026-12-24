export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index--) {
    const next = Math.floor(random() * (index + 1));
    [copy[index], copy[next]] = [copy[next], copy[index]];
  }
  return copy;
}

export function normalizeText(value, ignoreAccents = false) {
  const text = value.normalize("NFC").toLocaleLowerCase("es")
    .replace(/[’‘'"“”«»]/gu, "").trim().replace(/\s+/gu, " ").replace(/\s*[.!?¿¡]+$/gu, "")
    .replace(/(?<=\d),(?=\d)/gu, ".");
  return ignoreAccents
    ? text.normalize("NFD").replace(/\u0301/gu, "").normalize("NFC")
    : text;
}

export function evaluate(question, draft) {
  const { type, answer, options, items } = question;
  if (type === "written") {
    const value = typeof draft === "string" ? normalizeText(draft, answer.ignoreAccents) : "";
    if (!value) return { status: "empty" };
    return result(answer.accepted.some(option => normalizeText(option, answer.ignoreAccents) === value));
  }
  if (type === "single_choice") {
    if (!options.some(option => option.id === draft)) return { status: "empty" };
    return result(draft === answer.optionId);
  }
  if (type === "multiple_choice") {
    if (!Array.isArray(draft) || draft.length === 0) return { status: "empty" };
    const chosen = new Set(draft);
    return result(chosen.size === answer.optionIds.length && answer.optionIds.every(id => chosen.has(id)));
  }
  if (type === "true_false") {
    if (typeof draft !== "boolean") return { status: "empty" };
    return result(draft === answer.value);
  }
  if (type === "order") {
    if (!Array.isArray(draft) || draft.length === 0) return { status: "empty" };
    if (draft.length < items.length) return { status: "incomplete" };
    return result(answer.order.length === draft.length && answer.order.every((id, i) => id === draft[i]));
  }
  if (type === "match" || type === "classify") {
    const valid = new Set(options.map(({ id }) => id));
    const answeredRows = items.filter(({ id }) => valid.has(draft?.[id]));
    if (answeredRows.length === 0) return { status: "empty" };
    if (answeredRows.length < items.length) return { status: "incomplete" };
    const rows = Object.fromEntries(items.map(({ id }) => [id, draft[id] === answer.matches[id]]));
    return { ...result(Object.values(rows).every(Boolean)), rows };
  }
  throw new Error(`Tipo de ejercicio desconocido: ${type}`);
}

function result(correct) {
  return { status: correct ? "correct" : "incorrect" };
}

// Questions with several valid answers: `answer.complements` = [{ answers: [...], note }]. A right answer with one of
// them shows its note («Correcto: laica y obligatoria. ¡También era gratuita!») instead of the general explanation.
export function supplementOf(question, draft) {
  const { answer } = question;
  if (question.type !== "written" || !Array.isArray(answer.supplements) || typeof draft !== "string") return null;
  const value = normalizeText(draft, answer.ignoreAccents);
  return answer.supplements.find(c => c.answers.some(r => normalizeText(r, answer.ignoreAccents) === value))?.grade ?? null;
}

export function optionSequence(question, random = Math.random) {
  const { type, items, options, answer } = question;
  const order = { options: [], items: [] };
  if (options) order.options = shuffle(options.map(({ id }) => id), random);
  if (items) order.items = shuffle(items.map(({ id }) => id), random);
  if (type === "order" && order.items.every((id, i) => answer.order[i] === id)) {
    order.items.reverse();
  }
  return order;
}

export function solution(question) {
  const { type, answer } = question;
  const option = id => question.options.find(candidate => candidate.id === id).text;
  switch (type) {
    case "single_choice":
      return [option(answer.optionId)];
    case "multiple_choice":
      return answer.optionIds.map(option);
    case "true_false":
      return [answer.value ? "Verdadero" : "Falso"];
    case "written":
      return [answer.accepted[0]];
    case "order":
      return answer.order.map((id, i) => `${i + 1}. ${question.items.find(card => card.id === id).text}`);
    default:
      return question.items.map(({ id, text }) => `${text} → ${option(answer.matches[id])}`);
  }
}
