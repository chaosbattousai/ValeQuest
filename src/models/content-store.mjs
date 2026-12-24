// The content being played, set once at start by the entry module: { catalogo, capitulos, rules, achievements }.
import { setRules } from "./game-rules.mjs";

let content = null;
export function setContent(next) {
  content = next;
  setRules(next.rules);
}
export const currentContent = () => content;
