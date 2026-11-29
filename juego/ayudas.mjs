export function escapar(texto) {
  return String(texto).replace(/[&<>"']/gu, letra => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[letra]);
}

export function prepararTablas(raiz) {
  for (const tabla of raiz.querySelectorAll("table")) {
    const contenedor = document.createElement("div");
    contenedor.className = "table-scroll";
    contenedor.setAttribute("role", "region");
    contenedor.setAttribute("aria-label", "Tabla de consulta");
    contenedor.tabIndex = 0;
    tabla.before(contenedor);
    contenedor.append(tabla);
  }
}

export function crearGlosario(alConsultar) {
  const flotante = document.createElement("span");
  flotante.className = "term-tip";
  flotante.setAttribute("aria-hidden", "true");
  let botonActivo;
  let fijado = false;
  let siguienteId = 0;

  function ocultar() {
    if (botonActivo) botonActivo.setAttribute("aria-expanded", "false");
    flotante.remove();
    botonActivo = null;
    fijado = false;
  }

  function mostrar(boton, fijar = false) {
    if (botonActivo !== boton) ocultar();
    if (!botonActivo) alConsultar?.();
    botonActivo = boton;
    fijado ||= fijar;
    boton.setAttribute("aria-expanded", "true");
    flotante.textContent = document.getElementById(boton.getAttribute("aria-describedby")).textContent;
    (boton.closest("dialog") ?? document.body).append(flotante);
    const origen = boton.getBoundingClientRect();
    const { width, height } = flotante.getBoundingClientRect();
    const y = origen.bottom + height + 11 <= window.innerHeight ? origen.bottom + 5 : origen.top - height - 5;
    flotante.style.left = `${Math.max(6, Math.min(origen.left, window.innerWidth - width - 6))}px`;
    flotante.style.top = `${Math.max(6, y)}px`;
  }

  const term = objetivo => objetivo.closest?.(".term");
  document.addEventListener("pointerover", evento => {
    const boton = term(evento.target);
    if (boton && evento.pointerType !== "touch") mostrar(boton);
  });
  document.addEventListener("pointerout", evento => {
    if (!fijado && term(evento.target) === botonActivo && !botonActivo?.contains(evento.relatedTarget)
      && document.activeElement !== botonActivo) ocultar();
  });
  document.addEventListener("focusin", evento => {
    const boton = term(evento.target);
    if (boton) mostrar(boton);
    else ocultar();
  });
  document.addEventListener("click", evento => {
    const boton = term(evento.target);
    if (boton && !(fijado && boton === botonActivo)) mostrar(boton, true);
    else ocultar();
  });
  document.addEventListener("keydown", evento => {
    if (evento.key !== "Escape" || !botonActivo) return;
    evento.preventDefault();
    evento.stopPropagation();
    ocultar();
  }, true);
  document.addEventListener("scroll", ocultar, true);
  window.addEventListener("resize", ocultar);

  function fragmento(termino, significado) {
    const id = `significado-${++siguienteId}`;
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "term";
    boton.textContent = termino;
    boton.setAttribute("aria-describedby", id);
    boton.setAttribute("aria-expanded", "false");
    const descripcion = document.createElement("span");
    descripcion.id = id;
    descripcion.className = "sr-only";
    descripcion.textContent = significado;
    const par = document.createDocumentFragment();
    par.append(boton, descripcion);
    return par;
  }

  function para(diccionario) {
    const normalizar = termino => termino.toLocaleLowerCase("es");
    const significados = new Map(Object.entries(diccionario).map(([k, v]) => [normalizar(k), v]));
    const claves = [...significados.keys()].sort((a, b) => b.length - a.length)
      .map(cadena => cadena.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
    const patron = claves.length ? new RegExp(`(?<![\\p{L}])(${claves.join("|")})(?![\\p{L}])`, "giu") : null;
    return {
      marcar(raiz) {
        if (!patron) return;
        const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
          acceptNode(nodo) {
            return nodo.parentElement?.closest("button, label, select, textarea, input, [data-sin-glosario]")
              ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
          }
        });
        const nodos = [];
        while (walker.nextNode()) nodos.push(walker.currentNode);
        for (const nodo of nodos) {
          const coincidencias = [...nodo.data.matchAll(patron)];
          if (coincidencias.length === 0) continue;
          const resultado = document.createDocumentFragment();
          let desde = 0;
          for (const coincidencia of coincidencias) {
            resultado.append(nodo.data.slice(desde, coincidencia.index));
            resultado.append(fragmento(coincidencia[0], significados.get(normalizar(coincidencia[0]))));
            desde = coincidencia.index + coincidencia[0].length;
          }
          resultado.append(nodo.data.slice(desde));
          nodo.replaceWith(resultado);
        }
      },
      complementar(raiz, textos) {
        if (!patron) return;
        const terminos = new Map([...textos.join(" · ").matchAll(patron)]
          .map(coincidencia => [normalizar(coincidencia[0]), coincidencia[0]]));
        if (!terminos.size) return;
        const glosario = document.createElement("div");
        glosario.className = "exercise-glossary";
        glosario.append("En las opciones");
        for (const [clave, termino] of terminos) glosario.append(fragmento(termino, significados.get(clave)));
        raiz.append(glosario);
      }
    };
  }
  return { para, ocultar };
}

export function crearDialogo({ dialogo, titulo, cuerpo, glosario }) {
  const cerrar = dialogo.querySelector("[data-action='cerrar']");
  let origen;
  let despues;

  function posicion(evento) {
    const rect = dialogo.getBoundingClientRect();
    return evento.clientX < rect.left || evento.clientX > rect.right || evento.clientY < rect.top || evento.clientY > rect.bottom;
  }
  cerrar.addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("keydown", evento => {
    if (evento.key === "Escape" && !evento.defaultPrevented) {
      evento.preventDefault();
      dialogo.close();
    }
  });
  dialogo.addEventListener("click", evento => {
    if (evento.target === dialogo && posicion(evento)) dialogo.close();
  });
  dialogo.addEventListener("close", () => {
    glosario.ocultar();
    if (origen?.isConnected) origen.focus({ preventScroll: true });
    const alCerrar = despues;
    despues = null;
    alCerrar?.();
  });

  function mostrar(nombre, html, disparador, { diccionario, alCerrar } = {}) {
    glosario.ocultar();
    titulo.textContent = nombre;
    cuerpo.innerHTML = html;
    prepararTablas(cuerpo);
    diccionario?.marcar(cuerpo);
    cuerpo.parentElement.scrollTop = 0;
    if (!dialogo.open) {
      origen = disparador ?? document.activeElement;
      despues = alCerrar;
      dialogo.showModal();
    } else {
      cerrar.focus({ preventScroll: true });
    }
  }
  return {
    mostrar,
    cerrar(restaurarFoco = true) {
      if (!restaurarFoco) origen = null;
      dialogo.close();
    }
  };
}
