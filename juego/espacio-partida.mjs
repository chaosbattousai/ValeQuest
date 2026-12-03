const clavesPartida = ["valequest.perfil", "valequest.entrenamiento", "valequest.estado.nube", "valequest.perfil.antes-del-acceso"];

export function espacioPartida(perfil, almacenamiento = localStorage) {
  const sufijo = `:${perfil}`;
  const claveMigrada = `valequest.partida.migrada${sufijo}`;
  const destino = clave => clavesPartida.includes(clave) ? `${clave}${sufijo}` : clave;
  if (!almacenamiento.getItem(claveMigrada)) {
    const estado = almacenamiento.getItem("valequest.estado.nube");
    let perfilAnterior;
    try { perfilAnterior = JSON.parse(estado)?.perfil; } catch {}
    if (perfilAnterior === perfil) {
      for (const clave of clavesPartida) {
        const anterior = almacenamiento.getItem(clave);
        if (anterior !== null && almacenamiento.getItem(destino(clave)) === null) almacenamiento.setItem(destino(clave), anterior);
      }
    }
    almacenamiento.setItem(claveMigrada, "1");
  }
  return {
    getItem: clave => almacenamiento.getItem(destino(clave)),
    setItem: (clave, valor) => almacenamiento.setItem(destino(clave), valor),
    removeItem: clave => almacenamiento.removeItem(destino(clave))
  };
}
