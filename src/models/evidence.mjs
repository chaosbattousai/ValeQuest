export function evidenceOf(data, topics, { history = false } = {}) {
  const result = new Map();
  for (const [id, entry] of topics) {
    const topicBank = new Map(entry.topic.questions.map(p => [p.id, p]));
    const attempts = [data.missions[id], ...(data.history[id] ?? [])].filter(Boolean);
    for (const attempt of attempts) {
      const cards = [...Object.entries(attempt.questions),
        ...[...(attempt.previousReinforcements ?? []), attempt.reinforcement].filter(Boolean).flatMap(r => r.exercises.map(example => [example.questionId, example.card]))];
      for (const [questionId, card] of cards) {
        const first = card.checks[0];
        if (!first || !topicBank.has(questionId)) continue;
        const key = history ? `${questionId}:${first.moment}` : questionId;
        const previous = result.get(key);
        if (!previous || first.moment > previous.moment) result.set(key, {
          ...first, questionId, topicId: id, conceptId: topicBank.get(questionId).conceptId, subjectId: entry.subject.id
        });
      }
    }
  }
  for (const attempt of data.exams ?? []) {
    for (const card of attempt.questions) {
      const date = Date.parse(card.date ?? attempt.date);
      const entry = topics.get(card.topicId);
      const module = entry?.term ?? entry?.module;
      const question = module?.id === card.termId ? entry.topic.questions.find(p => p.id === card.id) : null;
      const key = history ? `${card.id}:${date}` : card.id;
      if (!entry || !question || !date || (result.get(key)?.moment ?? 0) >= date) continue;
      result.set(key, { questionId: card.id, topicId: card.topicId, conceptId: question.conceptId,
        subjectId: entry.subject.id, status: card.correct ? "correct" : "incorrect", helps: [], moment: date });
    }
  }
  return [...result.values()];
}
