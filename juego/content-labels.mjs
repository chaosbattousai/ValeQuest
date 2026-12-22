// Texts of the content editor: the name of each record, field and choice.
export const labels = {
  subjects: { name: "Materias", one: "Materia", newLabel: "Nueva", fields: { name: "Nombre", motto: "Lema", icon: "Ícono", scene: "Paisaje", scene_x: "Horizontal (%)", scene_y: "Vertical (%)",
    scene_zoom: "Zoom (%)", final_boss_id: "Jefe final" } },
  terms: { name: "Parciales", one: "Parcial", newLabel: "Nuevo", fields: { name: "Nombre", translation_language: "Traducción", boss_id: "Jefe" } },
  topics: { name: "Temas", one: "Tema", newLabel: "Nuevo", fields: { name: "Nombre", summary: "Resumen", explanation_html: "Explicación", example_html: "Ejemplo resuelto",
    mission_size: "Preguntas por misión", objectives: "Objetivos", help_sheets: "Ayudas", images: "Imágenes" } },
  questions: { name: "Preguntas", one: "Pregunta", newLabel: "Nueva", fields: { type: "Tipo", topic_id: "Tema", concept_id: "Concepto", source_id: "Fuente", difficulty: "Dificultad", level: "Nivel",
    instruction: "Instrucción", context: "Texto de apoyo", statement: "Enunciado", image_id: "Imagen", answer: "Respuesta", first_hint: "Pista 1", second_hint: "Pista 2", explanation: "Explicación",
    help_sheets: "Ayudas", show_solution: "Mostrar la solución al fallar", in_exams: "Usar en jefes", editor_note: "Nota interna" } },
  concepts: { name: "Conceptos", one: "Concepto", newLabel: "Nuevo", fields: { name: "Nombre", priority: "Prioridad", image_id: "Imagen", definition: "Definición" } },
  help_sheets: { name: "Ayudas", one: "Ayuda", newLabel: "Nueva", fields: { title: "Título", label: "Texto del botón", html: "Contenido (vacío: glosario)", translated_html: "Contenido" } },
  glossary_entries: { name: "Glosario", one: "Palabra", newLabel: "Nueva", fields: { word: "Palabra", definition: "Significado" } },
  content_images: { name: "Imágenes", one: "Imagen", newLabel: "Nueva", fields: { file: "Archivo", title: "Título", description: "Descripción", alt: "Texto alternativo" } },
  content_sources: { name: "Fuentes", one: "Fuente", newLabel: "Nueva", fields: { title: "Título", scope: "Alcance" } },
  creatures: { name: "Jefes", one: "Jefe", newLabel: "Nuevo", fields: { kind: "Tipo", name: "Nombre", short_name: "Nombre corto", phases: "Fases" } },
  achievements: { name: "Logros", one: "Logro", newLabel: "Nuevo", fields: { name: "Nombre", requirement: "Requisito", metric: "Qué cuenta", goal: "Meta", icon: "Ícono" } },
  game_rules: { name: "Reglas", one: "Reglas", fields: { mission_reward: "Premio por misión (cobre)", daily_review_reward: "Premio por repaso (cobre)", boss_reward: "Premio por gólem (cobre)",
    final_boss_reward: "Premio por dragón (cobre)", chosen_topics_percent: "Gólem de temas: parte del premio (%)", win_percent: "Jefe: aciertos para ganar (%)", two_star_percent: "Jefe: 2 estrellas (%)",
    three_star_percent: "Jefe: 3 estrellas (%)", topic_percent: "Jefe: mínimo por tema para 3 estrellas (%)", questions_per_topic: "Jefe: preguntas por tema", max_questions: "Jefe: máximo de preguntas",
    max_reinforcements: "Jefe: máximo de refuerzos", mission_pass_percent: "Misión: aciertos para superar (%)", topic_one_star_percent: "Tema: 1 estrella (%)", topic_two_star_percent: "Tema: 2 estrellas (%)",
    topic_three_star_percent: "Tema: 3 estrellas (%)", xp_per_level: "XP por nivel", mastery_percent: "Dominio alcanzado (%)", priority_percent: "Refuerzo prioritario: por debajo de (%)",
    review_after_days: "Días para repasar", retry_after_hours: "Horas para repetir misión" } }
};
const choiceNames = {
  type: { single_choice: "Opción única", multiple_choice: "Varias opciones", true_false: "Verdadero o falso", written: "Escrita", match: "Unir parejas", classify: "Clasificar", order: "Ordenar" },
  level: { "": "Sin nivel", comprehension: "Comprensión", application: "Aplicación", mastery: "Dominio" },
  translation_language: { "": "Sin traducción", es: "Español" },
  scene: { path: "Camino", library: "Biblioteca", refuge: "Refugio", valley: "Valle" },
  kind: { golem: "Gólem (parcial)", dragon: "Dragón (final)" },
  icon: { castle: "Castillo", book: "Libro", globe: "Globo", flask: "Matraz", star: "Estrella", laurel: "Laurel", trophy: "Trofeo", coin: "Moneda", dragon: "Dragón", shield: "Escudo", flag: "Bandera" },
  metric: { correct_answers: "Preguntas distintas acertadas", exams_finished: "Simulacros terminados", reviews_passed: "Repasos superados", items_bought: "Compras en la tienda",
    final_boss_faced: "Desafíos al jefe final", subject_passed: "Materia superada", final_boss_beaten: "Jefe final vencido", final_boss_bank_seen: "Todas las preguntas del jefe final vistas",
    term_passed: "Parcial superado", boss_faced: "Jefe del parcial desafiado", boss_beaten: "Jefe del parcial vencido", topic_passed: "Misión superada" }
};
export const choiceName = (field, value) => choiceNames[field][value];
export const statusNames = { draft: "Borrador", active: "Publicada", retired: "Retirada" };

// A translated field reads as the original one.
export function fieldLabel(table, name) {
  const { fields } = labels[table];
  return name === "position" ? "Orden" : fields[name] ?? fields[name.replace(/^translated_/u, "")];
}
export const missingText = (table, name) => name === "file" ? "Elige un archivo." : `Falta: ${fieldLabel(table, name)}.`;
