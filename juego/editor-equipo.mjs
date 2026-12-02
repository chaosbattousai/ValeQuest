// Editor visual de equipamiento para el panel adulto. Usa el mismo motor que el juego (motor-equipo.mjs):
// los cambios se editan en memoria y solo se envían a Supabase con «Guardar».
import { escapar as e } from "./ayudas.mjs";
import { retratoMascota, nombresMascotas } from "./accesorios.mjs";
import { configuracionAccesorio, claveAjuste, puntosGuia, LIENZO } from "./motor-equipo.mjs";

const categorias = { cabeza: "Sombreros y capuchas", cuello: "Pañoletas", mochila: "Bolsos", escudo: "Escudos", alas: "Alas", aura: "Auras", medalla: "Medallas" };
const niveles = {
  "acc-mp": "Solo este accesorio · en esta mascota y pose",
  acc: "Solo este accesorio · en todas las poses y mascotas",
  "cat-mp": "Toda la categoría · en esta mascota y pose",
  cat: "Toda la categoría · en todas las mascotas y poses"
};
const patronClave = /^(cat|acc):[a-z0-9-]+(\|(haru|loki)\|[a-z]+)?$/u;
const esObjeto = valor => valor !== null && typeof valor === "object" && !Array.isArray(valor);
const redondear = valor => Math.round(valor * 100) / 100;

const partes = ruta => { const m = /^(.*)\[(\d)\]$/u.exec(ruta); return m ? [m[1].split("."), Number(m[2])] : [ruta.split("."), null]; };
export function leerRuta(objeto, ruta) {
  const [camino, indice] = partes(ruta);
  let actual = objeto;
  for (const clave of camino) actual = actual?.[clave];
  return indice === null ? actual : actual?.[indice];
}
// Devuelve una copia de `valores` con `ruta` fijada; los vectores ([x, y]) se escriben completos.
export function fijarRuta(valores, ruta, valor, efectivo) {
  const [camino, indice] = partes(ruta);
  const copia = structuredClone(valores);
  let destino = copia;
  for (const clave of camino.slice(0, -1)) destino = esObjeto(destino[clave]) ? destino[clave] : (destino[clave] = {});
  const ultima = camino.at(-1);
  if (indice === null) destino[ultima] = valor;
  else {
    const vector = [...(Array.isArray(destino[ultima]) ? destino[ultima] : leerRuta(efectivo, camino.join(".")) ?? [0, 0])];
    vector[indice] = valor;
    destino[ultima] = vector;
  }
  return copia;
}

export function montarEditorEquipo(raiz, { mascotas, catalogoTienda, nube, avisar = () => {} }) {
  const estado = { mascota: "loki", pose: "idle", ranura: "cabeza", id: null, nivel: "acc-mp", solo: false, conjunto: {},
    apagadas: new Set(), oscuro: false, rejilla: false, guias: true, zoom: 1, proporcion: true };
  let borrador = new Map(); // clave → valores | null (restablecer)
  let guardando = false;

  const catalogo = () => catalogoTienda.articulos();
  const accesorioActual = () => catalogo().find(a => a.id === estado.id);
  const poses = () => Object.keys(mascotas[estado.mascota].states).filter(pose => pose !== "blink");
  function vigentes() {
    const mapa = new Map(catalogoTienda.ajustes());
    for (const [clave, valores] of borrador) valores === null ? mapa.delete(clave) : mapa.set(clave, valores);
    return mapa;
  }
  const claveDe = (nivel = estado.nivel, accesorio = accesorioActual(), mascota = estado.mascota, pose = estado.pose) => {
    if (!accesorio) return null;
    const especifica = nivel.endsWith("-mp");
    return nivel.startsWith("acc") ? claveAjuste.accesorio(accesorio.id, especifica && mascota, pose)
      : claveAjuste.categoria(accesorio.ranura, especifica && mascota, pose);
  };
  const otraMascota = () => Object.keys(nombresMascotas).find(id => id !== estado.mascota);
  const efectivo = () => configuracionAccesorio(accesorioActual(), estado.mascota, estado.pose, vigentes());

  raiz.innerHTML = `<div class="eq">
    <div class="eq-vista">
      <div class="eq-barra" role="toolbar" aria-label="Opciones de la vista previa">
        <button type="button" data-eq="fondo" aria-pressed="false">Fondo oscuro</button>
        <button type="button" data-eq="rejilla" aria-pressed="false">Cuadrícula</button>
        <button type="button" data-eq="guias" aria-pressed="true">Anclajes</button>
        <button type="button" data-eq="solo" aria-pressed="false">Solo este accesorio</button>
        <span class="eq-zoom"><button type="button" data-eq="zoom-" aria-label="Alejar">−</button><output>100 %</output><button type="button" data-eq="zoom+" aria-label="Acercar">+</button></span>
      </div>
      <div class="eq-lienzo" tabindex="0" role="group" aria-label="Vista previa. Arrastra el accesorio o usa las flechas para moverlo; Mayús mueve 5 píxeles."><div class="eq-escena"></div></div>
      <fieldset class="eq-categorias"><legend>Categorías visibles</legend></fieldset>
    </div>
    <div class="eq-panel">
      <p class="eq-estado" role="status"></p>
      <div class="eq-selectores adult-form">
        <fieldset class="eq-mascotas"><legend>Personaje</legend>${Object.entries(nombresMascotas).map(([id, nombre]) =>
          `<label><input type="radio" name="eq-mascota" value="${id}"${id === estado.mascota ? " checked" : ""}> ${nombre}</label>`).join("")}</fieldset>
        <label>Pose <select data-eq-campo="pose"></select></label>
        <label>Categoría <select data-eq-campo="ranura">${Object.entries(categorias).map(([id, nombre]) => `<option value="${id}">${nombre}</option>`).join("")}</select></label>
        <label>Accesorio <select data-eq-campo="id"></select></label>
        <label>Se aplica a <select data-eq-campo="nivel">${Object.entries(niveles).map(([id, nombre]) => `<option value="${id}">${nombre}</option>`).join("")}</select></label>
      </div>
      <div class="eq-controles"></div>
      <details class="eq-copiar"><summary>Copiar ajustes</summary>
        <div class="adult-form"><label>Desde otro accesorio <select data-eq-campo="origen-acc"></select></label>
        <button type="button" data-eq="copiar-acc">Copiar del accesorio</button>
        <label>Desde otra pose <select data-eq-campo="origen-pose"></select></label>
        <button type="button" data-eq="copiar-pose">Copiar de la pose</button>
        <button type="button" data-eq="copiar-mascota"></button>
        <button type="button" data-eq="copiar-mascota-poses"></button></div></details>
      <div class="eq-acciones">
        <button type="button" class="primary" data-eq="guardar">Guardar</button>
        <button type="button" data-eq="restablecer">Restablecer este nivel</button>
        <button type="button" data-eq="exportar">Exportar JSON</button>
        <label class="eq-importar">Importar JSON<input type="file" accept="application/json,.json" data-eq-campo="importar"></label>
      </div>
    </div>
  </div>`;
  const $ = selector => raiz.querySelector(selector);
  const escena = $(".eq-escena"), lienzo = $(".eq-lienzo"), controles = $(".eq-controles"), mensaje = $(".eq-estado");
  const decir = texto => { mensaje.textContent = texto; avisar(texto); };
  const sucio = () => borrador.size > 0;
  const marcarCambios = () => {
    const boton = $('[data-eq="guardar"]');
    boton.textContent = sucio() ? `Guardar (${borrador.size} sin guardar)` : "Guardar";
    boton.classList.toggle("eq-sucio", sucio());
  };
  const antesDeCerrar = evento => { if (sucio()) { evento.preventDefault(); evento.returnValue = ""; } };
  window.addEventListener("beforeunload", antesDeCerrar);

  // ---------- Selectores ----------
  function llenarSelectores() {
    const lista = catalogo().filter(a => a.ranura === estado.ranura);
    if (!lista.some(a => a.id === estado.id)) estado.id = lista[0]?.id ?? null;
    $('[data-eq-campo="id"]').innerHTML = lista.map(a => `<option value="${e(a.id)}"${a.id === estado.id ? " selected" : ""}>${e(a.nombre)}</option>`).join("");
    $('[data-eq-campo="ranura"]').value = estado.ranura;
    $('[data-eq-campo="nivel"]').value = estado.nivel;
    if (!poses().includes(estado.pose)) estado.pose = "idle";
    $('[data-eq-campo="pose"]').innerHTML = poses().map(p => `<option value="${p}"${p === estado.pose ? " selected" : ""}>${p}</option>`).join("");
    $('[data-eq-campo="origen-acc"]').innerHTML = catalogo().filter(a => a.id !== estado.id)
      .map(a => `<option value="${e(a.id)}">${e(a.nombre)}</option>`).join("");
    $('[data-eq-campo="origen-pose"]').innerHTML = poses().filter(p => p !== estado.pose).map(p => `<option value="${p}">${p}</option>`).join("");
    const otro = otraMascota(), nombreOtro = nombresMascotas[otro];
    $('[data-eq="copiar-mascota"]').textContent = `Traer de ${nombreOtro} (esta pose)`;
    $('[data-eq="copiar-mascota-poses"]').textContent = `Traer de ${nombreOtro} (todas las poses)`;
    $(".eq-categorias").innerHTML = `<legend>Categorías visibles</legend>` + Object.entries(categorias).map(([id, nombre]) =>
      `<label><input type="checkbox" data-eq-cat="${id}"${estado.apagadas.has(id) ? "" : " checked"}> ${nombre}</label>`).join("");
  }

  // ---------- Controles ----------
  const num = (etiqueta, ruta, { min = -200, max = 200, paso = 1, factor = 1 } = {}) => `<div class="eq-campo"><label>${etiqueta}
    <input type="number" step="${paso}" data-ruta="${ruta}" data-factor="${factor}" aria-label="${etiqueta} (valor)"></label>
    <input type="range" min="${min}" max="${max}" step="${paso}" data-ruta="${ruta}" data-factor="${factor}" aria-label="${etiqueta}"></div>`;
  const marca = (etiqueta, ruta, predeterminado = false) => `<label class="eq-marca"><input type="checkbox" data-ruta="${ruta}" data-pred="${predeterminado}"> ${etiqueta}</label>`;
  const color = (etiqueta, ruta) => `<label class="eq-color">${etiqueta} <input type="color" data-ruta="${ruta}"></label>`;
  const grupo = (titulo, contenido, abierto = false) => `<details class="eq-grupo"${abierto ? " open" : ""}><summary>${titulo}</summary>${contenido}</details>`;

  function construirControles() {
    const accesorio = accesorioActual();
    if (!accesorio) { controles.innerHTML = "<p>Cargando el catálogo…</p>"; return; }
    const tipo = accesorio.render?.tipo ?? "simple";
    const capas = Object.keys(accesorio.render?.capas ?? { front: 1 }).filter(rol => rol !== "particulas" && tipo !== "aura");
    if (tipo === "bolso") capas.unshift("strap");
    let html = grupo("Posición y tamaño", [
      num("Posición horizontal (px)", "x"), num("Posición vertical (px)", "y"),
      num("Escala", "escala", { min: .05, max: 5, paso: .01 }),
      num("Ancho relativo (%)", "ancho", { min: 10, max: 300, paso: 1, factor: 100 }),
      num("Alto relativo (%)", "alto", { min: 10, max: 300, paso: 1, factor: 100 }),
      `<label class="eq-marca"><input type="checkbox" data-eq="proporcion"${estado.proporcion ? " checked" : ""}> Mantener proporción entre ancho y alto</label>`,
      num("Rotación (°)", "rotacion", { min: -180, max: 180, paso: 1 }),
      marca("Voltear horizontalmente", "volteo")
    ].join(""), true);
    html += grupo("Pivote y profundidad", [
      num("Pivote X (caja de 96)", "grip[0]", { min: 0, max: 96, paso: .5 }), num("Pivote Y (caja de 96)", "grip[1]", { min: 0, max: 96, paso: .5 }),
      num("Profundidad (menor = más atrás)", "z", { min: -60, max: 80, paso: 1 }),
      marca("Ocultar en este nivel (sigue equipado)", "oculto")
    ].join(""));
    if (tipo === "bolso") {
      html += grupo("Correa y bolso", [
        num("Hombro X", "bolso.hombro[0]"), num("Hombro Y", "bolso.hombro[1]"),
        num("Conexión en el bolso X", "bolso.conexion[0]", { min: 0, max: 96, paso: .5 }), num("Conexión en el bolso Y", "bolso.conexion[1]", { min: 0, max: 96, paso: .5 }),
        num("Curvatura", "bolso.curvatura", { min: -1, max: 1, paso: .01 }), num("Grosor", "bolso.grosor", { min: 1, max: 20, paso: .5 }),
        num("Posición de la hebilla", "bolso.hebilla.posicion", { min: 0, max: 1, paso: .01 }), num("Tamaño de la hebilla", "bolso.hebilla.tam", { min: 0, max: 20, paso: .5 }),
        color("Color de la correa", "bolso.color"), color("Borde", "bolso.borde"), color("Hebilla", "bolso.hebilla.color")
      ].join(""), true);
    }
    if (tipo === "alas") {
      html += grupo("Alas", [
        num("Apertura (°)", "alas.apertura", { min: -40, max: 90, paso: 1 }),
        num("Ala izquierda · X", "alas.izquierda.x"), num("Ala izquierda · Y", "alas.izquierda.y"), num("Ala izquierda · giro", "alas.izquierda.rotacion", { min: -90, max: 90 }),
        num("Ala derecha · X", "alas.derecha.x"), num("Ala derecha · Y", "alas.derecha.y"), num("Ala derecha · giro", "alas.derecha.rotacion", { min: -90, max: 90 }),
        num("Pivote izquierdo X", "alas.pivoteIzquierda[0]", { min: 0, max: 96, paso: .5 }), num("Pivote izquierdo Y", "alas.pivoteIzquierda[1]", { min: 0, max: 96, paso: .5 }),
        num("Pivote derecho X", "alas.pivoteDerecha[0]", { min: 0, max: 96, paso: .5 }), num("Pivote derecho Y", "alas.pivoteDerecha[1]", { min: 0, max: 96, paso: .5 })
      ].join(""), true);
    }
    if (tipo === "aura") {
      html += grupo("Aura y partículas", [
        num("Cantidad de partículas", "aura.cantidad", { min: 0, max: 6, paso: 1 }), num("Intensidad", "aura.intensidad", { min: 0, max: 1, paso: .05 }),
        num("Velocidad", "aura.velocidad", { min: .2, max: 3, paso: .1 }), num("Tamaño de las partículas", "aura.tam", { min: 4, max: 30, paso: 1 })
      ].join(""), true);
    }
    if (capas.length > 1) {
      html += grupo("Capas", capas.map(rol => grupo(`Capa «${rol}»`, [marca("Visible", `capas.${rol}.visible`, true),
        num("X", `capas.${rol}.x`), num("Y", `capas.${rol}.y`), num("Escala", `capas.${rol}.escala`, { min: .2, max: 3, paso: .01 }),
        num("Giro", `capas.${rol}.rotacion`, { min: -180, max: 180 }), num("Profundidad", `capas.${rol}.z`, { min: -60, max: 80 })].join(""), rol === "back" || rol === "front")).join(""), true);
    }
    controles.innerHTML = html;
    sincronizarCampos();
  }

  const predeterminadosCapa = { escala: 1, x: 0, y: 0, rotacion: 0 };
  function sincronizarCampos() {
    const accesorio = accesorioActual();
    if (!accesorio) return;
    const cfg = efectivo();
    for (const campo of controles.querySelectorAll("[data-ruta]")) {
      if (campo === document.activeElement) continue;
      const ruta = campo.dataset.ruta;
      let valor = leerRuta(cfg, ruta);
      if (campo.type === "checkbox") { campo.checked = valor === undefined ? campo.dataset.pred === "true" : valor !== false && Boolean(valor); continue; }
      if (campo.type === "color") { campo.value = typeof valor === "string" ? valor : "#000000"; continue; }
      if (valor === undefined) valor = ruta.startsWith("capas.") ? (predeterminadosCapa[ruta.split(".")[2]] ?? 0) : ruta === "ancho" || ruta === "alto" ? 1 : 0;
      campo.value = redondear(valor * Number(campo.dataset.factor)) ;
    }
  }

  function cambiar(ruta, valor) {
    const clave = claveDe();
    if (!clave || !accesorioActual()) return;
    const actual = vigentes().get(clave) ?? {};
    const cfg = efectivo();
    let nuevo = fijarRuta(actual, ruta, valor, cfg);
    if (estado.proporcion && (ruta === "ancho" || ruta === "alto")) nuevo = fijarRuta(nuevo, ruta === "ancho" ? "alto" : "ancho", valor, cfg);
    borrador.set(clave, nuevo);
    marcarCambios();
    pintar();
    sincronizarCampos();
  }

  // ---------- Vista previa ----------
  function equipoVista() {
    const accesorio = accesorioActual();
    if (!accesorio) return {};
    if (estado.solo) return { [accesorio.ranura]: accesorio.id };
    const equipo = { ...estado.conjunto, [accesorio.ranura]: accesorio.id };
    for (const ranura of estado.apagadas) if (ranura !== accesorio.ranura) delete equipo[ranura];
    return equipo;
  }
  function pintar() {
    const mascota = mascotas[estado.mascota], accesorio = accesorioActual();
    const ajustes = vigentes();
    escena.innerHTML = retratoMascota(mascota, estado.pose, equipoVista(), catalogo(), { ajustes, alt: `${nombresMascotas[estado.mascota]} en pose ${estado.pose}` });
    for (const imagen of escena.querySelectorAll("[data-imagen-tienda]:not([href])")) {
      const src = catalogoTienda.imagenResuelta?.(imagen.dataset.imagenTienda);
      if (src) imagen.setAttribute("href", src);
    }
    const svg = escena.querySelector("svg");
    if (!svg) return;
    let capa = "";
    if (estado.rejilla) {
      for (let p = 0; p <= LIENZO; p += 32) capa += `<path d="M${p} 0V${LIENZO}M0 ${p}H${LIENZO}" stroke="${estado.oscuro ? "#fff" : "#000"}" stroke-opacity=".16" stroke-width=".6"/>`;
      capa += `<path d="M192 0V${LIENZO}M0 192H${LIENZO}" stroke="#d6336c" stroke-opacity=".35" stroke-width=".8"/>`;
    }
    if (estado.guias && accesorio) {
      for (const [indice, p] of puntosGuia(accesorio, mascota, estado.mascota, estado.pose, ajustes).entries()) {
        capa += `<g class="eq-punto"><circle cx="${redondear(p.x)}" cy="${redondear(p.y)}" r="4" fill="#fff" stroke="#d6336c" stroke-width="1.6"/>
          <text x="${redondear(p.x) + 6}" y="${redondear(p.y) - 5 + indice * 3}" font-size="9" fill="#d6336c" stroke="#fff" stroke-width=".4" paint-order="stroke">${e(p.nombre)}</text></g>`;
      }
    }
    svg.insertAdjacentHTML("beforeend", `<g class="eq-guias" pointer-events="none">${capa}</g>`);
  }
  function actualizarBarra() {
    lienzo.classList.toggle("eq-oscuro", estado.oscuro);
    escena.style.width = `${Math.round(estado.zoom * 100)}%`;
    $(".eq-zoom output").textContent = `${Math.round(estado.zoom * 100)} %`;
    for (const [id, valor] of [["fondo", estado.oscuro], ["rejilla", estado.rejilla], ["guias", estado.guias], ["solo", estado.solo]]) {
      $(`[data-eq="${id}"]`).setAttribute("aria-pressed", String(valor));
    }
  }

  // ---------- Arrastre y teclado ----------
  let arrastre = null, cuadro = 0;
  lienzo.addEventListener("pointerdown", evento => {
    const svg = escena.querySelector("svg");
    if (!svg || !accesorioActual() || evento.button > 0) return;
    const cfg = efectivo();
    arrastre = { id: evento.pointerId, ox: evento.clientX, oy: evento.clientY, x: cfg.x ?? 0, y: cfg.y ?? 0, k: LIENZO / svg.getBoundingClientRect().width };
    lienzo.focus({ preventScroll: true });
    lienzo.classList.add("eq-arrastrando");
    evento.preventDefault();
  });
  window.addEventListener("pointermove", evento => {
    if (!arrastre || evento.pointerId !== arrastre.id || cuadro) return;
    cuadro = requestAnimationFrame(() => {
      cuadro = 0;
      if (!arrastre) return;
      const dx = (evento.clientX - arrastre.ox) * arrastre.k, dy = (evento.clientY - arrastre.oy) * arrastre.k;
      const base = estado.proporcion; // el arrastre no toca proporciones
      estado.proporcion = false;
      cambiar("x", redondear(arrastre.x + dx));
      cambiar("y", redondear(arrastre.y + dy));
      estado.proporcion = base;
    });
  });
  const soltar = () => { arrastre = null; lienzo.classList.remove("eq-arrastrando"); };
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("keydown", evento => {
    const pasos = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!pasos[evento.key] || !accesorioActual()) return;
    evento.preventDefault();
    const cfg = efectivo(), paso = evento.shiftKey ? 5 : 1;
    cambiar("x", redondear((cfg.x ?? 0) + pasos[evento.key][0] * paso));
    cambiar("y", redondear((cfg.y ?? 0) + pasos[evento.key][1] * paso));
  });

  // ---------- Guardado, copia, importación y exportación ----------
  function validarFilas(mapa) {
    for (const [clave, valores] of mapa) {
      if (!patronClave.test(clave) || !esObjeto(valores) || JSON.stringify(valores).length > 6000
        || JSON.stringify(valores, (_, v) => typeof v === "number" && !Number.isFinite(v) ? "NaN" : v).includes('"NaN"')) throw new Error(`Ajuste no válido: ${clave}`);
    }
  }
  async function guardar() {
    if (!sucio() || guardando) { if (!sucio()) decir("No hay cambios por guardar."); return; }
    guardando = true;
    const boton = $('[data-eq="guardar"]');
    boton.disabled = true;
    decir("Guardando…");
    try {
      const filas = [], quitar = [];
      for (const [clave, valores] of borrador) valores === null ? quitar.push(clave) : filas.push({ clave, valores });
      validarFilas(new Map(filas.map(f => [f.clave, f.valores])));
      if (filas.length) await nube.guardarAjustes(filas);
      for (const clave of quitar) await nube.borrarAjuste(clave);
      const resultado = vigentes();
      borrador = new Map();
      catalogoTienda.aplicarAjustes(resultado);
      decir("Guardado. El juego usará estos ajustes en todas las pantallas.");
    } catch (error) {
      decir(`No se pudo guardar: ${error.message} Los cambios siguen pendientes en el editor.`);
    } finally { guardando = false; boton.disabled = false; marcarCambios(); }
  }
  function copiar(clave, origen, texto) {
    const valores = vigentes().get(origen);
    if (!clave || !valores) { decir("El origen no tiene ajustes propios que copiar."); return; }
    borrador.set(clave, structuredClone(valores));
    marcarCambios(); pintar(); construirControles();
    decir(`${texto} Revisa la vista y pulsa Guardar.`);
  }
  function exportar() {
    const ajustes = Object.fromEntries(vigentes());
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([JSON.stringify({ formato: "valequest-equipo", version: 1, ajustes }, null, 2)], { type: "application/json" }));
    enlace.download = "valequest-equipo-ajustes.json";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }
  async function importar(archivo) {
    try {
      const datos = JSON.parse(await archivo.text());
      if (datos?.formato !== "valequest-equipo" || datos.version !== 1 || !esObjeto(datos.ajustes)) throw new Error("No es una copia de ajustes de equipamiento.");
      const mapa = new Map(Object.entries(datos.ajustes));
      validarFilas(mapa);
      for (const [clave, valores] of mapa) if (JSON.stringify(valores) !== JSON.stringify(catalogoTienda.ajustes().get(clave))) borrador.set(clave, valores);
      marcarCambios(); pintar(); construirControles();
      decir(`Importados ${mapa.size} ajustes. Revisa la vista y pulsa Guardar.`);
    } catch (error) { decir(`No se pudo importar: ${error.message}`); }
  }

  // ---------- Eventos ----------
  raiz.addEventListener("input", evento => {
    const campo = evento.target;
    if (campo.dataset.ruta) {
      if (campo.type === "checkbox") return cambiar(campo.dataset.ruta, campo.checked);
      if (campo.type === "color") return cambiar(campo.dataset.ruta, campo.value);
      const valor = Number.parseFloat(campo.value);
      if (Number.isFinite(valor)) cambiar(campo.dataset.ruta, redondear(valor / Number(campo.dataset.factor)));
    } else if (campo.dataset.eqCat) {
      campo.checked ? estado.apagadas.delete(campo.dataset.eqCat) : estado.apagadas.add(campo.dataset.eqCat);
      pintar();
    }
  });
  raiz.addEventListener("change", evento => {
    const campo = evento.target;
    if (campo.name === "eq-mascota") { estado.mascota = campo.value; llenarSelectores(); construirControles(); pintar(); }
    else if (campo.dataset.eqCampo === "importar") { if (campo.files[0]) void importar(campo.files[0]); campo.value = ""; }
    else if (["pose", "ranura", "id", "nivel"].includes(campo.dataset.eqCampo)) {
      estado[campo.dataset.eqCampo] = campo.value;
      if (campo.dataset.eqCampo === "ranura") estado.id = null;
      const accesorio = campo.dataset.eqCampo === "id" ? accesorioActual() : null;
      if (accesorio) estado.conjunto[accesorio.ranura] = accesorio.id;
      llenarSelectores(); construirControles(); pintar();
      if (campo.dataset.eqCampo === "ranura" && accesorioActual()) estado.conjunto[estado.ranura] = estado.id;
    } else if (campo.dataset.eq === "proporcion") estado.proporcion = campo.checked;
  });
  raiz.addEventListener("click", evento => {
    const boton = evento.target.closest("button[data-eq]");
    if (!boton) return;
    switch (boton.dataset.eq) {
      case "fondo": estado.oscuro = !estado.oscuro; break;
      case "rejilla": estado.rejilla = !estado.rejilla; pintar(); break;
      case "guias": estado.guias = !estado.guias; pintar(); break;
      case "solo": estado.solo = !estado.solo; pintar(); break;
      case "zoom+": estado.zoom = Math.min(3, redondear(estado.zoom + .25)); break;
      case "zoom-": estado.zoom = Math.max(.5, redondear(estado.zoom - .25)); break;
      case "guardar": void guardar(); return;
      case "exportar": exportar(); return;
      case "restablecer": {
        const clave = claveDe();
        if (!clave) return;
        borrador.set(clave, null);
        marcarCambios(); pintar(); construirControles();
        decir("Nivel restablecido. Pulsa Guardar para confirmarlo."); return;
      }
      case "copiar-acc": {
        const origen = raiz.querySelector('[data-eq-campo="origen-acc"]').value;
        copiar(claveDe(), claveDe(estado.nivel, catalogo().find(a => a.id === origen)), "Ajustes copiados del otro accesorio."); return;
      }
      case "copiar-mascota": {
        if (!estado.nivel.endsWith("-mp")) { decir("Elige un nivel «en esta mascota y pose» para copiar entre personajes."); return; }
        copiar(claveDe(), claveDe(estado.nivel, accesorioActual(), otraMascota(), estado.pose), `Ajustes traídos de ${nombresMascotas[otraMascota()]}.`); return;
      }
      case "copiar-mascota-poses": {
        if (!estado.nivel.endsWith("-mp")) { decir("Elige un nivel «en esta mascota y pose» para copiar entre personajes."); return; }
        const origen = claveDe(estado.nivel, accesorioActual(), otraMascota(), "x").replace(/\|x$/u, "|");
        let copiadas = 0;
        for (const [clave, valores] of vigentes()) {
          if (!clave.startsWith(origen)) continue;
          borrador.set(claveDe(estado.nivel, accesorioActual(), estado.mascota, clave.slice(origen.length)), structuredClone(valores));
          copiadas++;
        }
        marcarCambios(); pintar(); construirControles();
        decir(copiadas ? `Traídas ${copiadas} poses de ${nombresMascotas[otraMascota()]}. Revisa la vista y pulsa Guardar.` : "El otro personaje no tiene ajustes propios para este accesorio."); return;
      }
      case "copiar-pose": {
        const origen = raiz.querySelector('[data-eq-campo="origen-pose"]').value;
        if (!estado.nivel.endsWith("-mp")) { decir("Elige un nivel «en esta mascota y pose» para copiar entre poses."); return; }
        copiar(claveDe(), claveDe(estado.nivel, accesorioActual(), estado.mascota, origen), "Ajustes copiados de la otra pose."); return;
      }
    }
    actualizarBarra();
  });

  function iniciar() {
    llenarSelectores();
    if (accesorioActual()) estado.conjunto[estado.ranura] = estado.id;
    construirControles(); actualizarBarra(); pintar(); marcarCambios();
  }
  iniciar();
  return {
    // Se llama cuando cambian el catálogo o los ajustes guardados.
    refrescar() { llenarSelectores(); if (accesorioActual() && !estado.conjunto[estado.ranura]) estado.conjunto[estado.ranura] = estado.id; construirControles(); pintar(); },
    pendientes: () => borrador.size,
    destruir() { window.removeEventListener("beforeunload", antesDeCerrar); }
  };
}
