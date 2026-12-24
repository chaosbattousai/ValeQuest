export function escape(text) {
  return String(text).replace(/[&<>"']/gu, letter => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[letter]);
}

export function prepareTables(root) {
  for (const table of root.querySelectorAll("table")) {
    const container = document.createElement("div");
    container.className = "table-scroll";
    container.setAttribute("role", "region");
    container.setAttribute("aria-label", "Tabla de consulta");
    container.tabIndex = 0;
    table.before(container);
    container.append(table);
  }
}

export function createGlossary(onLookup) {
  const floating = document.createElement("span");
  floating.className = "term-tip";
  floating.setAttribute("aria-hidden", "true");
  let activeButton;
  let pinned = false;
  let nextId = 0;

  function hide() {
    if (activeButton) activeButton.setAttribute("aria-expanded", "false");
    floating.remove();
    activeButton = null;
    pinned = false;
  }

  function show(button, pin = false) {
    if (activeButton !== button) hide();
    if (!activeButton) onLookup?.();
    activeButton = button;
    pinned ||= pin;
    button.setAttribute("aria-expanded", "true");
    floating.textContent = document.getElementById(button.getAttribute("aria-describedby")).textContent;
    (button.closest("dialog") ?? document.body).append(floating);
    const origin = button.getBoundingClientRect();
    const { width, height } = floating.getBoundingClientRect();
    const y = origin.bottom + height + 11 <= window.innerHeight ? origin.bottom + 5 : origin.top - height - 5;
    floating.style.left = `${Math.max(6, Math.min(origin.left, window.innerWidth - width - 6))}px`;
    floating.style.top = `${Math.max(6, y)}px`;
  }

  const term = goal => goal.closest?.(".term");
  document.addEventListener("pointerover", event => {
    const button = term(event.target);
    if (button && event.pointerType !== "touch") show(button);
  });
  document.addEventListener("pointerout", event => {
    if (!pinned && term(event.target) === activeButton && !activeButton?.contains(event.relatedTarget)
      && document.activeElement !== activeButton) hide();
  });
  document.addEventListener("focusin", event => {
    const button = term(event.target);
    if (button) show(button);
    else hide();
  });
  document.addEventListener("click", event => {
    const button = term(event.target);
    if (button && !(pinned && button === activeButton)) show(button, true);
    else hide();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !activeButton) return;
    event.preventDefault();
    event.stopPropagation();
    hide();
  }, true);
  document.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);

  function fragment(word, meaning) {
    const id = `meaning-${++nextId}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "term";
    button.textContent = word;
    button.setAttribute("aria-describedby", id);
    button.setAttribute("aria-expanded", "false");
    const description = document.createElement("span");
    description.id = id;
    description.className = "sr-only";
    description.textContent = meaning;
    const par = document.createDocumentFragment();
    par.append(button, description);
    return par;
  }

  function forWords(dictionary) {
    const normalize = word => word.toLocaleLowerCase("es");
    const meanings = new Map(Object.entries(dictionary).map(([k, v]) => [normalize(k), v]));
    const keys = [...meanings.keys()].sort((a, b) => b.length - a.length)
      .map(text => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
    const patron = keys.length ? new RegExp(`(?<![\\p{L}])(${keys.join("|")})(?![\\p{L}])`, "giu") : null;
    return {
      mark(root) {
        if (!patron) return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            return node.parentElement?.closest("button, label, select, textarea, input, [data-without-glossary]")
              ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
          }
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        for (const node of nodes) {
          const matches = [...node.data.matchAll(patron)];
          if (matches.length === 0) continue;
          const result = document.createDocumentFragment();
          let from = 0;
          for (const match of matches) {
            result.append(node.data.slice(from, match.index));
            result.append(fragment(match[0], meanings.get(normalize(match[0]))));
            from = match.index + match[0].length;
          }
          result.append(node.data.slice(from));
          node.replaceWith(result);
        }
      },
      supplement(root, texts) {
        if (!patron) return;
        const words = new Map([...texts.join(" · ").matchAll(patron)]
          .map(match => [normalize(match[0]), match[0]]));
        if (!words.size) return;
        const glossary = document.createElement("div");
        glossary.className = "exercise-glossary";
        glossary.append("En las opciones");
        for (const [key, word] of words) glossary.append(fragment(word, meanings.get(key)));
        root.append(glossary);
      }
    };
  }
  return { forWords, hide };
}

export function createDialog({ dialog, title, body, glossary }) {
  const close = dialog.querySelector("[data-action='close']");
  let origin;
  let after;

  function position(event) {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog && position(event)) dialog.close();
  });
  dialog.addEventListener("close", () => {
    glossary.hide();
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    const onClose = after;
    after = null;
    onClose?.();
  });

  function show(name, html, trigger, { dictionary, onClose } = {}) {
    glossary.hide();
    title.textContent = name;
    body.innerHTML = html;
    prepareTables(body);
    dictionary?.mark(body);
    body.parentElement.scrollTop = 0;
    if (!dialog.open) {
      origin = trigger ?? document.activeElement;
      after = onClose;
      dialog.showModal();
    } else {
      close.focus({ preventScroll: true });
    }
  }
  return {
    show,
    close(restoreFocus = true) {
      if (!restoreFocus) origin = null;
      dialog.close();
    }
  };
}
