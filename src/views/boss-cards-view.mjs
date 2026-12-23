// Tarjetas de la sala de desafíos: el Gólem (completo y de temas elegidos) y el Dragón, con sus candados.
import { escapar as e } from "./dialogs.mjs";
import { textoMonedas } from "../models/coins.mjs";
import { arteColeccion } from "./sheet-view.mjs";
import { boton } from "./question-view.mjs";

const arteDe = (arte, alterno) => arte ? `<img src="${e(arte)}" alt="">` : arteColeccion(alterno);
const plural = (n, uno, varios) => n === 1 ? uno : varios;

export function htmlTarjetasGolem({ capitulo, estado, elegibles, oroCompleto, oroPorTema, maximoPreguntas, porTema = 3, temasEvaluados, activo, arte }) {
  const total = capitulo.temas.length;
  const superadas = total - estado.pendientes.length;
  const bloqueo = estado.puede || !estado.pendientes.length ? "" : `<div class="desafio-bloqueo" role="status">
      <p><b>${plural(estado.pendientes.length, "Te falta 1 misión", `Te faltan ${estado.pendientes.length} misiones`)}</b> para enfrentarlo. Puedes hacerlas en el orden que quieras:</p>
      <ul>${estado.pendientes.map(tema => `<li><button type="button" class="plain" data-action="cambiar-tema" data-id="${e(tema.id)}">${e(tema.nombre)}</button></li>`).join("")}</ul></div>`;
  const accion = activo || !estado.puede || !temasEvaluados ? ""
    : boton("iniciar-jefe", estado.vencido ? "Volver a desafiar" : "Desafiar al jefe", "primary", "flag");
  const completo = `<section class="desafio-carta desafio-parcial"><div class="desafio-arte">${arteDe(arte, "castle")}</div>
    <div class="desafio-texto"><p class="rpg-antetitulo">${e(capitulo.nombre)}</p><h2>${e(capitulo.boss.name)}</h2>
      <p>Pide haber superado todas las misiones del parcial. Hasta ${porTema} preguntas distintas por tema, con refuerzo cuando sea posible. Máximo ${maximoPreguntas} en total.</p>
      <div class="desafio-preparacion"><span>Misiones superadas <b>${superadas} / ${total}</b></span>
        <progress max="${total || 1}" value="${superadas}" aria-label="Misiones superadas"></progress></div>
      ${bloqueo}${accion}</div></section>`;
  const casillas = elegibles.map(tema => `<label><input type="checkbox" name="tema-elegido" value="${e(tema.id)}"> ${e(tema.nombre)}</label>`).join("");
  const elegido = `<section class="desafio-carta desafio-elegido"><div class="desafio-arte">${arteDe(arte, "castle")}</div>
    <div class="desafio-texto"><p class="rpg-antetitulo">${e(capitulo.nombre)}</p><h2>Gólem de temas elegidos</h2>
      <p>Elige los temas que quieres enfrentar. Cada tema nuevo paga ${e(textoMonedas(oroPorTema))} la primera vez, y el gólem completo paga ${e(textoMonedas(oroCompleto))}; completar todo siempre conviene. Este desafío no desbloquea al Dragón.</p>
      ${elegibles.length ? `<fieldset class="desafio-parciales"><legend>Temas con misión superada</legend>${casillas}</fieldset>
        <p id="aviso-temas-elegidos" role="status"></p>${activo || !temasEvaluados ? "" : boton("iniciar-jefe-elegido", "Desafiar con estos temas", "secondary", "flag")}`
        : "<p>Supera la misión de al menos un tema para poder elegirlo.</p>"}</div></section>`;
  return completo + elegido;
}

export function htmlTarjetaDragon({ materia, nombreDe, estado, activo, arte, nombre, opciones, maximoPreguntas = 60 }) {
  const nombres = estado.faltan.map(id => `<li>${e(nombreDe(id))}</li>`).join("");
  const cuerpo = estado.puede
    ? (activo ? "" : `<fieldset class="desafio-parciales"><legend>Parciales a evaluar</legend>${opciones}</fieldset>
        <p id="aviso-seleccion" role="status"></p>${boton("iniciar-dragon", "Enfrentar al Dragón", "primary", "flag")}`)
    : `<div class="desafio-bloqueo" role="status"><p><b>El Dragón espera al final del camino.</b> Vence al gólem completo de ${plural(estado.faltan.length, "este parcial", "estos parciales")}:</p>
        <ul>${nombres}</ul></div>`;
  return `<section class="desafio-carta desafio-dragon"><div class="desafio-arte"><img src="${e(arte)}" alt=""></div>
    <div class="desafio-texto"><p class="rpg-antetitulo">${e(materia.nombre)} · SIMULACRO ACUMULATIVO</p><h2>${e(nombre)}</h2>
      <p>${materia.capitulos.length === 1 ? "Por ahora hay un solo parcial disponible." : "Combina temas de los parciales seleccionados."}
        Cubre todos los temas de los parciales que elijas, con al menos una pregunta de cada uno, y hasta ${maximoPreguntas} preguntas (el tope sube solo si hay más de ${maximoPreguntas} temas).</p>
      ${cuerpo}</div></section>`;
}
