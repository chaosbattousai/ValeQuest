// El saldo se cuenta en cobre: 1 por pregunta premiada (xpIds) más las bonificaciones de estudio.
// Cada bonificación tiene un identificador por periodo o por logro: ese es su límite.
// Cobre: aciertos. Plata: constancia (repaso diario, misión superada). Oro: grandes victorias (Gólem, Dragón).
import { currentRules, reaches, rulesOf } from "./game-rules.mjs";
import { resultadoJefe } from "./boss-rules.mjs";

// Versión 2: la moneda pasa de «una moneda» a cobre/plata/oro. Los aciertos conservan su valor (1 de cobre)
// y las bonificaciones del repaso y el Dragón se valoran de nuevo (×10: antes 5 y 15, ahora 50 y 150 de cobre).
export const VERSION_ECONOMIA = 2;
export function migrarEconomia(datos) {
  if (!datos || typeof datos !== "object" || (datos.economia ?? 1) >= VERSION_ECONOMIA) return datos;
  const premios = Array.isArray(datos.premios)
    ? datos.premios.map(premio => /^(repaso|dragon):/u.test(premio?.id) ? { ...premio, cantidad: premio.cantidad * 10 } : premio) : datos.premios;
  return { ...datos, ...(premios === undefined ? {} : { premios }), economia: VERSION_ECONOMIA };
}

const dos = n => String(n).padStart(2, "0");
const dia = fecha => `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
// La semana se identifica por su lunes, en hora local.
const semana = fecha => dia(new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() - (fecha.getDay() + 6) % 7));

export const oroTotal = datos => (datos.xpIds?.length ?? 0)
  + (datos.premios ?? []).reduce((suma, premio) => suma + premio.cantidad, 0)
  + (datos.ajustesOro ?? []).reduce((suma, ajuste) => suma + ajuste.cantidad, 0);

export const ajustesOroValidos = lista => Array.isArray(lista)
  && new Set(lista.map(ajuste => ajuste?.id)).size === lista.length
  && lista.every(ajuste => typeof ajuste?.id === "string" && Number.isSafeInteger(ajuste.cantidad)
    && ajuste.cantidad > 0 && typeof ajuste.motivo === "string" && Number.isSafeInteger(ajuste.momento));

function otorgar(datos, id, cantidad, momento) {
  const lista = datos.premios ??= [];
  if (lista.some(premio => premio.id === id)) return 0;
  lista.push({ id, cantidad, momento });
  return cantidad;
}

// Un repaso espaciado premiado por día.
export const premiarRepaso = (datos, ahora = Date.now()) =>
  otorgar(datos, `repaso:${dia(new Date(ahora))}`, currentRules().dailyReviewReward, ahora);

// Un Dragón aprobado y premiado por materia y semana.
export function premiarDragon(datos, materiaId, intento, ahora = Date.now()) {
  const aciertos = intento.preguntas.filter(p => p.correcta).length;
  if (!reaches(aciertos, intento.preguntas.length, rulesOf(intento).winPercent)) return 0;
  return otorgar(datos, `dragon:${materiaId}:${semana(new Date(ahora))}`, currentRules().finalBossReward, ahora);
}

// Los aciertos de combate que ya habían dado una moneda (preguntas repetidas) pagan 1 de cobre al terminar.
// Un premio por intento: su identificador es la fecha de cierre, así que sincronizar o repetir no lo duplica.
export const premiarRepeticiones = (datos, intento, ahora = Date.now()) => intento.cobreRepetido > 0
  ? otorgar(datos, `combate:${intento.fecha}`, intento.cobreRepetido, ahora) : 0;

// Una vez por misión: la primera vez que se supera (plata). Una vez por parcial: la primera victoria contra su Gólem (oro).
export const premiarMision = (datos, temaId, ahora = Date.now()) => otorgar(datos, `mision:${temaId}`, currentRules().missionReward, ahora);
// El Gólem completo paga lo que falte hasta el premio completo: lo ya cobrado por temas elegidos de ese parcial se descuenta.
export function premiarGolem(datos, capituloId, ahora = Date.now()) {
  const cobrado = (datos.premios ?? []).filter(premio => premio.id.startsWith(`golem-tema:${capituloId}:`))
    .reduce((suma, premio) => suma + premio.cantidad, 0);
  const resto = currentRules().bossReward - cobrado;
  return resto > 0 ? otorgar(datos, `golem:${capituloId}`, resto, ahora) : 0;
}

// Gólem de temas elegidos: cada tema paga una porción del premio completo (redondeada hacia abajo), una sola vez.
export const oroPorTema = (totalTemas, { bossReward, chosenTopicsPercent } = currentRules()) =>
  totalTemas > 0 ? Math.floor(chosenTopicsPercent * bossReward / 100 / totalTemas) : 0;

// No paga si el Gólem completo de ese parcial ya se cobró.
export function premiarGolemElegido(datos, capituloId, temasElegidos, totalTemas, ahora = Date.now()) {
  if ((datos.premios ?? []).some(premio => premio.id === `golem:${capituloId}`)) return 0;
  const parte = oroPorTema(totalTemas);
  if (!parte) return 0;
  return temasElegidos.reduce((suma, temaId) => suma + otorgar(datos, `golem-tema:${capituloId}:${temaId}`, parte, ahora), 0);
}

// Recorre en orden las victorias contra el Gólem de un parcial y devuelve los premios nuevos. Repetirlo no duplica.
// `temas` es la lista de ids de tema del parcial (o solo cuántos son); con la lista, los temas elegidos que no son del parcial no pagan.
export function premiarGolems(datos, capituloId, temas, simulacros, ahora = Date.now()) {
  const ids = Array.isArray(temas) ? temas : null;
  const totalTemas = ids ? ids.length : temas;
  const antes = (datos.premios ?? []).length;
  for (const intento of simulacros ?? []) {
    if (!intento.combate || !intento.seleccion?.includes(capituloId) || !resultadoJefe(intento).victoria) continue;
    if (intento.temasElegidos === undefined) premiarGolem(datos, capituloId, ahora);
    else if (Array.isArray(intento.temasElegidos)) {
      const propios = ids ? intento.temasElegidos.filter(id => ids.includes(id)) : intento.temasElegidos;
      premiarGolemElegido(datos, capituloId, [...new Set(propios)], totalTemas, ahora);
    }
  }
  return (datos.premios ?? []).slice(antes).map(({ id, cantidad }) => ({ id, cantidad }));
}

export const premiosValidos = lista => Array.isArray(lista)
  && new Set(lista.map(p => p?.id)).size === lista.length
  && lista.every(p => typeof p?.id === "string" && Number.isInteger(p.cantidad) && p.cantidad > 0 && Number.isSafeInteger(p.momento));
