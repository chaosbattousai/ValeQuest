import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gameContent } from "./content.mjs";

const tipos = new Set(["opcion-multiple", "seleccion-multiple", "verdadero-falso", "escrita", "unir", "clasificar", "ordenar"]);
const formatoId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const marcaEducativa = /<\/?(?:p|b|i|ul|ol|li|table|thead|tbody|tr|th|td|strong|em|div)>|<br\s*\/?>|<div class="key">/gu;

const lista = valor => Array.isArray(valor) && valor.length > 0;
const texto = valor => typeof valor === "string" && valor.trim().length > 0;
const objeto = valor => valor !== null && typeof valor === "object" && !Array.isArray(valor);
const idValido = valor => texto(valor) && formatoId.test(valor);
const unicos = valores => new Set(valores).size === valores.length;
const listaDeTextos = valores => lista(valores) && valores.every(texto);
const normalizar = valor => valor.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
const enteroEnRango = (valor, min, max) => Number.isInteger(valor) && valor >= min && valor <= max;

function idsDe(registros, donde) {
  assert.ok(lista(registros) && registros.every(registro => idValido(registro?.id)), `${donde}: IDs inválidos`);
  const ids = registros.map(({ id }) => id);
  assert.ok(unicos(ids), `${donde}: IDs duplicados`);
  return new Set(ids);
}

function referencias(valores, ids, donde) {
  assert.ok(Array.isArray(valores) && unicos(valores) && valores.every(id => ids.has(id)),
    `${donde}: referencias desconocidas o repetidas`);
}

function validarHtml(html, donde) {
  assert.ok(texto(html) && !html.replace(marcaEducativa, "").includes("<"),
    `${donde}: se esperaba HTML educativo con etiquetas y atributos aprobados`);
}

function validarTraducciones(registro, donde, camposTexto = [], camposHtml = []) {
  if (registro.traducciones === undefined) return;
  assert.ok(objeto(registro.traducciones), `${donde}: traducciones inválidas`);
  for (const [idioma, traduccion] of Object.entries(registro.traducciones)) {
    assert.match(idioma, /^[a-z]{2}(?:-[A-Z]{2})?$/u, `${donde}: idioma inválido`);
    assert.ok(objeto(traduccion), `${donde}: traducción inválida`);
    for (const campo of camposTexto) if (traduccion[campo] !== undefined) assert.ok(texto(traduccion[campo]), `${donde}: ${campo} vacío`);
    for (const campo of camposHtml) if (traduccion[campo] !== undefined) validarHtml(traduccion[campo], `${donde} (${idioma})`);
    if (traduccion.objetivos !== undefined) assert.ok(listaDeTextos(traduccion.objetivos), `${donde}: objetivos inválidos`);
    if (traduccion.pistas !== undefined) assert.ok(listaDeTextos(traduccion.pistas) && traduccion.pistas.length === registro.pistas?.length, `${donde}: pistas inválidas`);
    if (traduccion.opciones !== undefined) {
      assert.ok(objeto(traduccion.opciones), `${donde}: opciones traducidas inválidas`);
      const ids = new Set((registro.opciones ?? []).map(o => o.id));
      assert.ok(Object.keys(traduccion.opciones).every(id => ids.has(id)) && Object.values(traduccion.opciones).every(texto), `${donde}: opción traducida inválida`);
    }
  }
}

function validarOpciones(registros, donde) {
  const ids = idsDe(registros, donde);
  assert.ok(ids.size >= 2 && registros.every(registro => texto(registro.texto))
    && unicos(registros.map(registro => normalizar(registro.texto))), `${donde}: opciones vacías, insuficientes o ambiguas`);
  return ids;
}

function validarRespuesta(pregunta) {
  const { id, tipo, respuesta, elementos, opciones } = pregunta;
  assert.ok(objeto(respuesta), `${id}: falta la clave de respuesta`);
  switch (tipo) {
    case "opcion-multiple":
      assert.deepEqual(Object.keys(respuesta), ["opcionId"], `${id}: se espera una sola clave`);
      assert.ok(validarOpciones(opciones, id).has(respuesta.opcionId), `${id}: clave fuera de las opciones`);
      break;
    case "seleccion-multiple": {
      const ids = validarOpciones(opciones, id);
      assert.deepEqual(Object.keys(respuesta), ["opcionesIds"], id);
      assert.ok(lista(respuesta.opcionesIds), id);
      referencias(respuesta.opcionesIds, ids, id);
      break;
    }
    case "verdadero-falso":
      assert.equal(typeof respuesta.valor, "boolean", `${id}: se espera un valor verdadero o falso`);
      break;
    case "escrita":
      assert.ok(listaDeTextos(respuesta.aceptadas), `${id}: faltan variantes aceptadas`);
      assert.equal(typeof respuesta.ignorarTildes, "boolean", `${id}: falta indicar si se evalúan las tildes`);
      break;
    case "unir":
    case "clasificar": {
      const idsElementos = validarOpciones(elementos, `${id} (filas)`);
      const idsOpciones = validarOpciones(opciones, `${id} (opciones)`);
      assert.ok(objeto(respuesta.asignaciones), `${id}: faltan las asignaciones`);
      const filas = Object.keys(respuesta.asignaciones);
      const asignaciones = Object.values(respuesta.asignaciones);
      referencias(filas, idsElementos, id);
      assert.ok(filas.length === idsElementos.size && asignaciones.every(opcionId => idsOpciones.has(opcionId)),
        `${id}: cada fila requiere una opción válida`);
      if (tipo === "unir") {
        assert.ok(idsElementos.size === idsOpciones.size && unicos(asignaciones), `${id}: cada pareja debe ser única`);
      }
      break;
    }
    case "ordenar": {
      const idsFichas = validarOpciones(elementos, `${id} (fichas)`);
      referencias(respuesta.orden, idsFichas, id);
      assert.equal(respuesta.orden.length, idsFichas.size, `${id}: el orden debe incluir cada ficha`);
      break;
    }
  }
}

export function validarCapitulo(modulo, entrada, materiaId) {
  assert.equal(modulo.materiaId, materiaId, "La materia difiere del catálogo");
  assert.equal(modulo.id, entrada.id, "El capítulo difiere del catálogo");
  assert.equal(modulo.nombre, entrada.nombre, "El nombre del capítulo difiere del catálogo");
  const recursosVisuales = modulo.recursosVisuales ?? {};
  assert.ok(objeto(recursosVisuales), `${modulo.id}: recursos visuales inválidos`);
  const idsVisuales = new Set(Object.keys(recursosVisuales));
  for (const [id, visual] of Object.entries(recursosVisuales)) {
    assert.ok(idValido(id) && visual.tipo === "imagen" && texto(visual.titulo) && texto(visual.descripcion) && texto(visual.alt), `${id}: recurso visual inválido`);
    assert.match(visual.src ?? "", /^data:image\/(svg\+xml|png|webp|jpeg);base64,/u, `${id}: falta la imagen`);
    validarTraducciones(visual, id, ["titulo", "descripcion"]);
  }
  const validarVisuales = (registro, donde) => {
    if (registro.visuales !== undefined) referencias(registro.visuales, idsVisuales, donde);
    if (registro.ilustraciones !== undefined) referencias(registro.ilustraciones, idsVisuales, donde);
    if (registro.visualesExplicacion !== undefined) referencias(registro.visualesExplicacion, idsVisuales, donde);
    if (registro.visualesPistas !== undefined) {
      assert.ok(Array.isArray(registro.visualesPistas) && registro.visualesPistas.length === registro.pistas?.length, `${donde}: imágenes de pistas inválidas`);
      registro.visualesPistas.forEach(ids => referencias(ids, idsVisuales, donde));
    }
    for (const opcion of registro.opciones ?? []) if (opcion.visuales !== undefined) referencias(opcion.visuales, idsVisuales, donde);
  };
  const conceptos = idsDe(modulo.conceptos, "Conceptos");
  for (const concepto of modulo.conceptos) { validarTraducciones(concepto, concepto.id, ["nombre", "definicion"]); validarVisuales(concepto, concepto.id); }
  assert.ok(modulo.conceptos.every(concepto => texto(concepto.nombre)), "Faltan nombres de conceptos");
  assert.ok(objeto(modulo.glosario) && Object.entries(modulo.glosario).every(entrada => entrada.every(texto)),
    "Glosario inválido");
  assert.ok(objeto(modulo.ayudas), "Faltan las ayudas");
  const ayudas = new Set(Object.keys(modulo.ayudas));
  for (const [id, ayuda] of Object.entries(modulo.ayudas)) {
    validarTraducciones(ayuda, id, ["titulo", "etiqueta"], ["html"]);
    validarVisuales(ayuda, id);
    assert.ok(idValido(id) && texto(ayuda?.titulo) && texto(ayuda.etiqueta), `${id}: ayuda inválida`);
    if (ayuda.tipo === "html") validarHtml(ayuda.html, id);
    else assert.ok(ayuda.tipo === "glosario" && Object.keys(modulo.glosario).length > 0, `${id}: tipo de ayuda inválido`);
  }
  const temas = idsDe(modulo.temas, "Temas");
  const preguntas = modulo.temas.flatMap(tema => tema.preguntas);
  idsDe(preguntas, "Preguntas");
  for (const tema of modulo.temas) {
    validarTraducciones(tema, tema.id, ["nombre", "resumen"], ["explicacionHtml", "ejemploHtml"]);
    validarVisuales(tema, tema.id);
    assert.ok(texto(tema.nombre) && texto(tema.resumen) && listaDeTextos(tema.objetivos), `${tema.id}: faltan datos de la lección`);
    validarHtml(tema.explicacionHtml, tema.id);
    validarHtml(tema.ejemploHtml, tema.id);
    referencias(tema.ayudas, ayudas, tema.id);
    assert.ok(lista(tema.preguntas) && tema.preguntas.some(p => p.aptaParaSimulacro !== false),
      `${tema.id}: el tema necesita cobertura en el simulacro`);
    if (tema.cantidadPreguntasMision !== undefined) {
      assert.ok(enteroEnRango(tema.cantidadPreguntasMision, 3, 60),
        `${tema.id}: cantidad de preguntas por misión fuera de rango`);
    }
    if (tema.cantidadPreguntasMisionLegada !== undefined) {
      assert.ok(enteroEnRango(tema.cantidadPreguntasMisionLegada, 1, 60),
        `${tema.id}: tamaño anterior de misión inválido`);
    }
    for (const pregunta of tema.preguntas) {
      validarTraducciones(pregunta, pregunta.id, ["enunciado", "explicacion"]);
      validarVisuales(pregunta, pregunta.id);
      const { id, conceptoId, tipo, dificultad, enunciado, pistas, explicacion, fuenteId } = pregunta;
      assert.ok(conceptos.has(conceptoId) && idValido(fuenteId), `${id}: concepto o fuente desconocida`);
      assert.ok(tipos.has(tipo) && enteroEnRango(dificultad, 1, 4), `${id}: tipo o dificultad inválidos`);
      assert.ok(texto(enunciado) && texto(explicacion), `${id}: falta el enunciado o la explicación`);
      assert.ok(listaDeTextos(pistas) && pistas.length === 2 && unicos(pistas.map(normalizar)), `${id}: se necesitan dos pistas distintas`);
      referencias(pregunta.ayudas, ayudas, id);
      validarRespuesta(pregunta);
      if (pregunta.contexto !== undefined) assert.ok(texto(pregunta.contexto), `${id}: contexto vacío`);
      if (pregunta.respuesta?.complementos !== undefined) {
        const aceptadas = new Set(pregunta.respuesta.aceptadas?.map(normalizar));
        assert.ok(pregunta.tipo === "escrita" && lista(pregunta.respuesta.complementos), `${id}: complementos solo en preguntas escritas`);
        for (const complemento of pregunta.respuesta.complementos) {
          assert.ok(listaDeTextos(complemento.respuestas) && complemento.respuestas.every(r => aceptadas.has(normalizar(r))) && texto(complemento.nota),
            `${id}: cada complemento debe apuntar a respuestas aceptadas y tener nota`);
        }
      }
      if (pregunta.instruccion !== undefined) assert.ok(texto(pregunta.instruccion) && pregunta.instruccion.length <= 160, `${id}: instrucción vacía o demasiado larga`);
      if (pregunta.aptaParaSimulacro !== undefined) assert.equal(typeof pregunta.aptaParaSimulacro, "boolean", id);
    }
  }
  if (modulo.prioridades !== undefined) {
    assert.ok(Array.isArray(modulo.prioridades), "Prioridades inválidas");
    referencias(modulo.prioridades.map(p => p.conceptoId), conceptos, "Prioridades");
  }
  return { cantidad: preguntas.length, temas: [...temas], preguntas: preguntas.map(p => p.id) };
}

export function validarCatalogo() {
  const { catalogo, capitulos } = gameContent();
  idsDe(catalogo.materias, "Materias");
  idsDe(catalogo.materias.flatMap(materia => materia.capitulos), "Capítulos");
  const entradas = [];
  const ids = [];
  for (const materia of catalogo.materias) {
    assert.ok(texto(materia.nombre) && Array.isArray(materia.capitulos), `${materia.id}: materia inválida`);
    for (const entrada of materia.capitulos) {
      assert.ok(texto(entrada.nombre), `${entrada.id}: entrada inválida`);
      const resultado = validarCapitulo(capitulos[entrada.id], entrada, materia.id);
      ids.push(...resultado.temas, ...resultado.preguntas);
      entradas.push(`${materia.nombre} · ${entrada.nombre}: ${resultado.temas.length} temas, ${resultado.cantidad} preguntas`);
    }
  }
  assert.ok(unicos(ids), "Hay IDs de temas o preguntas repetidos entre capítulos");
  return entradas;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const entrada of validarCatalogo()) console.log(entrada);
}
