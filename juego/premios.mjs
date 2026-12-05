// El saldo se cuenta en cobre: 1 por pregunta premiada (xpIds) más las bonificaciones de estudio.
// Cada bonificación tiene un identificador por periodo o por logro: ese es su límite.
// Cobre: aciertos. Plata: constancia (repaso diario, misión superada). Oro: grandes victorias (Gólem, Dragón).
export const bonificaciones = { repaso: 50, dragon: 150, mision: 30, golem: 100, aprobadoDragon: 0.8 };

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
  otorgar(datos, `repaso:${dia(new Date(ahora))}`, bonificaciones.repaso, ahora);

// Un Dragón aprobado y premiado por materia y semana.
export function premiarDragon(datos, materiaId, intento, ahora = Date.now()) {
  const aciertos = intento.preguntas.filter(p => p.correcta).length;
  if (aciertos < Math.ceil(intento.preguntas.length * bonificaciones.aprobadoDragon - 1e-9)) return 0;
  return otorgar(datos, `dragon:${materiaId}:${semana(new Date(ahora))}`, bonificaciones.dragon, ahora);
}

// Los aciertos de combate que ya habían dado una moneda (preguntas repetidas) pagan 1 de cobre al terminar.
// Un premio por intento: su identificador es la fecha de cierre, así que sincronizar o repetir no lo duplica.
export const premiarRepeticiones = (datos, intento, ahora = Date.now()) => intento.cobreRepetido > 0
  ? otorgar(datos, `combate:${intento.fecha}`, intento.cobreRepetido, ahora) : 0;

// Una vez por misión: la primera vez que se supera (plata). Una vez por parcial: la primera victoria contra su Gólem (oro).
export const premiarMision = (datos, temaId, ahora = Date.now()) => otorgar(datos, `mision:${temaId}`, bonificaciones.mision, ahora);
export const premiarGolem = (datos, capituloId, ahora = Date.now()) => otorgar(datos, `golem:${capituloId}`, bonificaciones.golem, ahora);

export const premiosValidos = lista => Array.isArray(lista)
  && new Set(lista.map(p => p?.id)).size === lista.length
  && lista.every(p => typeof p?.id === "string" && Number.isInteger(p.cantidad) && p.cantidad > 0 && Number.isSafeInteger(p.momento));
