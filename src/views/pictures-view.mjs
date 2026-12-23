import { escape as e } from './dialogs.mjs';

// The build embeds the pictures; external addresses are never loaded.
export function picturesHtml(ids, resources, translate = false) {
 if (!Array.isArray(ids) || !resources) return '';
 return ids.map(id=>{
  const r=resources[id];
  if (!r || r.type!=='image' || typeof r.src!=='string' || !/^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/u.test(r.src) || !r.alt) return '';
  const t=translate?r.translations?.es:null;
  return `<details class="resource-picture"><summary>Ver recurso visual: ${e(r.title)}</summary><figure><button type="button" class="picture-enlarge" data-action="enlarge-picture" aria-pressed="false" aria-label="Ampliar imagen: ${e(r.title)}"><img src="${e(r.src)}" alt="${e(r.alt)}" loading="lazy"></button><figcaption><b>${e(r.title)}</b>${r.description?`<span>${e(r.description)}</span>`:''}${t?`<span class="translation" lang="es"><b>${e(t.title)}</b> · ${e(t.description)}</span>`:''}<small>Selecciona la imagen para ampliarla.</small></figcaption></figure></details>`;
 }).join('');
}

// Picture of a question: it shows at once and without a title, so its name does not give the answer away.
export function illustrationsHtml(ids, resources) {
 if (!Array.isArray(ids) || !resources) return '';
 return ids.map(id=>{
  const r=resources[id];
  if (!r || r.type!=='image' || typeof r.src!=='string' || !/^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/u.test(r.src) || !r.alt) return '';
  return `<figure class="illustration-question"><button type="button" class="picture-enlarge" data-action="enlarge-picture" aria-pressed="false" aria-label="Ampliar la ilustración"><img src="${e(r.src)}" alt="${e(r.alt)}"></button></figure>`;
 }).join('');
}
