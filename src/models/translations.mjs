/** Reads the optional translations without changing the keys or the original data. */
export function translation(record, language = 'es') {
  const value = record?.translations?.[language];
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

/** What is allowed is defined by term and activity; without a definition there is no translation. */
export function allowsTranslation(term, activity, language = 'es') {
  const policy = term?.languageSupport?.[language];
  if (!policy || typeof policy !== 'object') return false;
  return policy[activity] === true;
}

/** Translated options are found by the original id, never by their shuffled position. */
export function optionText(question, optionId, language = 'es') {
  const text = translation(question, language)?.options?.[optionId];
  return typeof text === 'string' && text.trim() ? text : null;
}
