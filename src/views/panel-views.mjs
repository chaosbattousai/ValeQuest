// Views of the adult panel: HTML of summary, progress and game, with small SVG charts. No dependencies.
import { escape as e } from "./dialogs.mjs";
import { outfitOf } from "../models/purchases.mjs";
import { coinsSummary, coinsText } from "../models/coins.mjs";
import { petPortrait } from "./pet-view.mjs";
import { petNames } from "../models/store-model.mjs";

const date = new Intl.DateTimeFormat("is-EC", { dateStyle: "medium", timeZone: "America/Guayaquil" });
const shortDate = new Intl.DateTimeFormat("is-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" });
const BRAND = "#694297", ERROR = "#b85a0b", SMOOTH = "#e3d6f1", AXIS = "#cdbfd9";
const bar = (value, max, label) => `<span class="pv-bar" role="img" aria-label="${e(label)}"><i style="width:${max ? Math.min(100, Math.round(100 * value / max)) : 0}%"></i></span>`;
const plural = (n, one, several) => `${n} ${n === 1 ? one : several}`;
const num = value => value === null || value === undefined ? "—" : String(value);
const pct = value => value === null || value === undefined ? "Sin datos" : `${value} %`;

function ago(days) {
  if (days === null) return "Aún no practica";
  if (days === 0) return "Hoy";
  if (days === 1) return "Ayer";
  return `Hace ${days} días`;
}
function trend(change, unit = "puntos") {
  if (change === null || change === undefined) return "";
  if (change === 0) return `<span class="pv-change">= igual que el mes pasado</span>`;
  return `<span class="pv-change" data-direction="${change > 0 ? "up" : "down"}">${change > 0 ? "▲ +" : "▼ "}${change} ${unit} <small>vs. el mes pasado</small></span>`;
}

// ---------- Charts ----------
export function weeklyBars(weeks, { high = 132, label = "Preguntas por semana" } = {}) {
  if (!weeks.length) return "<p>Aún no hay práctica registrada.</p>";
  const width = 560, margin = { i: 30, d: 8, a: 8, b: 22 };
  const max = Math.max(10, Math.ceil(Math.max(...weeks.map(s => s.total)) / 10) * 10);
  const step = (width - margin.i - margin.d) / weeks.length, bar = Math.max(4, Math.min(34, step - 4));
  const y = value => margin.a + (high - margin.a - margin.b) * (1 - value / max);
  const marks = [0, Math.round(max / 2), max];
  const body = weeks.map((s, i) => {
    const x = margin.i + i * step + (step - bar) / 2, heightA = y(0) - y(s.rightCount), heightE = y(s.rightCount) - y(s.total);
    const text = `Semana del ${shortDate.format(Date.parse(s.monday))}: ${s.total} respuestas, ${s.rightCount} correctas`;
    return `<g><title>${e(text)}</title>
      ${s.rightCount ? `<rect x="${x}" y="${y(s.rightCount)}" width="${bar}" height="${Math.max(0, heightA - 1)}" rx="3" fill="${BRAND}"/>` : ""}
      ${s.total - s.rightCount ? `<rect x="${x}" y="${y(s.total)}" width="${bar}" height="${Math.max(0, heightE - (s.rightCount ? 2 : 0))}" rx="3" fill="${ERROR}"/>` : ""}
      ${i % Math.ceil(weeks.length / 6) === 0 || i === weeks.length - 1 ? `<text x="${x + bar / 2}" y="${high - 6}" text-anchor="middle" class="pv-axis">${e(shortDate.format(Date.parse(s.monday)))}</text>` : ""}</g>`;
  }).join("");
  return `<figure class="pv-chart"><svg viewBox="0 0 ${width} ${high}" role="img" aria-label="${e(label)}: ${weeks.map(s => `${s.total}`).join(", ")}">
    ${marks.map(m => `<line x1="${margin.i}" x2="${width - margin.d}" y1="${y(m)}" y2="${y(m)}" stroke="${AXIS}" stroke-width="${m === 0 ? 1.2 : .5}"/><text x="${margin.i - 5}" y="${y(m) + 3}" text-anchor="end" class="pv-axis">${m}</text>`).join("")}
    ${body}</svg>
    <figcaption><span class="pv-legend"><i style="background:${BRAND}"></i>Correctas</span><span class="pv-legend"><i style="background:${ERROR}"></i>Para repasar</span>${e(label)}</figcaption></figure>`;
}

export function timeline(values, { high = 110, labels = [], label = "Evolución", suffix = " %", width = 560, compact = false } = {}) {
  const points = values.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);
  if (points.length < 2) return `<p class="pv-grade">Todavía no hay suficientes semanas para dibujar la evolución.</p>`;
  const margin = compact ? { i: 6, d: 44, a: 14, b: 8 } : { i: 30, d: 12, a: 20, b: 22 };
  const x = i => margin.i + (width - margin.i - margin.d) * (values.length === 1 ? 0 : i / (values.length - 1));
  const y = v => margin.a + (high - margin.a - margin.b) * (1 - v / 100);
  const stroke = []; let open = false;
  for (let i = 0; i < values.length; i++) {
    if (values[i] === null || values[i] === undefined) { open = false; continue; }
    stroke.push(`${open ? "L" : "M"}${x(i).toFixed(1)} ${y(values[i]).toFixed(1)}`); open = true;
  }
  const last = points.at(-1);
  return `<figure class="pv-chart"><svg viewBox="0 0 ${width} ${high}" role="img" aria-label="${e(label)}: ${values.map(v => v === null ? "sin datos" : v + suffix).join(", ")}">
    ${(compact ? [0, 100] : [0, 50, 100]).map(m => `<line x1="${margin.i}" x2="${width - margin.d}" y1="${y(m)}" y2="${y(m)}" stroke="${AXIS}" stroke-width="${m === 0 ? 1.2 : .5}"/><text x="${margin.i - 5}" y="${y(m) + 3}" text-anchor="end" class="pv-axis">${compact ? "" : m}</text>`).join("")}
    <path d="${stroke.join("")}" fill="none" stroke="${BRAND}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${points.map(([i, v]) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${BRAND}" stroke="#fffaf2" stroke-width="2"><title>${e(`${labels[i] ?? ""} ${v}${suffix}`.trim())}</title></circle>`).join("")}
    ${compact ? `<text x="${x(last[0]) + 9}" y="${y(last[1]) + 4}" class="pv-value">${last[1]}${suffix.trim()}</text>`
      : `<text x="${Math.min(width - margin.d, x(last[0]) + 2)}" y="${y(last[1]) - 9}" text-anchor="end" class="pv-value">${last[1]}${suffix.trim()}</text>`}
    ${compact ? "" : labels.map((t, i) => i === 0 || i === labels.length - 1 || i % Math.ceil(labels.length / 5) === 0 ? `<text x="${x(i)}" y="${high - 6}" text-anchor="middle" class="pv-axis">${e(t)}</text>` : "").join("")}</svg>
    <figcaption>${e(label)}</figcaption></figure>`;
}

function dayStrip(days) {
  const level = n => n === 0 ? 0 : n <= 5 ? 1 : n <= 15 ? 2 : 3;
  return `<figure class="pv-chart"><div class="pv-days" role="img" aria-label="Días con práctica en las últimas 4 semanas: ${days.filter(d => d.n).length} de 28">
    ${days.map(d => `<span class="pv-day" data-level="${level(d.n)}" title="${e(shortDate.format(Date.parse(d.date)))}: ${d.n} respuestas"></span>`).join("")}</div>
    <figcaption>Últimos 28 días (más oscuro = más preguntas)</figcaption></figure>`;
}

// ---------- Componentes ----------
const card = (title, body, { sub = "", cssClass = "", action = "" } = {}) => `<section class="pa-card ${cssClass}">
  <header class="pa-card-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${action}</header>${body}</section>`;

const kpi = ({ icon, tone, title, value, detail = "", chart = "" }) => `<article class="pa-kpi" data-tone="${tone}">
  <span class="pa-kpi-icon" aria-hidden="true">${icon}</span>
  <div class="pa-kpi-text"><h3>${e(title)}</h3><p class="pa-kpi-value">${value}</p>${detail ? `<p class="pa-kpi-detail">${detail}</p>` : ""}</div>${chart}</article>`;

function miniBars(values, label) {
  if (values.filter(v => v > 0).length < 2) return "";
  const max = Math.max(...values, 1), width = 120, high = 38, step = width / values.length;
  return `<svg class="pa-mini" viewBox="0 0 ${width} ${high}" role="img" aria-label="${e(label)}: ${values.join(", ")}">
    ${values.map((v, i) => `<rect x="${i * step + 1}" y="${high - Math.max(2, high * v / max)}" width="${step - 3}" height="${Math.max(2, high * v / max)}" rx="2" fill="${BRAND}" opacity="${i === values.length - 1 ? 1 : .45}"/>`).join("")}</svg>`;
}
function miniLine(values, label) {
  const valid = values.filter(v => v !== null && v !== undefined);
  if (valid.length < 3) return "";
  const width = 120, high = 38, x = i => 3 + (width - 6) * i / (values.length - 1), y = v => 4 + (high - 8) * (1 - v / 100);
  let d = "", open = false;
  values.forEach((v, i) => { if (v === null || v === undefined) { open = false; return; } d += `${open ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; open = true; });
  const last = values.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined).at(-1);
  return `<svg class="pa-mini" viewBox="0 0 ${width} ${high}" role="img" aria-label="${e(label)}: ${valid.join(", ")}">
    <path d="${d}" fill="none" stroke="${BRAND}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="3.4" fill="${BRAND}"/></svg>`;
}

const DONUT_COLORS = ["#694297", "#e0a526", "#2f8f8a"];
function donut(segments, center, label) {
  const total = segments.reduce((sum, x) => sum + x.value, 0);
  if (!total) return "<p class=\"pa-grade\">Todavía no hay monedas registradas.</p>";
  const r = 52, c = 2 * Math.PI * r;
  let running = 0;
  const arcs = segments.filter(x => x.value > 0).map(x => {
    const long = c * x.value / total, index = segments.indexOf(x);
    const arc = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${DONUT_COLORS[index]}" stroke-width="18" stroke-dasharray="${Math.max(0, long - 2).toFixed(2)} ${(c - Math.max(0, long - 2)).toFixed(2)}" stroke-dashoffset="${(-running).toFixed(2)}" transform="rotate(-90 70 70)"><title>${e(`${x.name}: ${x.value}`)}</title></circle>`;
    running += long;
    return arc;
  }).join("");
  return `<div class="pa-donut"><svg viewBox="0 0 140 140" role="img" aria-label="${e(label)}: ${segments.map(x => `${x.name} ${x.value}`).join(", ")}">${arcs}
    <text x="70" y="68" text-anchor="middle" class="pa-donut-value">${center}</text><text x="70" y="84" text-anchor="middle" class="pv-axis">de cobre</text></svg>
    <ul class="pa-legend">${segments.map((x, i) => `<li><i style="background:${DONUT_COLORS[i]}"></i>${e(x.name)} <strong>${x.value}</strong></li>`).join("")}</ul></div>`;
}

// ---------- Tabs ----------
export function summaryView(a, reinforcements) {
  const { activity, precision } = a;
  const precisionChange = precision.previous4 !== null && precision.last4 !== null ? precision.last4 - precision.previous4 : null;
  const last = activity.weeks.slice(-8);
  const notice = a.attention.map(x => `<li data-level="${x.level}"><span aria-hidden="true">${x.level === "notice" ? "⚠" : "ℹ"}</span> ${e(x.text)}</li>`).join("");
  const reinforce = reinforcements.slice(0, 4).map(({ subject, topic, info }) =>
    `<li><strong>${e(topic.name)}</strong> <span>${e(subject.name)}</span><p>${e(info.reason || "Marcado en una evaluación real.")}</p></li>`).join("");
  return `<div class="pa-kpis" aria-label="Indicadores principales">
      ${kpi({ icon: "🕒", tone: "lila", title: "Última práctica", value: e(ago(activity.daysSinceLast)), detail: activity.last ? e(date.format(activity.last)) : "" })}
      ${kpi({ icon: "📅", tone: "gold", title: "Días con práctica", value: `${activity.activeDays28}<small> de 28</small>`, detail: `${activity.activeDays7} en los últimos 7 días` })}
      ${kpi({ icon: "🎯", tone: "green", title: "Precisión del último mes", value: precision.last4 === null ? "—" : `${precision.last4} %`,
        detail: precisionChange === null ? `${precision.samples4} respuestas` : trend(precisionChange), chart: miniLine(last.map(s => s.precision), "Precisión por semana") })}
      ${kpi({ icon: "💡", tone: "lila", title: "Correctas sin ayuda", value: precision.withoutHelp === null ? "—" : `${precision.withoutHelp} %`, detail: "sin usar pistas" })}
      ${kpi({ icon: "⏳", tone: "orange", title: "Esta semana", value: `${activity.weekMinutes}<small> min</small>`, detail: `aprox. · ${activity.total} respuestas en total`,
        chart: miniBars(last.map(s => s.minutes), "Minutos aproximados por semana") })}
    </div>
    <div class="pa-grid pa-two-one">
      ${card("Para mirar primero", notice || reinforce ? `${notice ? `<ul class="pv-attention">${notice}</ul>` : ""}${reinforce ? `<h3>Temas por reforzar</h3><ol class="pv-list">${reinforce}</ol>` : ""}`
        : "<p class=\"pa-grade\">Todo en orden: no hay alertas ni temas con dificultades registradas todavía.</p>", { sub: "Lo que conviene revisar con ella" })}
      ${card("Constancia", `${dayStrip(activity.lastDays)}${weeklyBars(activity.weeks.slice(-12))}`, { sub: "Cuánto y con qué regularidad practica" })}
    </div>
    ${card("Materias", `<div class="pv-subjects">${a.subjects.map(subjectCard).join("")}</div>`, { sub: "Dominio actual y su evolución" })}`;
}

function subjectCard(m) {
  const withoutData = m.answered === 0;
  const chart = timeline(m.points, { high: 74, width: 260, compact: true, labels: m.weeks.map(l => shortDate.format(Date.parse(l))), label: "Dominio por semana" });
  return `<article class="pv-subject${withoutData ? " pv-empty" : ""}"><header><h3>${e(m.name)}</h3>
    <p class="pa-kpi-value">${m.mastery === null ? '<small>Sin evaluar</small>' : `${m.mastery} %`}</p></header>
    ${withoutData ? "<p class=\"pa-grade\">Aún no ha empezado esta materia.</p>" : `${trend(m.change)}${chart}
    <p class="pv-detail">${bar(m.seen, m.total, "Preguntas vistas")} ${m.seen} de ${m.total} preguntas vistas</p>
    <p class="pv-detail">${m.masteredCount} de ${m.topics} temas dominados${m.last ? ` · última práctica ${e(shortDate.format(m.last))}` : ""}</p>`}</article>`;
}

export function progressView(a) {
  const { activity } = a;
  const weeks = activity.weeks.slice(-26), names = weeks.map(s => shortDate.format(Date.parse(s.monday)));
  const withSubjects = a.subjects.filter(m => m.answered > 0);
  const list = (title, sub, items, empty, strong = false) => card(title, items.length
    ? `<ul class="pv-list">${items.map(c => `<li>${e(c.name)} <small>${strong ? `${c.attempts} intentos, los últimos 3 sin errores ni ayudas` : `${plural(c.errors, "error", "errores")} en ${c.attempts} intentos`}</small></li>`).join("")}</ul>`
    : `<p class="pa-grade">${empty}</p>`, { sub });
  return `<div class="pa-grid pa-two">
      ${card("Preguntas por semana", weeklyBars(weeks, { high: 150, label: "Preguntas respondidas por semana" }), { sub: "Correctas y para repasar" })}
      ${card("Precisión semanal", timeline(weeks.map(s => s.precision), { high: 150, labels: names, label: "% de respuestas correctas por semana" }), { sub: "Con pocas respuestas en una semana el porcentaje varía mucho" })}
    </div>
    ${card("Por materia", withSubjects.length ? withSubjects.map(m => `<details class="pv-detail-subject" open><summary><strong>${e(m.name)}</strong>
      <span>Dominio ${pct(m.mastery)} · precisión del mes ${pct(m.precision4)} · ${m.seen}/${m.total} preguntas vistas</span></summary>
      <table class="pv-table"><thead><tr><th>Tema</th><th>Dominio</th><th>Preguntas vistas</th><th>Errores</th></tr></thead><tbody>
      ${m.topicDetails.filter(t => t.samples > 0).map(t => `<tr><th scope="row">${e(t.topic.name)}</th><td>${t.mastery === null ? "Sin evaluar" : `${bar(t.mastery, 100, `Dominio ${t.mastery} %`)} ${t.mastery} %`}</td>
        <td>${t.seen}/${t.total}</td><td>${t.errors}</td></tr>`).join("")}</tbody></table>
      ${m.topicDetails.some(t => t.samples === 0) ? `<details class="pv-without-starting"><summary>${plural(m.topicDetails.filter(t => t.samples === 0).length, "tema sin empezar", "temas sin empezar")}</summary>
        <ul class="pv-list">${m.topicDetails.filter(t => t.samples === 0).map(t => `<li>${e(t.topic.name)} <small>${t.total} preguntas</small></li>`).join("")}</ul></details>` : ""}</details>`).join("")
      : "<p class=\"pa-grade\">Aún no hay temas practicados.</p>", { sub: "Temas con práctica" })}
    <div class="pa-grid pa-two">
      ${list("Se le dan bien", "Tres aciertos seguidos sin ayuda", a.strongConcepts, "Aún no hay conceptos con tres aciertos seguidos sin ayuda.", true)}
      ${list("Le cuestan", "Al menos 2 errores y la última respuesta incorrecta", a.weakConcepts, "No hay conceptos con errores repetidos.")}
    </div>
    ${card("Preguntas donde más se atora", a.hard.length ? `<ol class="pv-list">${a.hard.map(p => `<li>${e(p.statement)}<p class="pv-detail">${e(p.topic)} · ${plural(p.errors, "error", "errores")} en ${p.attempts} intentos</p></li>`).join("")}</ol>`
      : "<p class=\"pa-grade\">Ninguna pregunta se ha fallado más de una vez.</p>", { sub: "Las más falladas" })}
    ${card("Simulacros y jefes", a.exams.length ? `<ul class="pv-list">${a.exams.slice().reverse().slice(0, 10).map(s => `<li>${e(date.format(Date.parse(s.date)))} · ${e(s.type === "boss" ? "Jefe" : s.type === "dragon" ? "Dragón" : "Simulacro")}
      ${bar(s.percent ?? 0, 100, `${s.percent} %`)} <strong>${s.rightCount}/${s.total} (${pct(s.percent)})</strong>${s.fallen ? " · se quedó sin corazones" : ""}</li>`).join("")}</ul>`
      : "<p class=\"pa-grade\">Todavía no hay simulacros ni jefes terminados.</p>", { sub: "Los 10 más recientes" })}`;
}

export function gameView(a, data, { pets, catalogue }) {
  const { gold } = a;
  const names = new Map(catalogue.map(x => [x.id, x.name]));
  const adjustments = data.coinAdjustments ?? [];
  const portraits = catalogue.length ? Object.entries(petNames).map(([id, name]) =>
    `<figure class="pv-pet">${petPortrait(pets[id], "idle", outfitOf(data, id), catalogue, { alt: `${name} con su equipo actual` })}<figcaption>${name}</figcaption></figure>`).join("")
    : "<p class=\"pa-grade\">Cargando el catálogo para mostrar el equipo…</p>";
  return `<div class="pa-kpis">
      ${kpi({ icon: "🪙", tone: "gold", title: "Saldo", value: `${coinsSummary(gold.balance)}`, detail: `ganado ${coinsSummary(gold.total)} · gastado ${coinsSummary(gold.spent)}` })}
      ${kpi({ icon: "❓", tone: "lila", title: "Por preguntas", value: `${coinsSummary(gold.byQuestions)}`, detail: "1 de cobre por acierto nuevo" })}
      ${kpi({ icon: "🐉", tone: "green", title: "Bonos de estudio", value: `${coinsSummary(gold.bonuses)}`, detail: `${gold.reviews} repasos · ${gold.missions} misiones · ${gold.golems} gólems · ${gold.dragons} dragones · ${gold.fights} combates` })}
      ${kpi({ icon: "🎁", tone: "orange", title: "Repuesto por adultos", value: `${coinsSummary(gold.restored)}`, detail: plural(adjustments.length, "ajuste", "ajustes") })}
    </div>
    <div class="pa-grid pa-two">
      ${card("Cómo van vestidos", `<div class="pv-pets">${portraits}</div>`, { sub: "Equipo actual de cada uno" })}
      ${card("Origen de las monedas", donut([{ name: "Por preguntas", value: gold.byQuestions }, { name: "Bonos de estudio", value: gold.bonuses }, { name: "Repuesto por adultos", value: gold.restored }], gold.total, "Origen de las monedas"), { sub: "De dónde viene lo que ha ganado" })}
    </div>
    ${card("Compras", `${gold.purchases.length ? `<ul class="pv-list">${gold.purchases.map(c => `<li>${e(names.get(c.accessory) ?? c.accessory)} <small>${coinsText(c.price)} · ${e(date.format(c.moment))}</small></li>`).join("")}</ul>` : "<p class=\"pa-grade\">Aún no ha comprado accesorios.</p>"}`, { sub: "Accesorios que ha adquirido" })}`;
}

const gradePercent = (value, max) => Math.round(100 * value / max);
export function gradesView(data, modules, canEdit) {
  const grades = [...(data.schoolGrades ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  if (!grades.length) return "<p>Aún no hay notas reales registradas.</p>";
  return `<ul class="panel-list">${grades.map(grade => {
    const exam = (data.exams ?? []).filter(i => i.selection.length === 1 && i.selection[0] === grade.termId && i.chosenTopics === undefined
      && typeof i.date === "string" && i.date.slice(0, 10) <= grade.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    const comparison = exam ? `Simulacro anterior ${gradePercent(exam.questions.filter(p => p.correct).length, exam.questions.length)} %` : "Sin simulacro comparable";
    return `<li><strong>${e(modules.get(grade.termId)?.label ?? grade.termId)}</strong> · ${e(grade.date)} · ${e(grade.format)}
      <p>Nota real ${e(grade.grade)}/${e(grade.max)} (${gradePercent(grade.grade, grade.max)} %) · ${comparison}</p>
      ${grade.remarks ? `<p>${e(grade.remarks)}</p>` : ""}
      ${canEdit ? `<button type="button" data-grade="${e(grade.id)}">Editar nota</button> <button type="button" data-delete-grade="${e(grade.id)}">Eliminar nota</button>` : ""}</li>`;
  }).join("")}</ul>`;
}

export function adjustmentsView(adjustments) {
  if (!adjustments.length) return "";
  return `<h3>Reposiciones</h3><ul class="pv-list">${[...adjustments].reverse().map(x => `<li>+${coinsText(x.count)} · ${e(x.reason)} · ${e(date.format(x.moment))}
    <button type="button" data-edit-adjustment="${e(x.id)}">Editar</button> <button type="button" data-delete-adjustment="${e(x.id)}">Eliminar</button></li>`).join("")}</ul>`;
}
