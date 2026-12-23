// Medals: the picture of an item, the case with all of them and the shelf with the chosen ones.
import { escapar as e } from "./dialogs.mjs";
import { BOX } from "../models/item-fit.mjs";
import { MAX_LUCIDAS, medalPieces } from "../models/medals.mjs";
import { medalGroup } from "../models/store-model.mjs";

const iconSize = 88, margin = (BOX - iconSize) / 2;
const inBox = pixel => (margin + pixel * iconSize / 256).toFixed(1); // icons are 256 x 256

export function itemThumbnail({ icon, numberAt }, number) {
  const mark = number && numberAt ? `<text class="medalla-numero" x="${inBox(numberAt[0])}" y="${inBox(numberAt[1])}"
    text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="bold" font-family="system-ui, sans-serif" fill="#4a2506">${number}</text>` : "";
  return `<svg viewBox="0 0 ${BOX} ${BOX}" aria-hidden="true"><image data-imagen-tienda="${e(icon)}" x="${margin}" y="${margin}" width="${iconSize}" height="${iconSize}"/>${mark}</svg>`;
}

const groups = { bought: "Colección", subject: "Académicas", special: "Logros especiales" };
function medalDetail({ medal, award, text }, highlighted) {
  if (!award) return medal.id === highlighted ? "Destacada" : "";
  if (award.times === 0) return award.requirement;
  return `Ganada · ${text ?? `${award.times} ${award.unit[award.times === 1 ? 0 : 1]}`}`;
}

// Medals by where they come from. With `interactive`, the owned ones are buttons to show them or not.
export function medalCase(bought, highlighted, awards = [], items = [], { shown = [], interactive = false } = {}) {
  const pieces = medalPieces(bought, awards, items);
  if (!pieces.length) return "";
  const card = piece => {
    const { medal, award, number, key, owned } = piece, chosen = shown.includes(key), detail = medalDetail(piece, highlighted);
    const classes = [award?.times === 0 && "vitrina-bloqueada", (medal.id === highlighted || chosen) && "vitrina-destacada"].filter(Boolean).join(" ");
    const content = `${itemThumbnail(medal, number)}<span>${e(medal.name)}</span>${detail ? `<small>${e(detail)}</small>` : ""}`;
    return `<li data-medalla="${e(medal.id)}"${classes ? ` class="${classes}"` : ""}>${interactive && owned
      ? `<button type="button" class="medalla-lucir" data-action="lucir-medalla" data-clave="${e(key)}" aria-pressed="${chosen}">${content}<small class="medalla-accion">${chosen ? "Quitar" : "Lucir"}</small></button>`
      : content}</li>`;
  };
  return `<section class="vitrina-medallas" aria-label="Vitrina de medallas">${Object.entries(groups).map(([group, title]) => {
    const own = pieces.filter(({ medal }) => medalGroup(medal) === group);
    return own.length ? `<div class="vitrina-grupo"><h4>${title}</h4><ul>${own.map(card).join("")}</ul></div>` : "";
  }).join("")}</section>`;
}

// The medals the player chose, in that order.
export function medalShelf(pieces, shown) {
  const chosen = shown.map(key => pieces.find(piece => piece.key === key && piece.owned)).filter(Boolean).slice(0, MAX_LUCIDAS);
  return chosen.length ? `<ul class="repisa-medallas" aria-label="Medallas elegidas">${chosen.map(({ medal, number }) =>
    `<li>${itemThumbnail(medal, number)}<span class="sr-only">${e(medal.name)}</span></li>`).join("")}</ul>` : "";
}
