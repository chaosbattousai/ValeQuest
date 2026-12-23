import { safeStorage, tabStorage } from "../data/browser-storage.mjs";
import { can, canEditContent, canSeeAccounts } from "../models/access.mjs";
import { mountAccounts } from "./accounts-controller.mjs";
import { mountContentEditor } from "./content-editor.mjs";
import { currentContent } from "../models/content-store.mjs";
import { mountEquipmentEditor } from "./equipment-editor.mjs";
import { createStoreCatalogue } from "./store-catalogue.mjs";
import { mountStoreEditor } from "./store-editor.mjs";
import { analyseGame, analyseProgress } from "../models/progress-analysis.mjs";
import { conceptChoices, panelShell, playerBadge } from "../views/panel-shell.mjs";
import { adjustmentsView, progressView, gameView, gradesView, summaryView } from "../views/panel-views.mjs";

export async function openAdultPanel(root, cloud, access, signOut) {
  const { supabase, sprites, haru, avatar } = JSON.parse(document.querySelector("#valequest-data").textContent);
  const { catalogue: contentCatalogue, terms, images } = currentContent();
  const modules = new Map();
  const topics = new Map();
  for (const subject of contentCatalogue.subjects) for (const cap of subject.terms) {
    const module = terms[cap.id];
    modules.set(cap.id, { module, subject, label: `${subject.name} · ${cap.name ?? module.name ?? cap.id}` });
    for (const topic of module.topics) topics.set(topic.id, { subject, module, topic });
  }
  let data;
  let profileId = access.profiles[0].id;
  const savedPlayer = tabStorage.read("valequest.panel-player");
  if (access.profiles.some(p => p.id === savedPlayer)) profileId = savedPlayer;
  const player = () => access.profiles.find(p => p.id === profileId);
  async function update() {
    const requested = profileId;
    const game = await cloud.readGame(requested);
    if (game.profileId !== requested) throw new Error("La partida no corresponde a este acceso.");
    if (requested === profileId) data = game.data;
  }
  await update();
  const canEdit = can(access, "edit_grades");
  const adjustsCoins = can(access, "adjust_coins");
  root.innerHTML = panelShell({ access, player: player(), terms: [...modules].map(([id, { label }]) => ({ id, name: label })), avatar });
  const $ = selector => root.querySelector(selector);
  const status = $(".panel-status");
  const gradeForm = $("#panel-grade");
  let previous = null;
  let newId = null;
  let adjustmentId = null;
  let editedAdjustment = null;

  const pets = { loki: sprites, haru };
  let equipmentEditor = null, storeEditor = null;
  const catalogue = createStoreCatalogue({ data: cloud.store, storage: safeStorage(), space: `${supabase.environment}:${cloud.sessionUserId()}:editor`,
    url: supabase.url, root, onChange: () => { equipmentEditor?.refresh(); storeEditor?.refresh(); paintGame(); } });
  let analysis = null;

  function paintGame() {
    if (!analysis) return;
    if (adjustsCoins) $(".panel-adjustments").innerHTML = adjustmentsView(data.coinAdjustments ?? []);
    $(".panel-game").innerHTML = gameView(analysis, data, { pets, catalogue: catalogue.items() });
  }
  function charts() {
    const { reinforcements } = analyseGame(data, topics);
    analysis = analyseProgress(data, topics, { subjectCatalogue: contentCatalogue.subjects });
    $(".panel-summary").innerHTML = summaryView(analysis, reinforcements);
    $(".panel-progress").innerHTML = progressView(analysis);
    $(".panel-results").innerHTML = gradesView(data, modules, canEdit);
    paintActivity();
    paintGame();
  }
  function paintActivity() {
    const { daysSinceLast } = analysis.activity;
    $(".pa-profile-status").textContent = daysSinceLast === null ? "Aún no practica" : daysSinceLast === 0 ? "Practicó hoy" : daysSinceLast === 1 ? "Practicó ayer" : `Última práctica hace ${daysSinceLast} días`;
  }
  function chooseTab(id, focus = false) {
    for (const button of root.querySelectorAll("[data-tab]")) {
      const active = button.dataset.tab === id;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      root.querySelector(`#view-${button.dataset.tab}`).hidden = !active;
      if (active) $("#pa-section").textContent = button.textContent.trim().replace(/^\S+\s/u, "");
      if (active && focus) button.focus();
    }
    tabStorage.write("valequest.panel-tab", id);
  }
  root.querySelector(".pv-tabs").addEventListener("click", event => {
    const button = event.target.closest("[data-tab]");
    if (button) chooseTab(button.dataset.tab);
  });
  root.querySelector(".pv-tabs").addEventListener("keydown", event => {
    const buttons = [...root.querySelectorAll("[data-tab]")];
    const current = buttons.findIndex(button => button.getAttribute("aria-selected") === "true");
    const next = { ArrowRight: current + 1, ArrowDown: current + 1, ArrowLeft: current - 1, ArrowUp: current - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    chooseTab(buttons[(next + buttons.length) % buttons.length].dataset.tab, true);
  });

  function gradeConcepts(selection = []) {
    const { module } = modules.get(gradeForm.elements.term.value);
    gradeForm.elements.concepts.innerHTML = conceptChoices(module.concepts, selection);
  }
  function editGrade(grade) {
    previous = grade ?? null;
    newId = null;
    gradeForm.reset();
    if (grade) {
      for (const field of ["date", "format", "grade", "max", "remarks"]) gradeForm.elements[field].value = grade[field];
      gradeForm.elements.term.value = grade.termId;
      $("#panel-edit-grade").open = true;
    }
    gradeConcepts(grade?.concepts);
  }
  const coinForm = $("#panel-gold");
  function editAdjustment(adjustment) {
    editedAdjustment = adjustment ?? null;
    adjustmentId = null;
    coinForm?.reset();
    if (!adjustment) return;
    coinForm.elements.count.value = adjustment.count;
    coinForm.elements.unit.value = "1";
    coinForm.elements.reason.value = adjustment.reason;
    coinForm.elements.count.focus();
  }
  async function removeRecord(question, operation, afterwards) {
    if (!window.confirm(question)) return;
    status.textContent = "Eliminando…";
    try {
      await operation();
      afterwards();
      await update(); charts();
      status.textContent = "Eliminado.";
    } catch (error) { status.textContent = error.message; }
  }
  gradeForm?.elements.term.addEventListener("change", () => gradeConcepts());
  if (gradeForm) gradeConcepts();
  root.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (button?.dataset.grade) editGrade(data.schoolGrades.find(n => n.id === button.dataset.grade));
    if (button?.dataset.panel === "grade-new") editGrade();
    if (button?.dataset.panel === "new-adjustment") editAdjustment();
    const findAdjustment = id => data.coinAdjustments.find(x => x.id === id);
    if (button?.dataset.editAdjustment) editAdjustment(findAdjustment(button.dataset.editAdjustment));
    if (button?.dataset.deleteAdjustment) {
      await removeRecord("¿Eliminar esta reposición?", () => cloud.familyRecords.deleteAdjustment(findAdjustment(button.dataset.deleteAdjustment)), () => editAdjustment());
    }
    if (button?.dataset.deleteGrade) {
      await removeRecord("¿Eliminar esta nota?", () => cloud.familyRecords.deleteGrade(data.schoolGrades.find(n => n.id === button.dataset.deleteGrade)), () => editGrade());
    }
    if (button?.dataset.panel === "sign-out") signOut();
    if (button?.dataset.panel === "update") {
      button.disabled = true;
      try { await refreshAccess(); await Promise.all([update(), accountsPanel?.reload(access), contentEditor?.reload(), catalogue.reload()]); charts(); status.textContent = "Partida actualizada."; }
      catch (error) { status.textContent = error.message; }
      finally { button.disabled = false; }
    }
  });
  coinForm?.addEventListener("input", () => { adjustmentId = null; });
  root.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector("button[type=submit], button.primary");
    const values = new FormData(form);
    button.disabled = true;
    status.textContent = "Guardando…";
    try {
      if (form.id === "panel-grade") {
        const termId = values.get("term");
        const grade = { id: previous?.id ?? (newId ??= crypto.randomUUID()), termId, subjectId: modules.get(termId).subject.id,
          date: values.get("date"), format: values.get("format").trim(), grade: Number(values.get("grade")),
          max: Number(values.get("max")), concepts: values.getAll("concepts"), remarks: values.get("remarks").trim() };
        if (grade.grade > grade.max || !grade.format) throw new Error("Revisa el tipo de evaluación y la escala de la nota.");
        if (previous) await cloud.familyRecords.updateGrade({ ...grade, revision: previous.revision });
        else await cloud.familyRecords.createGrade(profileId, grade);
        editGrade();
        $("#panel-edit-grade").open = false;
      } else if (form.id === "panel-gold") {
        const count = Number(values.get("count")) * Number(values.get("unit") ?? 1);
        const reason = values.get("reason").trim();
        if (count > 10000 || !reason) throw new Error(reason ? "Máximo: 100 de oro por reposición." : "Escribe el motivo.");
        if (editedAdjustment) await cloud.familyRecords.updateAdjustment({ ...editedAdjustment, count, reason });
        else await cloud.familyRecords.createAdjustment(profileId, { id: adjustmentId ??= crypto.randomUUID(), count, reason });
        editAdjustment();
      }
      status.textContent = "Cambios guardados.";
      try { await update(); charts(); }
      catch { status.textContent = "Cambios guardados. Pulsa Actualizar para ver la partida."; }
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
  function paintHeader() {
    $(".pa-profile").innerHTML = playerBadge(access, player(), avatar);
    $("h1").textContent = `Seguimiento de ${player().name}`;
    paintActivity();
  }
  // Accounts and players can change while the panel is open.
  async function refreshAccess() {
    access = await cloud.access();
    if (!player()) { profileId = access.profiles[0].id; await update(); clearForms(); charts(); }
    paintHeader();
    return access;
  }
  function clearForms() { if (gradeForm) editGrade(); editAdjustment(); }
  $(".pa-profile").addEventListener("change", async event => {
    const previous = profileId;
    profileId = event.target.value;
    event.target.disabled = true;
    try {
      await update();
      clearForms(); charts();
      tabStorage.write("valequest.panel-player", profileId);
      status.textContent = "";
    } catch (error) { profileId = previous; status.textContent = error.message; }
    paintHeader();
    $(".pa-profile select")?.focus();
  });
  const accountsPanel = canSeeAccounts(access)
    ? mountAccounts($("#view-accounts"), { data: cloud.accounts, access, notify: text => { status.textContent = text; }, onChange: refreshAccess }) : null;
  accountsPanel?.reload().catch(error => { status.textContent = error.message; });
  const contentEditor = canEditContent(access)
    ? mountContentEditor($("#view-content"), { data: cloud.content, images, notify: text => { status.textContent = text; } }) : null;
  contentEditor?.reload().catch(error => { status.textContent = error.message; });
  const equipmentSection = $("#panel-editor-equipment"), storeSection = $("#panel-store");
  equipmentSection?.addEventListener("toggle", () => {
    if (equipmentSection.open) equipmentEditor ??= mountEquipmentEditor(equipmentSection.querySelector(".eq-root"), { pets, catalogue, data: cloud.store });
  });
  storeSection?.addEventListener("toggle", () => {
    if (storeSection.open) storeEditor ??= mountStoreEditor(storeSection.querySelector(".store-editor"), { data: cloud.store, catalogue,
      subjects: contentCatalogue.subjects.map(({ id, name }) => ({ id, name })), notify: text => { status.textContent = text; } });
  });
  charts();
  void catalogue.refresh();
  const saved = tabStorage.read("valequest.panel-tab");
  if (saved && root.querySelector(`#tab-${saved}`)) chooseTab(saved);
  root.hidden = false;
  $("h1").focus();
}
