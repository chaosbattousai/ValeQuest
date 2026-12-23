// Chooses the content to play: the one in the database, the copy this device saved, or the one built into the page.
import { buildContent, imageType, isContent } from "../models/content-model.mjs";

const quiet = promise => Promise.resolve(promise).catch(() => null);

// Pictures the page does not carry: from this device or, the first time, from the server.
async function missingImages({ tables }, { bundledImages, cache, remote, offline }) {
  const files = [...new Set((tables.content_images ?? []).map(image => image.file))].filter(file => !Object.hasOwn(bundledImages, file));
  const found = await Promise.all(files.map(async file => {
    let source = await quiet(cache.readImage(file));
    if (!source && !offline) {
      source = await quiet(remote.image(file));
      if (source) await quiet(cache.writeImage(file, source));
    }
    return [file, source];
  }));
  return Object.fromEntries(found.filter(([, source]) => source));
}

export async function loadContent({ bundled, bundledImages, cache, remote, offline = false }) {
  const saved = await quiet(cache.read());
  let content = isContent(saved) ? saved : bundled;
  if (!offline) {
    const version = await quiet(remote.version());
    if (version && version !== content.version) {
      const latest = version === bundled.version ? bundled : await quiet(remote.content());
      if (isContent(latest)) {
        content = latest;
        // Saved games follow this content: without connection the device needs the same one.
        await quiet(cache.write(latest));
      }
    }
  }
  const images = { ...bundledImages, ...await missingImages(content, { bundledImages, cache, remote, offline }) };
  return { ...buildContent(content, file => images[file]), tables: content.tables, images };
}

export async function imageSourceFrom(file, blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${imageType(file)};base64,${btoa(text)}`;
}
