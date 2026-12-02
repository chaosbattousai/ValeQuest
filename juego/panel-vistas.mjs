// Vistas del panel adulto: HTML de resumen, avance y juego, con gráficos SVG pequeños. Sin dependencias.
import { escapar as e } from "./ayudas.mjs";
import { retratoMascota, nombresMascotas, equipoMascota } from "./accesorios.mjs";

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

const tarjeta = (titulo, valor, detalle = "") => `<div class="pv-kpi"><h3>${e(titulo)}</h3><p class="pv-valor-grande">${valor}</p>${detalle ? `<p class="pv-detalle">${detalle}</p>` : ""}</div>`;

// ---------- Pestañas ----------
export function vistaResumen(a, refuerzos) {
  const { actividad, precision } = a;
  const cambioPrecision = precision.previas4 !== null && precision.ultimas4 !== null ? precision.ultimas4 - precision.previas4 : null;
  const aviso = a.atencion.map(x => `<li data-nivel="${x.nivel}"><span aria-hidden="true">${x.nivel === "aviso" ? "⚠" : "ℹ"}</span> ${e(x.texto)}</li>`).join("");
  const reforzar = refuerzos.slice(0, 4).map(({ materia, tema, info }) =>
    `<li><strong>${e(tema.nombre)}</strong> <span>${e(materia.nombre)}</span><p>${e(info.motivo || "Marcado en una evaluación real.")}</p></li>`).join("");
  return `<section class="pv-kpis" aria-label="Indicadores principales">
      ${tarjeta("Última práctica", e(hace(actividad.diasDesdeUltima)), actividad.ultima ? e(fecha.format(actividad.ultima)) : "")}
      ${tarjeta("Días con práctica", `${actividad.activos28}<small> de 28</small>`, `${actividad.activos7} en los últimos 7 días`)}
      ${tarjeta("Precisión (último mes)", precision.ultimas4 === null ? "—" : `${precision.ultimas4} %`, cambioPrecision === null ? `${precision.muestras4} respuestas` : tendencia(cambioPrecision))}
      ${tarjeta("Sin ayuda", precision.sinAyuda === null ? "—" : `${precision.sinAyuda} %`, "correctas sin usar pistas")}
      ${tarjeta("Esta semana", `${actividad.minutosSemana}<small> min</small>`, `aprox. · ${actividad.total} respuestas en total`)}
    </section>
    <section class="pv-doble"><div><h2>Para mirar primero</h2>
      ${aviso || reforzar ? `${aviso ? `<ul class="pv-atencion">${aviso}</ul>` : ""}${reforzar ? `<h3>Temas por reforzar</h3><ol class="pv-lista">${reforzar}</ol>` : ""}`
        : "<p>Todo en orden: no hay alertas ni temas con dificultades registradas todavía.</p>"}</div>
      <div><h2>Constancia</h2>${tiraDias(actividad.ultimosDias)}${barrasSemanales(actividad.semanas.slice(-12))}</div></section>
    <section><h2>Materias</h2><div class="pv-materias">${a.materias.map(tarjetaMateria).join("")}</div></section>`;
}

function tarjetaMateria(m) {
  const sinDatos = m.respondidas === 0;
  return `<article class="pv-materia${sinDatos ? " pv-vacia" : ""}"><header><h3>${e(m.nombre)}</h3>
    <p class="pv-valor-grande">${m.dominio === null ? '<small>Sin evaluar</small>' : `${m.dominio} %`}</p></header>
    ${sinDatos ? "<p class=\"pv-nota\">Aún no ha empezado esta materia.</p>" : `${tendencia(m.cambio)}
    ${lineaTiempo(m.serie, { alto: 74, ancho: 260, compacto: true, etiquetas: m.semanas.map(l => fechaCorta.format(Date.parse(l))), etiqueta: "Dominio por semana" })}
    <p class="pv-detalle">${barra(m.vistas, m.total, "Preguntas vistas")} ${m.vistas} de ${m.total} preguntas vistas</p>
    <p class="pv-detalle">${m.dominados} de ${m.temas} temas dominados${m.ultima ? ` · última práctica ${e(fechaCorta.format(m.ultima))}` : ""}</p>`}</article>`;
}

export function vistaAvance(a) {
  const { actividad } = a;
  const conMaterias = a.materias.filter(m => m.respondidas > 0);
  const lista = (titulo, items, vacio, nota, fuerte = false) => `<div><h3>${titulo}</h3>${items.length ? `<ul class="pv-lista">${items.map(c => `<li>${e(c.nombre)} <small>${fuerte ? `${c.intentos} intentos, los últimos 3 sin errores ni ayudas` : `${plural(c.errores, "error", "errores")} en ${c.intentos} intentos`}</small></li>`).join("")}</ul>` : `<p class="pv-nota">${vacio}</p>`}${nota ? `<p class="pv-nota">${nota}</p>` : ""}</div>`;
  return `<section class="pv-doble"><div><h2>Evolución a lo largo del año</h2>
      ${barrasSemanales(actividad.semanas.slice(-26), { alto: 150, etiqueta: "Preguntas respondidas por semana" })}</div>
      <div><h2>&nbsp;</h2>${lineaTiempo(actividad.semanas.slice(-26).map(s => s.precision), { alto: 150, etiquetas: actividad.semanas.slice(-26).map(s => fechaCorta.format(Date.parse(s.lunes))), etiqueta: "Precisión semanal (% de respuestas correctas)" })}
      <p class="pv-nota">Cada punto es una semana. Con pocas respuestas en una semana el porcentaje varía mucho.</p></div></section>
    <section><h2>Por materia</h2>${conMaterias.length ? conMaterias.map(m => `<details class="pv-detalle-materia" open><summary><strong>${e(m.nombre)}</strong>
      <span>Dominio ${pct(m.dominio)} · precisión del mes ${pct(m.precision4)} · ${m.vistas}/${m.total} preguntas vistas</span></summary>
      <table class="pv-tabla"><thead><tr><th>Tema</th><th>Dominio</th><th>Preguntas vistas</th><th>Errores</th></tr></thead><tbody>
      ${m.temasDetalle.filter(t => t.muestras > 0).map(t => `<tr><th scope="row">${e(t.tema.nombre)}</th><td>${t.dominio === null ? "Sin evaluar" : `${barra(t.dominio, 100, `Dominio ${t.dominio} %`)} ${t.dominio} %`}</td>
        <td>${t.vistas}/${t.total}</td><td>${t.errores}</td></tr>`).join("")}</tbody></table>
      ${m.temasDetalle.some(t => t.muestras === 0) ? `<details class="pv-sin-empezar"><summary>${plural(m.temasDetalle.filter(t => t.muestras === 0).length, "tema sin empezar", "temas sin empezar")}</summary>
        <ul class="pv-lista">${m.temasDetalle.filter(t => t.muestras === 0).map(t => `<li>${e(t.tema.nombre)} <small>${t.total} preguntas</small></li>`).join("")}</ul></details>` : ""}</details>`).join("") : "<p>Cuando Vale practique, aquí verás cada tema.</p>"}</section>
    <section class="pv-doble">${lista("Se le dan bien", a.fuertes, "Aún no hay conceptos con tres aciertos seguidos sin ayuda.", "", true)}
      ${lista("Le cuestan", a.debiles, "No hay conceptos con errores repetidos.", "Conceptos con al menos 2 errores cuya última respuesta fue incorrecta.")}</section>
    <section><h2>Preguntas donde más se atora</h2>${a.dificiles.length ? `<ol class="pv-lista">${a.dificiles.map(p => `<li>${e(p.enunciado)}<p class="pv-detalle">${e(p.tema)} · ${plural(p.errores, "error", "errores")} en ${p.intentos} intentos</p></li>`).join("")}</ol>`
      : "<p class=\"pv-nota\">Ninguna pregunta se ha fallado más de una vez.</p>"}</section>
    <section><h2>Simulacros y jefes</h2>${a.simulacros.length ? `<ul class="pv-lista">${a.simulacros.slice().reverse().slice(0, 10).map(s => `<li>${e(fecha.format(Date.parse(s.fecha)))} · ${e(s.tipo === "jefe" ? "Jefe" : s.tipo === "dragon" ? "Dragón" : "Simulacro")}
      ${barra(s.porcentaje ?? 0, 100, `${s.porcentaje} %`)} <strong>${s.aciertos}/${s.total} (${pct(s.porcentaje)})</strong></li>`).join("")}</ul>`
      : "<p class=\"pv-nota\">Todavía no hay simulacros ni jefes terminados.</p>"}</section>`;
}

export function vistaJuego(a, datos, { mascotas, catalogo }) {
  const { oro } = a;
  const nombres = new Map(catalogo.map(x => [x.id, x.nombre]));
  const ajustes = [...(datos.ajustesOro ?? [])].reverse();
  const retratos = catalogo.length ? Object.entries(nombresMascotas).map(([id, nombre]) =>
    `<figure class="pv-mascota">${retratoMascota(mascotas[id], "idle", equipoMascota(datos, id), catalogo, { alt: `${nombre} con su equipo actual` })}<figcaption>${nombre}</figcaption></figure>`).join("")
    : "<p class=\"pv-nota\">Cargando el catálogo para mostrar el equipo…</p>";
  return `<section class="pv-kpis">
      ${tarjeta("Saldo de oro", `${oro.saldo}`, `ganado ${oro.total} · gastado ${oro.gastado}`)}
      ${tarjeta("Por preguntas", `${oro.porPreguntas}`, "una moneda por pregunta nueva")}
      ${tarjeta("Bonos de estudio", `${oro.bonos}`, `${oro.repasos} repasos · ${oro.dragones} dragones`)}
      ${tarjeta("Repuesto por adultos", `${oro.repuesto}`, plural(ajustes.length, "ajuste", "ajustes"))}
    </section>
    <section class="pv-doble"><div><h2>Cómo van vestidos</h2><div class="pv-mascotas">${retratos}</div></div>
      <div><h2>Compras</h2>${oro.compras.length ? `<ul class="pv-lista">${oro.compras.map(c => `<li>${e(nombres.get(c.accesorio) ?? c.accesorio)} <small>${c.precio} monedas · ${e(fecha.format(c.momento))}</small></li>`).join("")}</ul>` : "<p class=\"pv-nota\">Aún no ha comprado accesorios.</p>"}
      ${ajustes.length ? `<details><summary>Historial de reposiciones</summary><ul class="pv-lista">${ajustes.map(x => `<li>+${x.cantidad} · ${e(x.motivo)} · ${e(fecha.format(x.momento))}</li>`).join("")}</ul></details>` : ""}</div></section>`;
}
