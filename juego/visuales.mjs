import { escapar as e } from './ayudas.mjs';

// Los recursos llegan embebidos por la compilación; nunca se cargan URLs externas.
export function mostrarVisuales(ids, recursos, traducir = false) {
 if (!Array.isArray(ids) || !recursos) return '';
 return ids.map(id=>{
  const r=recursos[id];
  if (!r || r.tipo!=='imagen' || typeof r.src!=='string' || !/^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/u.test(r.src) || !r.alt) return '';
  const t=traducir?r.traducciones?.es:null;
  return `<details class="recurso-visual"><summary>Ver recurso visual: ${e(r.titulo)}</summary><figure><button type="button" class="visual-ampliar" data-action="ampliar-visual" aria-pressed="false" aria-label="Ampliar imagen: ${e(r.titulo)}"><img src="${e(r.src)}" alt="${e(r.alt)}" loading="lazy"></button><figcaption><b>${e(r.titulo)}</b>${r.descripcion?`<span>${e(r.descripcion)}</span>`:''}${t?`<span class="traduccion" lang="es"><b>${e(t.titulo)}</b> · ${e(t.descripcion)}</span>`:''}<small>Selecciona la imagen para ampliarla.</small></figcaption></figure></details>`;
 }).join('');
}

// Ilustración de pregunta: se ve de inmediato y sin título, para que el nombre no delate la respuesta.
export function mostrarIlustraciones(ids, recursos) {
 if (!Array.isArray(ids) || !recursos) return '';
 return ids.map(id=>{
  const r=recursos[id];
  if (!r || r.tipo!=='imagen' || typeof r.src!=='string' || !/^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/u.test(r.src) || !r.alt) return '';
  return `<figure class="ilustracion-pregunta"><button type="button" class="visual-ampliar" data-action="ampliar-visual" aria-pressed="false" aria-label="Ampliar la ilustración"><img src="${e(r.src)}" alt="${e(r.alt)}"></button></figure>`;
 }).join('');
}
