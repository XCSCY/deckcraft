// Renders a normalized slide as DOM. All text goes through textContent —
// model output is never interpreted as HTML.
import { THEMES, sectionOrdinal } from "./lib.js";

const pad = (n) => String(n).padStart(2, "0");

export function renderSlide(deck, slide, index) {
  const theme = THEMES[deck.theme] || THEMES.aurora;
  const el = document.createElement("div");
  el.className = `slide slide-${slide.type}`;
  el.style.setProperty("--s-bg", theme.bg);
  el.style.setProperty("--s-surface", theme.surface);
  el.style.setProperty("--s-text", theme.text);
  el.style.setProperty("--s-muted", theme.muted);
  el.style.setProperty("--s-accent", theme.accent);
  el.style.setProperty("--s-accent2", theme.accent2);

  const body = BODIES[slide.type] || BODIES.bullets;
  body(el, slide, index, deck);

  const density = textDensity(slide);
  if (density === "dense") el.classList.add("dense");

  el.append(footer(index, deck.slides.length));
  return el;
}

function textDensity(slide) {
  const buckets =
    slide.type === "twoCol"
      ? [...(slide.left?.bullets || []), ...(slide.right?.bullets || [])]
      : slide.bullets || [];
  const longest = Math.max(0, ...buckets.map((s) => [...s].length));
  if (slide.type === "twoCol") return buckets.length >= 6 || longest > 24 ? "dense" : "normal";
  return buckets.length >= 5 || longest > 26 ? "dense" : "normal";
}

function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function bullets(list, cls) {
  const ul = h("ul", cls || "bullet-list");
  for (const item of list) ul.append(h("li", null, item));
  return ul;
}

const BODIES = {
  cover(el, slide) {
    el.append(h("div", "orb orb-a"), h("div", "orb orb-b"));
    const inner = h("div", "cover-inner");
    inner.append(h("div", "kicker", "AI PRESENTATION · DECKCRAFT"));
    inner.append(h("h1", "slide-title", slide.title));
    inner.append(h("div", "accent-bar"));
    if (slide.subtitle) inner.append(h("p", "slide-subtitle", slide.subtitle));
    el.append(inner);
  },

  section(el, slide, index, deck) {
    el.append(h("div", "section-num", pad(sectionOrdinal(deck.slides, index))));
    const body = h("div", "section-body");
    body.append(h("div", "accent-bar"));
    body.append(h("h2", "slide-title", slide.title));
    if (slide.subtitle) body.append(h("p", "slide-subtitle", slide.subtitle));
    el.append(body);
  },

  bullets(el, slide) {
    const head = h("div", "slide-head");
    head.append(h("h2", "slide-title", slide.title));
    head.append(h("div", "accent-bar"));
    if (slide.subtitle) head.append(h("p", "slide-subtitle", slide.subtitle));
    el.append(head);
    if (slide.bullets.length) el.append(bullets(slide.bullets));
  },

  twoCol(el, slide) {
    el.append(h("h2", "slide-title", slide.title));
    const cols = h("div", "cols");
    for (const col of [slide.left, slide.right]) {
      if (!col) continue;
      const card = h("div", "col");
      if (col.heading) card.append(h("h3", "col-heading", col.heading));
      if (col.bullets.length) card.append(bullets(col.bullets, "col-list"));
      cols.append(card);
    }
    el.append(cols);
  },

  stat(el, slide) {
    el.append(h("h2", "slide-title stat-title", slide.title));
    const wrap = h("div", "stat-wrap");
    const main = h("div", "stat-main");
    main.append(h("div", "stat-value", slide.stat?.value || ""));
    if (slide.stat?.label) main.append(h("div", "stat-label", slide.stat.label));
    wrap.append(main);
    if (slide.bullets.length) {
      const side = h("div", "stat-side");
      side.append(h("div", "stat-rule"));
      side.append(bullets(slide.bullets, "stat-list"));
      wrap.append(side);
    }
    el.append(wrap);
  },

  quote(el, slide) {
    el.append(h("div", "quote-mark", "“"));
    el.append(h("div", "quote-rule"));
    el.append(h("blockquote", "quote-text", slide.quote));
    if (slide.cite) el.append(h("cite", "quote-cite", slide.cite));
  },

  closing(el, slide) {
    el.append(h("div", "orb orb-c"), h("div", "orb orb-d"));
    const inner = h("div", "closing-inner");
    inner.append(h("h2", "slide-title", slide.title));
    inner.append(h("div", "accent-bar"));
    if (slide.subtitle) inner.append(h("p", "slide-subtitle", slide.subtitle));
    el.append(inner);
  },
};

function footer(index, total) {
  const f = h("div", "slide-footer");
  f.append(h("span", "footer-brand", "DECKCRAFT"));
  f.append(h("span", "footer-page", `${pad(index + 1)} / ${pad(total)}`));
  return f;
}
