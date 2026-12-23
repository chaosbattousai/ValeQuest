// Controller of the equipment editor in the family panel. It draws with the same code as the game;
// changes stay here until they are saved.
import { changesToSave, copyTo, fitsFile, levelFor, readFitsFile, valueOf, withDraft, withValue } from "../models/equipment-draft.mjs";
import { emptyControls, equipmentShell, fitControls, options, previewMarks, visibleSlots } from "../views/equipment-editor-view.mjs";
import { CANVAS, fitOf, guidePoints, layerDepth, levelKey, round } from "../models/item-fit.mjs";
import { petPortrait } from "../views/pet-view.mjs";
import { isWorn, petNames } from "../models/store-model.mjs";
import { poseName, posesOf } from "../views/store-view.mjs";

export function mountEquipmentEditor(root, { pets, catalogue, data }) {
  const view = { pet: "loki", pose: "idle", slot: "head", id: null, scope: "item", alone: false, dark: false, grid: false, guides: true, zoom: 1, ratio: true, outfit: {}, off: new Set() };
  const draft = new Map();
  let saving = false, drag = null, frame = 0;
  const $ = selector => root.querySelector(selector);
  root.innerHTML = equipmentShell(view);
  const scene = $(".eq-escena"), canvas = $(".eq-lienzo"), controls = $(".eq-controles");

  const worn = () => catalogue.items().filter(isWorn);
  const slots = () => catalogue.slots().filter(({ id }) => id !== "medal");
  const item = () => worn().find(({ id }) => id === view.id);
  const rows = () => catalogue.rows()?.fits ?? [];
  const fits = () => withDraft(rows(), draft);
  const level = (scope = view.scope, target = item(), pet = view.pet, pose = view.pose) => levelFor(scope, target, pet, pose);
  const effective = () => fitOf(item(), view.pet, view.pose, fits());
  const otherPet = () => Object.keys(petNames).find(id => id !== view.pet);
  const say = text => { $(".eq-estado").textContent = text; };

  function paintPending() {
    const button = $('[data-eq="save"]');
    button.textContent = draft.size ? `Guardar (${draft.size})` : "Guardar";
    button.classList.toggle("eq-sucio", draft.size > 0);
  }
  function paintPickers() {
    const list = worn().filter(({ slot }) => slot === view.slot), poses = posesOf(pets[view.pet]), names = pose => [pose, poseName(pose)];
    if (!list.some(({ id }) => id === view.id)) view.id = list[0]?.id ?? null;
    if (!poses.includes(view.pose)) view.pose = "idle";
    const fill = (pick, entries, selected) => { $(`[data-eq-pick="${pick}"]`).innerHTML = options(entries, selected); };
    fill("pose", poses.map(names), view.pose);
    fill("slot", slots().map(({ id, name }) => [id, name]), view.slot);
    fill("id", list.map(({ id, name }) => [id, name]), view.id);
    fill("from-item", worn().filter(({ id }) => id !== view.id).map(({ id, name }) => [id, name]));
    fill("from-pose", poses.filter(pose => pose !== view.pose).map(names));
    $('[data-eq="copy-pet"]').textContent = `Traer de ${petNames[otherPet()]}`;
    $('[data-eq="copy-pet-poses"]').textContent = `Traer de ${petNames[otherPet()]} (todas las poses)`;
    $(".eq-categorias").innerHTML = visibleSlots(slots(), view.off);
  }
  function paintControls() {
    controls.innerHTML = item() ? fitControls(item(), view.ratio) : emptyControls(catalogue.status());
    fillControls();
  }
  const inherited = field => {
    const [, role, name] = field.split(".");
    if (role) return name === "scale" ? 1 : name === "depth" ? layerDepth(effective(), role) : 0;
    return ["width", "height"].includes(field) ? 1 : 0;
  };
  function fillControls() {
    if (!item()) return;
    const fit = effective();
    for (const input of controls.querySelectorAll("[data-field]")) {
      if (input === document.activeElement) continue;
      const { field, factor } = input.dataset, value = valueOf(fit, field);
      if (input.type === "checkbox") input.checked = value ?? input.dataset.inherited === "true";
      else if (input.type === "color") input.value = value;
      else input.value = round((value ?? inherited(field)) * Number(factor));
    }
  }
  function paintPreview() {
    const target = item(), all = fits(), pet = pets[view.pet];
    const outfit = target ? { ...(view.alone ? {} : Object.fromEntries(Object.entries(view.outfit).filter(([slot]) => !view.off.has(slot)))), [target.slot]: target.id } : {};
    scene.innerHTML = petPortrait(pet, view.pose, outfit, catalogue.items(), { fits: all, alt: `${petNames[view.pet]}: ${poseName(view.pose)}` });
    catalogue.paintReady(scene);
    scene.querySelector("svg").insertAdjacentHTML("beforeend", previewMarks({ grid: view.grid, dark: view.dark, points: view.guides && target ? guidePoints(target, pet, view.pose, all) : [] }));
  }
  function paintBar() {
    canvas.classList.toggle("eq-oscuro", view.dark);
    scene.style.width = `${Math.round(view.zoom * 100)}%`;
    $(".eq-zoom output").textContent = `${Math.round(view.zoom * 100)} %`;
    for (const name of ["dark", "grid", "guides", "alone"]) $(`[data-eq="${name}"]`).setAttribute("aria-pressed", String(view[name]));
  }
  function paint() {
    paintPickers();
    if (item()) view.outfit[view.slot] = view.id;
    paintControls(); paintPreview(); paintPending();
  }

  // Changes ---------------------------------------------------------------------------------------------------
  function set(values) {
    if (!item()) return;
    const at = level(), key = levelKey(at);
    let row = fits().get(key);
    for (const [field, value] of Object.entries(values)) row = withValue(row, at, field, value);
    draft.set(key, row);
    paintPending(); paintPreview(); fillControls();
  }
  const setField = (field, value) => set(view.ratio && ["width", "height"].includes(field) ? { width: value, height: value } : { [field]: value });
  function copy(entries) {
    if (!entries.length) return say("No hay ajustes que copiar.");
    for (const [from, to] of entries) draft.set(levelKey(to), copyTo(from, to));
    paintPending(); paintPreview(); paintControls();
    say("Copiado. Falta guardar.");
  }
  function copyFrom(source) {
    const row = fits().get(levelKey(source));
    copy(row ? [[row, level()]] : []);
  }
  const inPose = () => !view.scope.endsWith("-always") || (say("Elige «en esta pose»."), false);
  async function save() {
    if (saving || !draft.size) return;
    saving = true;
    const sent = new Map(draft);
    say("Guardando…");
    try {
      await data.saveFits(changesToSave(rows(), sent));
      // What was changed while saving stays pending.
      for (const [key, row] of sent) if (draft.get(key) === row) draft.delete(key);
      await catalogue.reload();
      say("Cambios guardados.");
    } catch (error) { say(error.message); }
    finally { saving = false; paintPending(); }
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(fitsFile(fits()), null, 2)], { type: "application/json" }));
    link.download = "valequest-equipo.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function upload(file) {
    const read = readFitsFile(await file.text().then(JSON.parse).catch(() => null), catalogue.items(), catalogue.slots());
    if (!read) return say("El archivo no es válido.");
    for (const [key, row] of read) draft.set(key, row);
    paint();
    say("Importado. Falta guardar.");
  }

  // Events ----------------------------------------------------------------------------------------------------
  const actions = {
    dark: () => { view.dark = !view.dark; }, grid: () => { view.grid = !view.grid; }, guides: () => { view.guides = !view.guides; }, alone: () => { view.alone = !view.alone; },
    "zoom-in": () => { view.zoom = Math.min(3, view.zoom + .25); }, "zoom-out": () => { view.zoom = Math.max(.5, view.zoom - .25); },
    save, export: download,
    reset() { draft.set(levelKey(level()), null); paintPending(); paintPreview(); paintControls(); say("Restablecido. Falta guardar."); },
    "copy-item": () => copyFrom(level(view.scope, worn().find(({ id }) => id === $('[data-eq-pick="from-item"]').value))),
    "copy-pose": () => { if (inPose()) copyFrom(level(view.scope, item(), view.pet, $('[data-eq-pick="from-pose"]').value)); },
    "copy-pet": () => { if (inPose()) copyFrom(level(view.scope, item(), otherPet())); },
    "copy-pet-poses": () => { if (inPose()) copy(posesOf(pets[view.pet]).flatMap(pose => {
      const row = fits().get(levelKey(level(view.scope, item(), otherPet(), pose)));
      return row ? [[row, level(view.scope, item(), view.pet, pose)]] : [];
    })); }
  };
  root.addEventListener("click", event => {
    const action = event.target.closest("button[data-eq]")?.dataset.eq;
    if (!action || (!item() && ["reset", "copy-item", "copy-pose", "copy-pet", "copy-pet-poses"].includes(action))) return;
    void actions[action]();
    if (["dark", "grid", "guides", "alone"].includes(action)) paintPreview();
    paintBar();
  });
  root.addEventListener("input", ({ target }) => {
    const { field, factor, eqSlot } = target.dataset;
    if (eqSlot) {
      if (target.checked) view.off.delete(eqSlot); else view.off.add(eqSlot);
      paintPreview();
    }
    if (!field) return;
    if (target.type === "checkbox") return setField(field, target.checked);
    if (target.type === "color") return setField(field, target.value);
    const value = Number.parseFloat(target.value);
    if (Number.isFinite(value)) setField(field, round(value / Number(factor)));
  });
  root.addEventListener("change", ({ target }) => {
    const { eqPick } = target.dataset;
    if (target.name === "eq-pet") { view.pet = target.value; paint(); }
    else if (target.dataset.eq === "ratio") view.ratio = target.checked;
    else if (eqPick === "import") { if (target.files[0]) void upload(target.files[0]); target.value = ""; }
    else if (["pose", "slot", "id", "scope"].includes(eqPick)) { view[eqPick] = target.value; paint(); }
  });
  canvas.addEventListener("pointerdown", event => {
    if (!item() || event.button > 0) return;
    const { x, y } = effective();
    drag = { pointer: event.pointerId, fromX: event.clientX, fromY: event.clientY, x, y, unit: CANVAS / scene.querySelector("svg").getBoundingClientRect().width };
    canvas.focus({ preventScroll: true });
    canvas.classList.add("eq-arrastrando");
    event.preventDefault();
  });
  function moveDragged() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (drag?.toX !== undefined) set({ x: round(drag.x + (drag.toX - drag.fromX) * drag.unit), y: round(drag.y + (drag.toY - drag.fromY) * drag.unit) });
  }
  window.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.pointer) return;
    drag.toX = event.clientX; drag.toY = event.clientY;
    frame ||= requestAnimationFrame(moveDragged);
  });
  const drop = () => { if (frame) moveDragged(); drag = null; canvas.classList.remove("eq-arrastrando"); };
  window.addEventListener("pointerup", drop);
  window.addEventListener("pointercancel", drop);
  canvas.addEventListener("keydown", event => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [];
    if (dx === undefined || !item()) return;
    event.preventDefault();
    const { x, y } = effective(), step = event.shiftKey ? 5 : 1;
    set({ x: round(x + dx * step), y: round(y + dy * step) });
  });
  window.addEventListener("beforeunload", event => { if (draft.size) event.preventDefault(); });

  paint(); paintBar();
  // The catalogue or the saved fits changed.
  return { refresh: paint };
}
