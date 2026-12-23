// School grades and coin adjustments: reads and writes their tables. The game keeps its own field names.
const conflictMessage = "Hay cambios de otro editor. Pulsa Actualizar.";

const gradeFromRow = row => ({ id: row.id, materiaId: row.subject_id, capituloId: row.term_id, fecha: row.graded_on,
  formato: row.evaluation_type, nota: row.score, maximo: row.max_score,
  conceptos: row.school_grade_concepts.map(({ concept_id }) => concept_id), observaciones: row.remarks, revision: row.revision });
const gradeToRow = grade => ({ subject_id: grade.materiaId, term_id: grade.capituloId, graded_on: grade.fecha,
  evaluation_type: grade.formato, score: grade.nota, max_score: grade.maximo, concept_ids: grade.conceptos, remarks: grade.observaciones });
const adjustmentFromRow = row => ({ id: row.id, cantidad: row.amount, motivo: row.reason, momento: Date.parse(row.created_at), revision: row.revision });
const adjustmentToRow = adjustment => ({ amount: adjustment.cantidad, reason: adjustment.motivo });

// `request(path, options)` is the authenticated call to the database.
export function createFamilyRecords(request) {
  const table = name => `/rest/v1/${name}`;
  // A repeated id (a retry after a lost answer) writes the same row again instead of duplicating it.
  const create = (name, row) => request(`${table(name)}?on_conflict=id`, { method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(row) });
  async function change(name, { id, revision }, options) {
    const changed = await request(`${table(name)}?id=eq.${encodeURIComponent(id)}&revision=eq.${encodeURIComponent(revision)}`,
      { ...options, headers: { Prefer: "return=representation" } });
    if (!changed?.length) throw new Error(conflictMessage);
  }
  const update = (name, record, row) => change(name, record, { method: "PATCH", body: JSON.stringify(row) });
  const saveGrade = row => request("/rest/v1/rpc/save_school_grade", { method: "POST", body: JSON.stringify({ p_grade: row }) });
  const remove = (name, record) => change(name, record, { method: "DELETE" });
  return {
    async list(profileId) {
      const profile = encodeURIComponent(profileId);
      const [grades, adjustments] = await Promise.all([
        request(`${table("school_grades")}?select=id,subject_id,term_id,graded_on,evaluation_type,score,max_score,remarks,revision,school_grade_concepts(concept_id)&profile_id=eq.${profile}&order=graded_on,id&school_grade_concepts.order=position`),
        request(`${table("coin_adjustments")}?select=id,amount,reason,created_at,revision&profile_id=eq.${profile}&order=created_at,id`)]);
      return { notasReales: grades.map(gradeFromRow), ajustesOro: adjustments.map(adjustmentFromRow) };
    },
    // A grade and its concepts are written together.
    createGrade: (profileId, grade) => saveGrade({ id: grade.id, profile_id: profileId, ...gradeToRow(grade) }),
    updateGrade: grade => saveGrade({ id: grade.id, revision: grade.revision, ...gradeToRow(grade) }),
    deleteGrade: grade => remove("school_grades", grade),
    createAdjustment: (profileId, adjustment) => create("coin_adjustments", { id: adjustment.id, profile_id: profileId, ...adjustmentToRow(adjustment) }),
    updateAdjustment: adjustment => update("coin_adjustments", adjustment, adjustmentToRow(adjustment)),
    deleteAdjustment: adjustment => remove("coin_adjustments", adjustment)
  };
}
