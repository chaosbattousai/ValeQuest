// Oro = una moneda por pregunta premiada (xpIds) más las bonificaciones de estudio.
// Cada bonificación tiene un identificador por periodo: ese es su límite.
export const bonificaciones = { repaso: 5, dragon: 15, aprobadoDragon: 0.8 };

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
  otorgar(datos, `repaso:${dia(new Date(ahora))}`, bonificaciones.repaso, ahora);

// Un Dragón aprobado y premiado por materia y semana.
export function premiarDragon(datos, materiaId, intento, ahora = Date.now()) {
  const aciertos = intento.preguntas.filter(p => p.correcta).length;
  if (aciertos < Math.ceil(intento.preguntas.length * bonificaciones.aprobadoDragon - 1e-9)) return 0;
  return otorgar(datos, `dragon:${materiaId}:${semana(new Date(ahora))}`, bonificaciones.dragon, ahora);
}

// Los aciertos de combate que ya habían dado una moneda (preguntas repetidas) pagan 1 de plata al terminar.
// Un premio por intento: su identificador es la fecha de cierre, así que sincronizar o repetir no lo duplica.
export const premiarRepeticiones = (datos, intento, ahora = Date.now()) => intento.plataRepetida > 0
  ? otorgar(datos, `combate:${intento.fecha}`, intento.plataRepetida, ahora) : 0;

export const premiosValidos = lista => Array.isArray(lista)
  && new Set(lista.map(p => p?.id)).size === lista.length
  && lista.every(p => typeof p?.id === "string" && Number.isInteger(p.cantidad) && p.cantidad > 0 && Number.isSafeInteger(p.momento));
