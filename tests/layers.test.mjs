// The layers of src/ and what each one may use. A file in the wrong layer, or one that reaches past its own, fails here.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../src/", import.meta.url);
const files = readdirSync(root, { recursive: true }).map(file => file.replaceAll("\\", "/")).filter(file => file.endsWith(".mjs"));
const layerOf = file => file.includes("/") ? file.split("/")[0] : "start";
const mayImport = { models: ["models"], data: ["models", "data"], views: ["models", "views"], controllers: ["models", "data", "views", "controllers"], start: ["models", "data", "views", "controllers"] };
// Comments and texts are not code.
const codeOf = file => readFileSync(new URL(file, root), "utf8").replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gmu, "");

test("Every module lives in a layer", () => {
  assert.deepEqual(files.filter(file => !Object.hasOwn(mayImport, layerOf(file))), []);
  assert.deepEqual(files.filter(file => layerOf(file) === "start"), ["main.mjs"]);
});

test("Each layer only imports from the ones it may use", () => {
  const wrong = files.flatMap(file => [...codeOf(file).matchAll(/(?:from\s+|import\s*\()["'](\.[^"']+)["']/gu)]
    .map(([, path]) => new URL(path, new URL(file, root)).href.slice(root.href.length))
    .filter(target => !mayImport[layerOf(file)].includes(layerOf(target))).map(target => `${file} -> ${target}`));
  assert.deepEqual(wrong, []);
});

test("The domain knows nothing about the page, the storage or the network", () => {
  const wrong = files.filter(file => layerOf(file) === "models")
    .filter(file => /\b(?:document|window|localStorage|sessionStorage|indexedDB|navigator|fetch|querySelector(?:All)?|innerHTML|addEventListener)\b/u.test(codeOf(file)));
  assert.deepEqual(wrong, []);
});

test("Only the data layer uses the storage and the network", () => {
  const wrong = files.filter(file => layerOf(file) !== "data").filter(file => /\b(?:localStorage|sessionStorage|indexedDB|fetch\s*\()/u.test(codeOf(file)));
  assert.deepEqual(wrong, []);
});

test("Only the views write HTML", () => {
  const wrong = files.filter(file => ["models", "data", "controllers", "start"].includes(layerOf(file)))
    .filter(file => /<(?:div|p|button|span|section|article|h[1-6]|ul|ol|li|label|input|form|table|img|small|strong|option|dialog)\b/u.test(codeOf(file)));
  assert.deepEqual(wrong, []);
});
