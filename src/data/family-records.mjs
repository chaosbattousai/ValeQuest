// School grades and coin adjustments: reads and writes their tables.
const conflictMessage = "Hay cambios de otro editor. Pulsa Actualizar.";

const gradeFromRow = row => ({ id: row.id, subjectId: row.subject_id, termId: row.term_id, date: row.graded_on,
  format: row.evaluation_type, grade: row.score, max: row.max_score,
  concepts: row.school_grade_concepts.map(({ concept_id }) => concept_id), remarks: row.remarks, revision: row.revision });
const gradeToRow = grade => ({ subject_id: grade.subjectId, term_id: grade.termId, graded_on: grade.date,
  evaluation_type: grade.format, score: grade.grade, max_score: grade.max, concept_ids: grade.concepts, remarks: grade.remarks });
const adjustmentFromRow = row => ({ id: row.id, count: row.amount, reason: row.reason, moment: Date.parse(row.created_at), revision: row.revision });
const adjustmentToRow = adjustment => ({ amount: adjustment.count, reason: adjustment.reason });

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
      return { schoolGrades: grades.map(gradeFromRow), coinAdjustments: adjustments.map(adjustmentFromRow) };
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
