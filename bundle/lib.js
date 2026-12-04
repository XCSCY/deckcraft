// Pure logic shared by the UI and tests. No DOM, no host APIs.

export const THEMES = {
  aurora: {
    label: "极光",
    bg: "#0B1020",
    surface: "#161C33",
    text: "#F4F6FF",
    muted: "#A7AEC8",
    accent: "#FF9E6C",
    accent2: "#B388FF",
  },
  paper: {
    label: "纸感",
    bg: "#F7F3EA",
    surface: "#FFFFFF",
    text: "#201C16",
    muted: "#6F675A",
    accent: "#C2410C",
    accent2: "#1D4ED8",
  },
  forest: {
    label: "森林",
    bg: "#0D1F1A",
    surface: "#16322B",
    text: "#ECFDF5",
    muted: "#9DBFB2",
    accent: "#6EE7B7",
    accent2: "#FDE68A",
  },
  sunset: {
    label: "落日",
    bg: "#2A1220",
    surface: "#3D1B2F",
    text: "#FFF1F2",
    muted: "#D8A7B6",
    accent: "#FB7185",
    accent2: "#FDBA74",
  },
};

export const THEME_IDS = Object.keys(THEMES);
export const TONES = ["专业", "轻松", "热情", "学术"];
export const SLIDE_TYPES = ["cover", "section", "bullets", "twoCol", "stat", "quote", "closing"];

// Models do not always emit our exact enum. Map the common spellings instead
// of rejecting a usable deck.
const TYPE_ALIASES = {
  "two-column": "twoCol",
  twocol: "twoCol",
  columns: "twoCol",
  comparison: "twoCol",
  stats: "stat",
  "big-number": "stat",
  metric: "stat",
  agenda: "bullets",
  points: "bullets",
  content: "bullets",
  summary: "bullets",
  end: "closing",
  ending: "closing",
  thanks: "closing",
  outro: "closing",
  intro: "section",
  divider: "section",
};

const SYSTEM_PROMPT = `你是一位顶级演示文稿设计顾问，擅长把任何主题拆成叙事清晰、每页只讲一件事的幻灯片。

输出要求：
1. 只输出一个 JSON 对象。不要 Markdown 代码块，不要任何解释、前后缀或注释。
2. JSON 结构：
{
  "title": "演示标题（不超过 30 字）",
  "subtitle": "副标题（不超过 40 字，可为空字符串）",
  "theme": "aurora | paper | forest | sunset",
  "slides": [
    {
      "type": "cover | section | bullets | twoCol | stat | quote | closing",
      "title": "本页标题（不超过 24 字）",
      "subtitle": "可选，不超过 40 字",
      "bullets": ["要点，不超过 40 字"],
      "left":  { "heading": "小标题", "bullets": ["…"] },
      "right": { "heading": "小标题", "bullets": ["…"] },
      "stat":  { "value": "3×", "label": "指标说明，不超过 20 字" },
      "quote": "引语，不超过 80 字",
      "cite": "出处，不超过 30 字",
      "notes": "演讲者备注，1-2 句，说明这页怎么讲"
    }
  ]
}
3. 第一页必须是 cover，最后一页必须是 closing。中间用 section 分段，用 bullets / twoCol / stat / quote 展开。
4. bullets 每页 3-5 条，每条是一个具体判断或行动，不要空话；twoCol 两栏各 2-4 条。
5. 全部使用用户要求的语言。不要使用 Markdown 符号（#、*、-）。
6. theme 按内容气质选择：科技/未来用 aurora 或 forest，商业/正式用 paper，创意/营销用 sunset。`;

export function buildMessages(opts = {}) {
  const topic = str(opts.topic, 400) || "未命名主题";
  const audience = str(opts.audience, 120);
  const outline = str(opts.outline, 2000);
  const count = clampInt(opts.slideCount, 4, 16, 8);
  const tone = TONES.includes(opts.tone) ? opts.tone : TONES[0];
  const lang = opts.language === "en" ? "en" : "zh";

  const lines = [
    `主题：${topic}`,
    audience ? `受众：${audience}` : "",
    `页数：${count} 页（含封面与结尾）`,
    `语气：${tone}`,
    `语言：${lang === "zh" ? "简体中文" : "English"}`,
    outline ? `用户提供的大纲（必须覆盖）：\n${outline}` : "",
  ].filter(Boolean);

  return {
    systemPrompt: SYSTEM_PROMPT,
    messages: [{ role: "user", content: lines.join("\n") }],
    maxTokens: 4096,
    temperature: 0.7,
  };
}

export function parseDeck(text) {
  if (typeof text !== "string" || !text.trim()) return { error: "empty" };
  let s = text.replace(/^﻿/, "").trim();

  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) return { error: "no_json" };

  const body = s.slice(start, end + 1);
  const attempts = [body];
  const repaired = body.replace(/,\s*([}\]])/g, "$1");
  if (repaired !== body) attempts.push(repaired);

  for (const attempt of attempts) {
    try {
      const obj = JSON.parse(attempt);
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        return { deck: normalizeDeck(obj) };
      }
    } catch {
      // try the next candidate
    }
  }
  return { error: "invalid_json" };
}

export function normalizeDeck(raw, opts = {}) {
  let src = raw && typeof raw === "object" ? raw : {};
  if (!Array.isArray(src.slides) && src.deck && typeof src.deck === "object") src = src.deck;

  const themeRaw = typeof src.theme === "string" ? src.theme.toLowerCase() : "";
  const theme = THEME_IDS.includes(themeRaw)
    ? themeRaw
    : THEME_IDS.includes(opts.theme)
      ? opts.theme
      : "aurora";

  const title = str(src.title, 30) || str(src.slides?.[0]?.title, 30) || "未命名演示";
  const subtitle = str(src.subtitle, 60);
  const rawSlides = Array.isArray(src.slides) ? src.slides.slice(0, 16) : [];
  const slides = rawSlides
    .map((s, i) => normalizeSlide(s, i, rawSlides.length, title))
    .filter(Boolean);

  if (!slides.length) {
    slides.push({
      type: "cover",
      title,
      subtitle,
      bullets: [],
      notes: "",
      left: null,
      right: null,
      stat: null,
      quote: "",
      cite: "",
    });
  }

  return { title, subtitle, theme, slides };
}

function normalizeSlide(s, index, total, deckTitle) {
  if (!s || typeof s !== "object") return null;

  const bullets = strArray(toList(s.bullets ?? s.points ?? s.items ?? s.content), 6, 120);
  const left = normalizeColumn(s.left ?? s.columns?.[0]);
  const right = normalizeColumn(s.right ?? s.columns?.[1]);
  const stat = normalizeStat(s.stat);
  const quote = str(s.quote, 200);
  const cite = str(s.cite, 40);

  const rawType = s.type ?? s.layout;
  const alias = TYPE_ALIASES[String(rawType || "").toLowerCase()];
  let type = SLIDE_TYPES.includes(rawType)
    ? rawType
    : alias || inferType({ bullets, left, right, stat, quote, index, total });
  if (type === "twoCol" && !left && !right) type = bullets.length ? "bullets" : "section";
  if (type === "stat" && !stat) type = bullets.length ? "bullets" : "section";

  let title = str(s.title, 40);
  if (!title && type === "cover") title = deckTitle;
  if (!title && type === "closing") title = "谢谢";
  if (!title && type === "quote") title = str(quote, 24) || "引语";
  if (!title) title = "未命名页面";

  return {
    type,
    title,
    subtitle: str(s.subtitle, 80),
    bullets,
    left,
    right,
    stat,
    quote,
    cite,
    notes: str(s.notes, 600),
  };
}

function inferType({ bullets, left, right, stat, quote, index, total }) {
  if (quote) return "quote";
  if (stat) return "stat";
  if ((left && left.bullets.length) || (right && right.bullets.length)) return "twoCol";
  if (bullets.length) return "bullets";
  if (index === 0) return "cover";
  if (index === total - 1) return "closing";
  return "section";
}

function normalizeColumn(col) {
  if (!col || typeof col !== "object") return null;
  const bullets = strArray(toList(col.bullets ?? col.points ?? col.items), 5, 110);
  const heading = str(col.heading ?? col.title, 30);
  if (!bullets.length && !heading) return null;
  return { heading, bullets };
}

function normalizeStat(stat) {
  if (typeof stat === "string" || typeof stat === "number") {
    const value = str(String(stat), 16);
    return value ? { value, label: "" } : null;
  }
  if (!stat || typeof stat !== "object") return null;
  const value = str(stat.value ?? stat.number ?? stat.figure, 16);
  const label = str(stat.label ?? stat.caption ?? stat.description, 40);
  if (!value && !label) return null;
  return { value, label };
}

function toList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-*•·]\s*/, "").trim())
      .filter(Boolean);
  }
  return value;
}

export function sectionOrdinal(slides, index) {
  let count = 0;
  for (let i = 0; i <= index && i < slides.length; i++) {
    if (slides[i].type === "section") count++;
  }
  return Math.max(1, count);
}

export function makeFilename(deck) {
  const base = str(deck?.title, 40)
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${base || "presentation"}.pptx`;
}

export function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function str(value, max) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, max);
}

function strArray(value, maxItems, maxLen) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return str(item, maxLen);
      if (item && typeof item === "object") return str(item.text ?? item.content ?? item.title, maxLen);
      return "";
    })
    .filter(Boolean)
    .slice(0, maxItems);
}
