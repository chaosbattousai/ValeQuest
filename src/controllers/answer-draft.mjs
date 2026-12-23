// Reads what the player typed or chose in one control of a question. Undefined when the control is not part of the answer.
export function draftFromControl(control, question, previous) {
  if (control.type === "radio") return question.tipo === "verdadero-falso" ? control.value === "true" : control.value;
  if (control.type === "checkbox" && question.tipo === "seleccion-multiple") {
    return [...control.form.querySelectorAll('input[name="opcion"]:checked')].map(input => input.value);
  }
  if (control.type === "text") return control.value;
  if (control.tagName === "SELECT") return { ...previous, [control.name]: control.value };
  return undefined;
}
export function moveCard(previous, id, add) {
  const cards = Array.isArray(previous) ? previous : [];
  return add ? [...cards, id] : cards.filter(card => card !== id);
}
