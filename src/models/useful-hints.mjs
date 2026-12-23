// Which helps of «Ver regla o tabla» add something to «Explícame el concepto».
const words = html => new Set(String(html ?? "").replace(/<[^>]+>/g, " ").toLowerCase()
  .split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 3));

// A help repeats the lesson when almost all its words are already in the explanation of the topic.
export function repeatsLesson(help, topic, threshold = 0.95) {
  const own = words(help.html);
  if (!own.size) return false;
  const lesson = words(`${topic.explanationHtml ?? ""} ${topic.exampleHtml ?? ""}`);
  let common = 0;
  for (const word of own) if (lesson.has(word)) common++;
  return common / own.size >= threshold;
}

// Rules and tables of the question (or of the topic). The glossary already lives in its popups.
export function usefulHelps(module, topic, question) {
  const ids = [...new Set(question?.helps ?? topic.helps ?? [])];
  return ids.filter(id => {
    const help = module.helps[id];
    return help && help.type !== "glossary" && !repeatsLesson(help, topic);
  });
}
