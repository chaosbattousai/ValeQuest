// Vistas del panel adulto: HTML de resumen, avance y juego, con gráficos SVG pequeños. Sin dependencias.
import { escapar as e } from "./dialogs.mjs";
import { outfitOf } from "../models/purchases.mjs";
import { resumenMonedas, textoMonedas } from "../models/coins.mjs";
import { petPortrait } from "./pet-view.mjs";
import { petNames } from "../models/store-model.mjs";

const fecha = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeZone: "America/Guayaquil" });
const fechaCorta = new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" });
const MARCA = "#694297", ERROR = "#b85a0b", SUAVE = "#e3d6f1", EJE = "#cdbfd9";
const barra = (valor, maximo, etiqueta) => `<span class="pv-barra" role="img" aria-label="${e(etiqueta)}"><i style="width:${maximo ? Math.min(100, Math.round(100 * valor / maximo)) : 0}%"></i></span>`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const num = valor => valor === null || valor === undefined ? "—" : String(valor);
const pct = valor => valor === null || valor === undefined ? "Sin datos" : `${valor} %`;

function hace(dias) {
  if (dias === null) return "Aún no practica";
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return `Hace ${dias} días`;
}
function tendencia(cambio, unidad = "puntos") {
  if (cambio === null || cambio === undefined) return "";
  if (cambio === 0) return `<span class="pv-cambio">= igual que el mes pasado</span>`;
  return `<span class="pv-cambio" data-sentido="${cambio > 0 ? "sube" : "baja"}">${cambio > 0 ? "▲ +" : "▼ "}${cambio} ${unidad} <small>vs. el mes pasado</small></span>`;
}

// ---------- Gráficos ----------
export function barrasSemanales(semanas, { alto = 132, etiqueta = "Preguntas por semana" } = {}) {
  if (!semanas.length) return "<p>Aún no hay práctica registrada.</p>";
  const ancho = 560, margen = { i: 30, d: 8, a: 8, b: 22 };
  const maximo = Math.max(10, Math.ceil(Math.max(...semanas.map(s => s.total)) / 10) * 10);
  const paso = (ancho - margen.i - margen.d) / semanas.length, barra = Math.max(4, Math.min(34, paso - 4));
  const y = valor => margen.a + (alto - margen.a - margen.b) * (1 - valor / maximo);
  const marcas = [0, Math.round(maximo / 2), maximo];
  const cuerpo = semanas.map((s, i) => {
    const x = margen.i + i * paso + (paso - barra) / 2, altoA = y(0) - y(s.aciertos), altoE = y(s.aciertos) - y(s.total);
    const texto = `Semana del ${fechaCorta.format(Date.parse(s.lunes))}: ${s.total} respuestas, ${s.aciertos} correctas`;
    return `<g><title>${e(texto)}</title>
      ${s.aciertos ? `<rect x="${x}" y="${y(s.aciertos)}" width="${barra}" height="${Math.max(0, altoA - 1)}" rx="3" fill="${MARCA}"/>` : ""}
      ${s.total - s.aciertos ? `<rect x="${x}" y="${y(s.total)}" width="${barra}" height="${Math.max(0, altoE - (s.aciertos ? 2 : 0))}" rx="3" fill="${ERROR}"/>` : ""}
      ${i % Math.ceil(semanas.length / 6) === 0 || i === semanas.length - 1 ? `<text x="${x + barra / 2}" y="${alto - 6}" text-anchor="middle" class="pv-eje">${e(fechaCorta.format(Date.parse(s.lunes)))}</text>` : ""}</g>`;
  }).join("");
  return `<figure class="pv-grafico"><svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${e(etiqueta)}: ${semanas.map(s => `${s.total}`).join(", ")}">
    ${marcas.map(m => `<line x1="${margen.i}" x2="${ancho - margen.d}" y1="${y(m)}" y2="${y(m)}" stroke="${EJE}" stroke-width="${m === 0 ? 1.2 : .5}"/><text x="${margen.i - 5}" y="${y(m) + 3}" text-anchor="end" class="pv-eje">${m}</text>`).join("")}
    ${cuerpo}</svg>
    <figcaption><span class="pv-leyenda"><i style="background:${MARCA}"></i>Correctas</span><span class="pv-leyenda"><i style="background:${ERROR}"></i>Para repasar</span>${e(etiqueta)}</figcaption></figure>`;
}

export function lineaTiempo(valores, { alto = 110, etiquetas = [], etiqueta = "Evolución", sufijo = " %", ancho = 560, compacto = false } = {}) {
  const puntos = valores.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);
  if (puntos.length < 2) return `<p class="pv-nota">Todavía no hay suficientes semanas para dibujar la evolución.</p>`;
  const margen = compacto ? { i: 6, d: 44, a: 14, b: 8 } : { i: 30, d: 12, a: 20, b: 22 };
  const x = i => margen.i + (ancho - margen.i - margen.d) * (valores.length === 1 ? 0 : i / (valores.length - 1));
  const y = v => margen.a + (alto - margen.a - margen.b) * (1 - v / 100);
  const trazo = []; let abierto = false;
  for (let i = 0; i < valores.length; i++) {
    if (valores[i] === null || valores[i] === undefined) { abierto = false; continue; }
    trazo.push(`${abierto ? "L" : "M"}${x(i).toFixed(1)} ${y(valores[i]).toFixed(1)}`); abierto = true;
  }
  const ultimo = puntos.at(-1);
  return `<figure class="pv-grafico"><svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${e(etiqueta)}: ${valores.map(v => v === null ? "sin datos" : v + sufijo).join(", ")}">
    ${(compacto ? [0, 100] : [0, 50, 100]).map(m => `<line x1="${margen.i}" x2="${ancho - margen.d}" y1="${y(m)}" y2="${y(m)}" stroke="${EJE}" stroke-width="${m === 0 ? 1.2 : .5}"/><text x="${margen.i - 5}" y="${y(m) + 3}" text-anchor="end" class="pv-eje">${compacto ? "" : m}</text>`).join("")}
    <path d="${trazo.join("")}" fill="none" stroke="${MARCA}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${puntos.map(([i, v]) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${MARCA}" stroke="#fffaf2" stroke-width="2"><title>${e(`${etiquetas[i] ?? ""} ${v}${sufijo}`.trim())}</title></circle>`).join("")}
    ${compacto ? `<text x="${x(ultimo[0]) + 9}" y="${y(ultimo[1]) + 4}" class="pv-valor">${ultimo[1]}${sufijo.trim()}</text>`
      : `<text x="${Math.min(ancho - margen.d, x(ultimo[0]) + 2)}" y="${y(ultimo[1]) - 9}" text-anchor="end" class="pv-valor">${ultimo[1]}${sufijo.trim()}</text>`}
    ${compacto ? "" : etiquetas.map((t, i) => i === 0 || i === etiquetas.length - 1 || i % Math.ceil(etiquetas.length / 5) === 0 ? `<text x="${x(i)}" y="${alto - 6}" text-anchor="middle" class="pv-eje">${e(t)}</text>` : "").join("")}</svg>
    <figcaption>${e(etiqueta)}</figcaption></figure>`;
}

function tiraDias(dias) {
  const nivel = n => n === 0 ? 0 : n <= 5 ? 1 : n <= 15 ? 2 : 3;
  return `<figure class="pv-grafico"><div class="pv-dias" role="img" aria-label="Días con práctica en las últimas 4 semanas: ${dias.filter(d => d.n).length} de 28">
    ${dias.map(d => `<span class="pv-dia" data-nivel="${nivel(d.n)}" title="${e(fechaCorta.format(Date.parse(d.fecha)))}: ${d.n} respuestas"></span>`).join("")}</div>
    <figcaption>Últimos 28 días (más oscuro = más preguntas)</figcaption></figure>`;
}

// ---------- Componentes ----------
const tarjeta = (titulo, cuerpo, { sub = "", clase = "", accion = "" } = {}) => `<section class="pa-tarjeta ${clase}">
  <header class="pa-tarjeta-cab"><div><h2>${titulo}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${accion}</header>${cuerpo}</section>`;

const kpi = ({ icono, tono, titulo, valor, detalle = "", grafico = "" }) => `<article class="pa-kpi" data-tono="${tono}">
  <span class="pa-kpi-icono" aria-hidden="true">${icono}</span>
  <div class="pa-kpi-texto"><h3>${e(titulo)}</h3><p class="pa-kpi-valor">${valor}</p>${detalle ? `<p class="pa-kpi-detalle">${detalle}</p>` : ""}</div>${grafico}</article>`;

function miniBarras(valores, etiqueta) {
  if (valores.filter(v => v > 0).length < 2) return "";
  const maximo = Math.max(...valores, 1), ancho = 120, alto = 38, paso = ancho / valores.length;
  return `<svg class="pa-mini" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${e(etiqueta)}: ${valores.join(", ")}">
    ${valores.map((v, i) => `<rect x="${i * paso + 1}" y="${alto - Math.max(2, alto * v / maximo)}" width="${paso - 3}" height="${Math.max(2, alto * v / maximo)}" rx="2" fill="${MARCA}" opacity="${i === valores.length - 1 ? 1 : .45}"/>`).join("")}</svg>`;
}
function miniLinea(valores, etiqueta) {
  const validos = valores.filter(v => v !== null && v !== undefined);
  if (validos.length < 3) return "";
  const ancho = 120, alto = 38, x = i => 3 + (ancho - 6) * i / (valores.length - 1), y = v => 4 + (alto - 8) * (1 - v / 100);
  let d = "", abierto = false;
  valores.forEach((v, i) => { if (v === null || v === undefined) { abierto = false; return; } d += `${abierto ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; abierto = true; });
  const ultimo = valores.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined).at(-1);
  return `<svg class="pa-mini" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${e(etiqueta)}: ${validos.join(", ")}">
    <path d="${d}" fill="none" stroke="${MARCA}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${x(ultimo[0])}" cy="${y(ultimo[1])}" r="3.4" fill="${MARCA}"/></svg>`;
}

const COLORES_DONA = ["#694297", "#e0a526", "#2f8f8a"];
function dona(segmentos, centro, etiqueta) {
  const total = segmentos.reduce((suma, x) => suma + x.valor, 0);
  if (!total) return "<p class=\"pa-nota\">Todavía no hay monedas registradas.</p>";
  const r = 52, c = 2 * Math.PI * r;
  let acumulado = 0;
  const arcos = segmentos.filter(x => x.valor > 0).map(x => {
    const largo = c * x.valor / total, indice = segmentos.indexOf(x);
    const arco = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${COLORES_DONA[indice]}" stroke-width="18" stroke-dasharray="${Math.max(0, largo - 2).toFixed(2)} ${(c - Math.max(0, largo - 2)).toFixed(2)}" stroke-dashoffset="${(-acumulado).toFixed(2)}" transform="rotate(-90 70 70)"><title>${e(`${x.nombre}: ${x.valor}`)}</title></circle>`;
    acumulado += largo;
    return arco;
  }).join("");
  return `<div class="pa-dona"><svg viewBox="0 0 140 140" role="img" aria-label="${e(etiqueta)}: ${segmentos.map(x => `${x.nombre} ${x.valor}`).join(", ")}">${arcos}
    <text x="70" y="68" text-anchor="middle" class="pa-dona-valor">${centro}</text><text x="70" y="84" text-anchor="middle" class="pv-eje">de cobre</text></svg>
    <ul class="pa-leyenda">${segmentos.map((x, i) => `<li><i style="background:${COLORES_DONA[i]}"></i>${e(x.nombre)} <strong>${x.valor}</strong></li>`).join("")}</ul></div>`;
}

// ---------- Pestañas ----------
export function vistaResumen(a, refuerzos) {
  const { actividad, precision } = a;
  const cambioPrecision = precision.previas4 !== null && precision.ultimas4 !== null ? precision.ultimas4 - precision.previas4 : null;
  const ultimas = actividad.semanas.slice(-8);
  const aviso = a.atencion.map(x => `<li data-nivel="${x.nivel}"><span aria-hidden="true">${x.nivel === "aviso" ? "⚠" : "ℹ"}</span> ${e(x.texto)}</li>`).join("");
  const reforzar = refuerzos.slice(0, 4).map(({ materia, tema, info }) =>
    `<li><strong>${e(tema.nombre)}</strong> <span>${e(materia.nombre)}</span><p>${e(info.motivo || "Marcado en una evaluación real.")}</p></li>`).join("");
  return `<div class="pa-kpis" aria-label="Indicadores principales">
      ${kpi({ icono: "🕒", tono: "lila", titulo: "Última práctica", valor: e(hace(actividad.diasDesdeUltima)), detalle: actividad.ultima ? e(fecha.format(actividad.ultima)) : "" })}
      ${kpi({ icono: "📅", tono: "oro", titulo: "Días con práctica", valor: `${actividad.activos28}<small> de 28</small>`, detalle: `${actividad.activos7} en los últimos 7 días` })}
      ${kpi({ icono: "🎯", tono: "verde", titulo: "Precisión del último mes", valor: precision.ultimas4 === null ? "—" : `${precision.ultimas4} %`,
        detalle: cambioPrecision === null ? `${precision.muestras4} respuestas` : tendencia(cambioPrecision), grafico: miniLinea(ultimas.map(s => s.precision), "Precisión por semana") })}
      ${kpi({ icono: "💡", tono: "lila", titulo: "Correctas sin ayuda", valor: precision.sinAyuda === null ? "—" : `${precision.sinAyuda} %`, detalle: "sin usar pistas" })}
      ${kpi({ icono: "⏳", tono: "naranja", titulo: "Esta semana", valor: `${actividad.minutosSemana}<small> min</small>`, detalle: `aprox. · ${actividad.total} respuestas en total`,
        grafico: miniBarras(ultimas.map(s => s.minutos), "Minutos aproximados por semana") })}
    </div>
    <div class="pa-rejilla pa-dos-uno">
      ${tarjeta("Para mirar primero", aviso || reforzar ? `${aviso ? `<ul class="pv-atencion">${aviso}</ul>` : ""}${reforzar ? `<h3>Temas por reforzar</h3><ol class="pv-lista">${reforzar}</ol>` : ""}`
        : "<p class=\"pa-nota\">Todo en orden: no hay alertas ni temas con dificultades registradas todavía.</p>", { sub: "Lo que conviene revisar con ella" })}
      ${tarjeta("Constancia", `${tiraDias(actividad.ultimosDias)}${barrasSemanales(actividad.semanas.slice(-12))}`, { sub: "Cuánto y con qué regularidad practica" })}
    </div>
    ${tarjeta("Materias", `<div class="pv-materias">${a.materias.map(tarjetaMateria).join("")}</div>`, { sub: "Dominio actual y su evolución" })}`;
}

function tarjetaMateria(m) {
  const sinDatos = m.respondidas === 0;
  const grafico = lineaTiempo(m.serie, { alto: 74, ancho: 260, compacto: true, etiquetas: m.semanas.map(l => fechaCorta.format(Date.parse(l))), etiqueta: "Dominio por semana" });
  return `<article class="pv-materia${sinDatos ? " pv-vacia" : ""}"><header><h3>${e(m.nombre)}</h3>
    <p class="pa-kpi-valor">${m.dominio === null ? '<small>Sin evaluar</small>' : `${m.dominio} %`}</p></header>
    ${sinDatos ? "<p class=\"pa-nota\">Aún no ha empezado esta materia.</p>" : `${tendencia(m.cambio)}${grafico}
    <p class="pv-detalle">${barra(m.vistas, m.total, "Preguntas vistas")} ${m.vistas} de ${m.total} preguntas vistas</p>
    <p class="pv-detalle">${m.dominados} de ${m.temas} temas dominados${m.ultima ? ` · última práctica ${e(fechaCorta.format(m.ultima))}` : ""}</p>`}</article>`;
}

export function vistaAvance(a) {
  const { actividad } = a;
  const semanas = actividad.semanas.slice(-26), nombres = semanas.map(s => fechaCorta.format(Date.parse(s.lunes)));
  const conMaterias = a.materias.filter(m => m.respondidas > 0);
  const lista = (titulo, sub, items, vacio, fuerte = false) => tarjeta(titulo, items.length
    ? `<ul class="pv-lista">${items.map(c => `<li>${e(c.nombre)} <small>${fuerte ? `${c.intentos} intentos, los últimos 3 sin errores ni ayudas` : `${plural(c.errores, "error", "errores")} en ${c.intentos} intentos`}</small></li>`).join("")}</ul>`
    : `<p class="pa-nota">${vacio}</p>`, { sub });
  return `<div class="pa-rejilla pa-dos">
      ${tarjeta("Preguntas por semana", barrasSemanales(semanas, { alto: 150, etiqueta: "Preguntas respondidas por semana" }), { sub: "Correctas y para repasar" })}
      ${tarjeta("Precisión semanal", lineaTiempo(semanas.map(s => s.precision), { alto: 150, etiquetas: nombres, etiqueta: "% de respuestas correctas por semana" }), { sub: "Con pocas respuestas en una semana el porcentaje varía mucho" })}
    </div>
    ${tarjeta("Por materia", conMaterias.length ? conMaterias.map(m => `<details class="pv-detalle-materia" open><summary><strong>${e(m.nombre)}</strong>
      <span>Dominio ${pct(m.dominio)} · precisión del mes ${pct(m.precision4)} · ${m.vistas}/${m.total} preguntas vistas</span></summary>
      <table class="pv-tabla"><thead><tr><th>Tema</th><th>Dominio</th><th>Preguntas vistas</th><th>Errores</th></tr></thead><tbody>
      ${m.temasDetalle.filter(t => t.muestras > 0).map(t => `<tr><th scope="row">${e(t.tema.nombre)}</th><td>${t.dominio === null ? "Sin evaluar" : `${barra(t.dominio, 100, `Dominio ${t.dominio} %`)} ${t.dominio} %`}</td>
        <td>${t.vistas}/${t.total}</td><td>${t.errores}</td></tr>`).join("")}</tbody></table>
      ${m.temasDetalle.some(t => t.muestras === 0) ? `<details class="pv-sin-empezar"><summary>${plural(m.temasDetalle.filter(t => t.muestras === 0).length, "tema sin empezar", "temas sin empezar")}</summary>
        <ul class="pv-lista">${m.temasDetalle.filter(t => t.muestras === 0).map(t => `<li>${e(t.tema.nombre)} <small>${t.total} preguntas</small></li>`).join("")}</ul></details>` : ""}</details>`).join("")
      : "<p class=\"pa-nota\">Aún no hay temas practicados.</p>", { sub: "Temas con práctica" })}
    <div class="pa-rejilla pa-dos">
      ${lista("Se le dan bien", "Tres aciertos seguidos sin ayuda", a.fuertes, "Aún no hay conceptos con tres aciertos seguidos sin ayuda.", true)}
      ${lista("Le cuestan", "Al menos 2 errores y la última respuesta incorrecta", a.debiles, "No hay conceptos con errores repetidos.")}
    </div>
    ${tarjeta("Preguntas donde más se atora", a.dificiles.length ? `<ol class="pv-lista">${a.dificiles.map(p => `<li>${e(p.enunciado)}<p class="pv-detalle">${e(p.tema)} · ${plural(p.errores, "error", "errores")} en ${p.intentos} intentos</p></li>`).join("")}</ol>`
      : "<p class=\"pa-nota\">Ninguna pregunta se ha fallado más de una vez.</p>", { sub: "Las más falladas" })}
    ${tarjeta("Simulacros y jefes", a.simulacros.length ? `<ul class="pv-lista">${a.simulacros.slice().reverse().slice(0, 10).map(s => `<li>${e(fecha.format(Date.parse(s.fecha)))} · ${e(s.tipo === "jefe" ? "Jefe" : s.tipo === "dragon" ? "Dragón" : "Simulacro")}
      ${barra(s.porcentaje ?? 0, 100, `${s.porcentaje} %`)} <strong>${s.aciertos}/${s.total} (${pct(s.porcentaje)})</strong>${s.caido ? " · se quedó sin corazones" : ""}</li>`).join("")}</ul>`
      : "<p class=\"pa-nota\">Todavía no hay simulacros ni jefes terminados.</p>", { sub: "Los 10 más recientes" })}`;
}

export function vistaJuego(a, datos, { mascotas, catalogo }) {
  const { oro } = a;
  const nombres = new Map(catalogo.map(x => [x.id, x.name]));
  const ajustes = datos.ajustesOro ?? [];
  const retratos = catalogo.length ? Object.entries(petNames).map(([id, nombre]) =>
    `<figure class="pv-mascota">${petPortrait(mascotas[id], "idle", outfitOf(datos, id), catalogo, { alt: `${nombre} con su equipo actual` })}<figcaption>${nombre}</figcaption></figure>`).join("")
    : "<p class=\"pa-nota\">Cargando el catálogo para mostrar el equipo…</p>";
  return `<div class="pa-kpis">
      ${kpi({ icono: "🪙", tono: "oro", titulo: "Saldo", valor: `${resumenMonedas(oro.saldo)}`, detalle: `ganado ${resumenMonedas(oro.total)} · gastado ${resumenMonedas(oro.gastado)}` })}
      ${kpi({ icono: "❓", tono: "lila", titulo: "Por preguntas", valor: `${resumenMonedas(oro.porPreguntas)}`, detalle: "1 de cobre por acierto nuevo" })}
      ${kpi({ icono: "🐉", tono: "verde", titulo: "Bonos de estudio", valor: `${resumenMonedas(oro.bonos)}`, detalle: `${oro.repasos} repasos · ${oro.misiones} misiones · ${oro.golems} gólems · ${oro.dragones} dragones · ${oro.combates} combates` })}
      ${kpi({ icono: "🎁", tono: "naranja", titulo: "Repuesto por adultos", valor: `${resumenMonedas(oro.repuesto)}`, detalle: plural(ajustes.length, "ajuste", "ajustes") })}
    </div>
    <div class="pa-rejilla pa-dos">
      ${tarjeta("Cómo van vestidos", `<div class="pv-mascotas">${retratos}</div>`, { sub: "Equipo actual de cada uno" })}
      ${tarjeta("Origen de las monedas", dona([{ nombre: "Por preguntas", valor: oro.porPreguntas }, { nombre: "Bonos de estudio", valor: oro.bonos }, { nombre: "Repuesto por adultos", valor: oro.repuesto }], oro.total, "Origen de las monedas"), { sub: "De dónde viene lo que ha ganado" })}
    </div>
    ${tarjeta("Compras", `${oro.compras.length ? `<ul class="pv-lista">${oro.compras.map(c => `<li>${e(nombres.get(c.accesorio) ?? c.accesorio)} <small>${textoMonedas(c.precio)} · ${e(fecha.format(c.momento))}</small></li>`).join("")}</ul>` : "<p class=\"pa-nota\">Aún no ha comprado accesorios.</p>"}`, { sub: "Accesorios que ha adquirido" })}`;
}

const porcentajeNota = (valor, maximo) => Math.round(100 * valor / maximo);
export function vistaNotas(datos, modulos, puedeEditar) {
  const notas = [...(datos.notasReales ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!notas.length) return "<p>Aún no hay notas reales registradas.</p>";
  return `<ul class="panel-lista">${notas.map(nota => {
    const simulacro = (datos.simulacros ?? []).filter(i => i.seleccion.length === 1 && i.seleccion[0] === nota.capituloId && i.temasElegidos === undefined
      && typeof i.fecha === "string" && i.fecha.slice(0, 10) <= nota.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    const comparacion = simulacro ? `Simulacro anterior ${porcentajeNota(simulacro.preguntas.filter(p => p.correcta).length, simulacro.preguntas.length)} %` : "Sin simulacro comparable";
    return `<li><strong>${e(modulos.get(nota.capituloId)?.etiqueta ?? nota.capituloId)}</strong> · ${e(nota.fecha)} · ${e(nota.formato)}
      <p>Nota real ${e(nota.nota)}/${e(nota.maximo)} (${porcentajeNota(nota.nota, nota.maximo)} %) · ${comparacion}</p>
      ${nota.observaciones ? `<p>${e(nota.observaciones)}</p>` : ""}
      ${puedeEditar ? `<button type="button" data-nota="${e(nota.id)}">Editar nota</button> <button type="button" data-delete-grade="${e(nota.id)}">Eliminar nota</button>` : ""}</li>`;
  }).join("")}</ul>`;
}

export function adjustmentsView(adjustments) {
  if (!adjustments.length) return "";
  return `<h3>Reposiciones</h3><ul class="pv-lista">${[...adjustments].reverse().map(x => `<li>+${textoMonedas(x.cantidad)} · ${e(x.motivo)} · ${e(fecha.format(x.momento))}
    <button type="button" data-edit-adjustment="${e(x.id)}">Editar</button> <button type="button" data-delete-adjustment="${e(x.id)}">Eliminar</button></li>`).join("")}</ul>`;
}
