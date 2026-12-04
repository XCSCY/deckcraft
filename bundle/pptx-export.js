// Build a real .pptx from a normalized deck. The PptxGenJS constructor is
// injected so the same code runs in the browser and in Node tests.
import { THEMES, sectionOrdinal } from "./lib.js";

export const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const W = 10;
const H = 5.625;
const M = 0.62;
const FONT = "Microsoft YaHei";

export function buildPptx(deck, PptxGenJS) {
  const theme = THEMES[deck.theme] || THEMES.aurora;
  const t = mapTheme(theme);

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = "DeckCraft";
  pptx.company = "DeckCraft";
  pptx.title = deck.title || "DeckCraft";
  pptx.subject = deck.subtitle || "";

  const total = deck.slides.length;
  deck.slides.forEach((slide, i) => {
    const s = pptx.addSlide();
    s.background = { color: t.bg };
    const ctx = { pptx, s, t, slide, i, total, sectionNo: sectionOrdinal(deck.slides, i) };
    const render = LAYOUTS[slide.type] || LAYOUTS.bullets;
    render(ctx);
    footer(ctx);
    if (slide.notes) s.addNotes(slide.notes);
  });

  return pptx;
}

function mapTheme(theme) {
  return {
    bg: c(theme.bg),
    surface: c(theme.surface),
    text: c(theme.text),
    muted: c(theme.muted),
    accent: c(theme.accent),
    accent2: c(theme.accent2),
  };
}

const c = (hex) => String(hex).replace("#", "").toUpperCase();
const pad = (n) => String(n).padStart(2, "0");
const len = (s) => [...String(s || "")].length;

function rect(ctx, x, y, w, h, color, transparency = 0) {
  ctx.s.addShape(ctx.pptx.ShapeType.rect, {
    x,
    y,
    w,
    h,
    fill: { color, transparency },
    line: { color, width: 0 },
  });
}

function text(ctx, str, opts) {
  if (!str) return;
  ctx.s.addText(String(str), {
    fontFace: FONT,
    color: ctx.t.text,
    ...opts,
  });
}

/* ---------- layouts ---------- */

const LAYOUTS = {
  cover(ctx) {
    const { s, t, slide } = ctx;
    s.addShape(ctx.pptx.ShapeType.ellipse, {
      x: 7.15,
      y: -1.55,
      w: 4.7,
      h: 4.7,
      fill: { color: t.accent2, transparency: 86 },
      line: { color: t.accent2, width: 0 },
    });
    s.addShape(ctx.pptx.ShapeType.ellipse, {
      x: 8.55,
      y: 3.55,
      w: 1.05,
      h: 1.05,
      fill: { color: t.accent, transparency: 100 },
      line: { color: t.accent, width: 2 },
    });

    text(ctx, "AI PRESENTATION · DECKCRAFT", {
      x: M,
      y: 0.82,
      w: 6,
      h: 0.3,
      fontSize: 9,
      bold: true,
      color: t.accent,
      charSpacing: 3,
    });
    text(ctx, slide.title, {
      x: M,
      y: 1.24,
      w: 6.6,
      h: 1.55,
      fontSize: len(slide.title) > 22 ? 30 : 36,
      bold: true,
      color: t.text,
      valign: "top",
      fit: "shrink",
      lineSpacingMultiple: 1.08,
    });
    rect(ctx, M, 2.98, 0.9, 0.06, t.accent);
    text(ctx, slide.subtitle, {
      x: M,
      y: 3.22,
      w: 6.2,
      h: 0.75,
      fontSize: 14,
      color: t.muted,
      fit: "shrink",
    });
  },

  section(ctx) {
    const { s, t, slide, sectionNo } = ctx;
    text(ctx, pad(sectionNo), {
      x: M,
      y: 0.55,
      w: 4,
      h: 2.1,
      fontSize: 110,
      bold: true,
      color: t.accent2,
      transparency: 78,
      valign: "middle",
    });
    rect(ctx, M, 2.62, 0.9, 0.055, t.accent);
    text(ctx, slide.title, {
      x: M,
      y: 2.88,
      w: 8.4,
      h: 1.0,
      fontSize: 30,
      bold: true,
      fit: "shrink",
    });
    text(ctx, slide.subtitle, {
      x: M,
      y: 3.92,
      w: 8.2,
      h: 0.55,
      fontSize: 13,
      color: t.muted,
      fit: "shrink",
    });
  },

  bullets(ctx) {
    const { s, t, slide } = ctx;
    const longest = Math.max(0, ...slide.bullets.map(len));
    const size = slide.bullets.length >= 5 || longest > 30 ? 14 : 16;

    text(ctx, slide.title, {
      x: M,
      y: 0.6,
      w: 8.6,
      h: 0.72,
      fontSize: 26,
      bold: true,
      fit: "shrink",
    });
    rect(ctx, M, 1.26, 0.72, 0.05, t.accent);
    text(ctx, slide.subtitle, {
      x: M,
      y: 1.38,
      w: 8.2,
      h: 0.35,
      fontSize: 11,
      color: t.muted,
    });

    const runs = slide.bullets.map((b) => ({
      text: b,
      options: {
        bullet: { code: "25AA" },
        breakLine: true,
        paraSpaceAfter: slide.bullets.length >= 5 ? 9 : 13,
      },
    }));
    if (runs.length) {
      ctx.s.addText(runs, {
        x: M,
        y: 1.68,
        w: 8.7,
        h: 3.25,
        fontFace: FONT,
        color: t.text,
        fontSize: size,
        lineSpacingMultiple: 1.28,
        fit: "shrink",
        valign: "top",
      });
    }
  },

  twoCol(ctx) {
    const { s, t, slide } = ctx;
    text(ctx, slide.title, {
      x: M,
      y: 1.1,
      w: 8.6,
      h: 0.6,
      fontSize: 24,
      bold: true,
      fit: "shrink",
    });

    const cols = [
      { col: slide.left, x: M },
      { col: slide.right, x: 5.15 },
    ];
    for (const { col, x } of cols) {
      if (!col) continue;
      s.addShape(ctx.pptx.ShapeType.roundRect, {
        x,
        y: 1.78,
        w: 4.23,
        h: 2.85,
        fill: { color: t.surface },
        line: { color: t.accent, width: 1, transparency: 78 },
        rectRadius: 0.08,
      });
      text(ctx, col.heading, {
        x: x + 0.28,
        y: 1.98,
        w: 3.7,
        h: 0.4,
        fontSize: 14,
        bold: true,
        color: t.accent,
        fit: "shrink",
      });
      const longest = Math.max(0, ...(col.bullets || []).map(len));
      if (col.bullets?.length) {
        ctx.s.addText(
          col.bullets.map((b) => ({
            text: b,
            options: { bullet: { code: "25AA" }, breakLine: true, paraSpaceAfter: 8 },
          })),
          {
            x: x + 0.28,
            y: 2.42,
            w: 3.68,
            h: 1.95,
            fontFace: FONT,
            color: t.text,
            fontSize: longest > 26 ? 11.5 : 12.5,
            lineSpacingMultiple: 1.24,
            fit: "shrink",
            valign: "top",
          },
        );
      }
    }
  },

  stat(ctx) {
    const { s, t, slide } = ctx;
    text(ctx, slide.title, {
      x: M,
      y: 1.12,
      w: 8.6,
      h: 0.5,
      fontSize: 18,
      bold: true,
      color: t.muted,
      fit: "shrink",
    });

    const stat = slide.stat || { value: "", label: "" };
    text(ctx, stat.value, {
      x: M,
      y: 1.7,
      w: 3.5,
      h: 1.4,
      fontSize: 60,
      bold: true,
      color: t.accent,
      valign: "middle",
      fit: "shrink",
    });
    text(ctx, stat.label, {
      x: M,
      y: 3.16,
      w: 3.4,
      h: 0.7,
      fontSize: 11.5,
      color: t.muted,
      fit: "shrink",
    });

    if (slide.bullets?.length) {
      rect(ctx, 4.28, 1.75, 0.035, 2.8, t.accent, 75);
      ctx.s.addText(
        slide.bullets.map((b) => ({
          text: b,
          options: { bullet: { code: "25AA" }, breakLine: true, paraSpaceAfter: 12 },
        })),
        {
          x: 4.5,
          y: 1.75,
          w: 4.85,
          h: 2.8,
          fontFace: FONT,
          color: t.text,
          fontSize: 13.5,
          lineSpacingMultiple: 1.3,
          fit: "shrink",
          valign: "top",
        },
      );
    }
  },

  quote(ctx) {
    const { s, t, slide } = ctx;
    text(ctx, "“", {
      x: M - 0.1,
      y: 0.7,
      w: 2,
      h: 1.2,
      fontSize: 88,
      bold: true,
      color: t.accent2,
      transparency: 72,
    });
    rect(ctx, M, 1.62, 0.055, 2.35, t.accent);
    text(ctx, slide.quote, {
      x: 1.12,
      y: 1.5,
      w: 7.7,
      h: 2.55,
      fontSize: len(slide.quote) > 40 ? 17 : 21,
      lineSpacingMultiple: 1.3,
      fit: "shrink",
      valign: "middle",
    });
    text(ctx, slide.cite, {
      x: 1.12,
      y: 4.12,
      w: 7.6,
      h: 0.35,
      fontSize: 11,
      color: t.muted,
    });
  },

  closing(ctx) {
    const { s, t, slide } = ctx;
    s.addShape(ctx.pptx.ShapeType.ellipse, {
      x: 7.7,
      y: 0.3,
      w: 2.6,
      h: 2.6,
      fill: { color: t.accent, transparency: 88 },
      line: { color: t.accent, width: 0 },
    });
    s.addShape(ctx.pptx.ShapeType.ellipse, {
      x: 6.9,
      y: 3.7,
      w: 0.8,
      h: 0.8,
      fill: { color: t.accent2, transparency: 100 },
      line: { color: t.accent2, width: 2 },
    });
    text(ctx, slide.title, {
      x: 1.1,
      y: 1.85,
      w: 7.8,
      h: 0.95,
      fontSize: 34,
      bold: true,
      align: "center",
      fit: "shrink",
    });
    rect(ctx, 4.62, 3.02, 0.76, 0.05, t.accent);
    text(ctx, slide.subtitle, {
      x: 1.3,
      y: 3.22,
      w: 7.4,
      h: 0.6,
      fontSize: 13,
      color: t.muted,
      align: "center",
      fit: "shrink",
    });
  },
};

function footer(ctx) {
  const { s, t, i, total } = ctx;
  text(ctx, "DECKCRAFT", {
    x: M,
    y: H - 0.44,
    w: 2.4,
    h: 0.24,
    fontSize: 7.5,
    bold: true,
    color: t.muted,
    charSpacing: 2,
  });
  text(ctx, `${pad(i + 1)} / ${pad(total)}`, {
    x: W - M - 1.2,
    y: H - 0.44,
    w: 1.2,
    h: 0.24,
    fontSize: 7.5,
    color: t.muted,
    align: "right",
  });
}
