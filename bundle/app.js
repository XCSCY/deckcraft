import {
  THEMES,
  THEME_IDS,
  TONES,
  buildMessages,
  parseDeck,
  normalizeDeck,
  makeFilename,
  clampInt,
} from "./lib.js";
import { renderSlide } from "./render.js";
import { buildPptx, PPTX_MIME } from "./pptx-export.js";
import { DEMO_DECK } from "./demo-deck.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SLIDE_COUNTS = [6, 8, 10, 12];
const TYPE_LABELS = {
  cover: "封面",
  section: "章节页",
  bullets: "要点",
  twoCol: "双栏",
  stat: "数据",
  quote: "引语",
  closing: "结尾",
};
const BULLET_TYPES = new Set(["bullets", "stat"]);
const SUBTITLE_TYPES = new Set(["cover", "section", "bullets", "twoCol", "closing"]);
const TITLE_TYPES = new Set(["cover", "section", "bullets", "twoCol", "stat", "closing"]);

const el = {
  topic: $("topic"),
  audience: $("audience"),
  slideCount: $("slideCount"),
  tone: $("tone"),
  theme: $("theme"),
  outline: $("outline"),
  generateBtn: $("generateBtn"),
  generateLabel: $("generateLabel"),
  exportBtn: $("exportBtn"),
  newBtn: $("newBtn"),
  status: $("status"),
  projectName: $("projectName"),
  slideList: $("slideList"),
  slideCountLabel: $("slideCountLabel"),
  stage: $("stage"),
  emptyState: $("emptyState"),
  stageViewport: $("stageViewport"),
  stageFit: $("stageFit"),
  stageInner: $("stageInner"),
  editor: $("editor"),
  editorIndex: $("editorIndex"),
  editorType: $("editorType"),
  edTitle: $("edTitle"),
  edSubtitle: $("edSubtitle"),
  edBullets: $("edBullets"),
  edLeftHeading: $("edLeftHeading"),
  edLeftBullets: $("edLeftBullets"),
  edRightHeading: $("edRightHeading"),
  edRightBullets: $("edRightBullets"),
  edStatValue: $("edStatValue"),
  edStatLabel: $("edStatLabel"),
  edQuote: $("edQuote"),
  edCite: $("edCite"),
  edNotes: $("edNotes"),
  errorBanner: $("errorBanner"),
  errorText: $("errorText"),
  errorExtra: $("errorExtra"),
  errorClose: $("errorClose"),
  toast: $("toast"),
  demoBtn: $("demoBtn"),
  focusTopicBtn: $("focusTopicBtn"),
};

const state = {
  deck: null,
  selected: 0,
  busy: false,
  anna: null,
  mock: false,
  language: "zh",
  lastPath: "",
  lastBlob: null,
  lastFilename: "",
};

let saveTimer = null;
let thumbTimer = null;
let toastTimer = null;
let newArmedUntil = 0;

/* ---------- boot ---------- */

function init() {
  fillSelects();
  bindEvents();
  if (params.get("ui") === "light") document.documentElement.dataset.theme = "light";
  connect().then(() => {
    if (params.has("slide") && state.deck) {
      state.selected = clampInt(params.get("slide"), 0, state.deck.slides.length - 1, 0);
      renderAll();
    }
    if (params.get("topic")) el.topic.value = params.get("topic").slice(0, 400);
    if (!state.deck) showEmpty();
    updateChrome();
    fitStage();
    if (params.get("autogen") === "1" && !state.deck && el.topic.value.trim()) {
      setTimeout(generate, 300);
    }
  });
  window.addEventListener("resize", fitStage);
  if (window.ResizeObserver) new ResizeObserver(fitStage).observe(el.stage);
}

function fillSelects() {
  el.slideCount.innerHTML = SLIDE_COUNTS.map(
    (n) => `<option value="${n}"${n === 8 ? " selected" : ""}>${n} 页</option>`,
  ).join("");
  el.tone.innerHTML = TONES.map((t) => `<option>${t}</option>`).join("");
  el.theme.innerHTML = THEME_IDS.map(
    (id) => `<option value="${id}">${THEMES[id].label}</option>`,
  ).join("");
}

async function connect() {
  try {
    const mod = await import("/static/anna-apps/_sdk/latest/index.js");
    const anna = await mod.AnnaAppRuntime.connect();
    state.anna = anna;
    state.mock = false;

    if (anna.theme) document.documentElement.dataset.theme = anna.theme;
    anna.onThemeChange?.(({ theme }) => {
      if (theme) document.documentElement.dataset.theme = theme;
    });
    anna.on?.("entry_payload", onEntryPayload);
    anna.on?.("runtime_state_synced", (saved) => {
      if (saved?.deckcraft) restore(saved.deckcraft);
    });

    try {
      await anna.window?.set_title?.({ title: "DeckCraft · AI 演示工坊" });
    } catch {
      /* title is cosmetic */
    }

    const saved = anna.runtimeState?.deckcraft;
    if (saved) restore(saved);
    if (anna.entryPayload) onEntryPayload(anna.entryPayload);
  } catch {
    state.mock = true;
    state.anna = makeMockRuntime();
    const saved = state.anna.runtimeState?.deckcraft;
    if (saved) restore(saved);
  }

  if (params.has("demo")) {
    restore({ v: 1, deck: normalizeDeck(DEMO_DECK), settings: defaultSettings() });
  }
}

function makeMockRuntime() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem("deckcraft:mock") || "{}") || {};
  } catch {
    stored = {};
  }
  return {
    runtimeState: stored,
    entryPayload: null,
    theme: "dark",
    mockLlm: true,
    llm: {
      complete: async () => ({
        role: "assistant",
        content: { type: "text", text: JSON.stringify(DEMO_DECK) },
        model: "mock",
        stopReason: "endTurn",
        usage: {},
        _meta: {},
      }),
    },
    storage: {
      set: async ({ key, value }) => {
        stored[key] = value;
        try {
          localStorage.setItem("deckcraft:mock", JSON.stringify(stored));
        } catch {
          /* private mode */
        }
        return { ok: true };
      },
      get: async ({ key }) => ({ ok: true, value: stored[key] }),
      delete: async ({ key }) => {
        delete stored[key];
        return { ok: true };
      },
    },
    window: { set_title: async () => ({ ok: true }), report_error: async () => ({ ok: true }) },
    on: () => () => {},
    onThemeChange: () => () => {},
  };
}

/* ---------- generate ---------- */

async function generate() {
  if (state.busy) return;
  hideError();
  const topic = el.topic.value.trim();
  if (!topic) {
    toast("先写一个主题");
    el.topic.focus();
    return;
  }

  setBusy(true, "正在生成…");
  try {
    const req = buildMessages({
      topic,
      audience: el.audience.value.trim(),
      slideCount: el.slideCount.value,
      tone: el.tone.value,
      outline: el.outline.value.trim(),
      theme: el.theme.value,
      language: state.language,
    });
    const out = await callLLM({
      systemPrompt: req.systemPrompt,
      messages: req.messages,
      maxTokens: req.maxTokens,
      temperature: req.temperature,
    });

    const parsed = parseDeck(out.text);
    if (!parsed.deck) {
      throw new Error(
        out.stopReason === "maxTokens"
          ? "模型输出被截断，JSON 不完整。请减少页数后重试。"
          : "模型返回的内容不是有效 JSON。请重试，或减少页数。",
      );
    }

    state.deck = parsed.deck;
    state.selected = 0;
    el.theme.value = state.deck.theme;
    if (out.stopReason === "maxTokens") toast("输出接近上限，已尽量保留内容");

    renderAll();
    scheduleSave();
    setBusy(false, "");
    toast(`已生成 ${state.deck.slides.length} 页`);
  } catch (e) {
    setBusy(false, "");
    showError(e, "生成失败");
  }
}

async function callLLM(req) {
  const anna = state.anna;
  if (!anna?.llm?.complete) throw new Error("AI 服务不可用");

  let res;
  try {
    res = await anna.llm.complete(req);
  } catch (e) {
    throw normalizeRpcError(e);
  }
  if (res && res.ok === false) throw normalizeRpcError(res.error);

  const body = res && res.ok === true && res.result ? res.result : res;
  const text = body?.content?.text ?? body?.text ?? "";
  if (!text) throw new Error("模型没有返回内容，请重试");
  return { text, stopReason: body.stopReason };
}

function normalizeRpcError(raw) {
  const err = raw?.error && typeof raw.error === "object" ? raw.error : raw;
  const e = new Error(err?.message || err?.code || "AI 调用失败");
  e.code = err?.code || err?.name || "";
  return e;
}

/* ---------- export ---------- */

async function exportPptx() {
  if (!state.deck || state.busy) return;
  const PptxGenJS = window.PptxGenJS;
  if (!PptxGenJS) {
    toast("导出组件未加载，请刷新后重试");
    return;
  }

  hideError();
  setBusy(true, "正在生成 PPTX…");
  const filename = makeFilename(state.deck);
  state.lastFilename = filename;
  state.lastPath = "";
  state.lastBlob = null;

  try {
    const pptx = buildPptx(state.deck, PptxGenJS);
    const blob = await pptx.write({ outputType: "blob", compression: true });
    state.lastBlob = blob;

    if (!state.anna?.files || state.mock) {
      triggerDownload(blob, filename);
      setBusy(false, "");
      toast("已开始下载（本地预览模式）");
      return;
    }

    const path = `exports/deck-${Date.now()}.pptx`;
    state.lastPath = path;
    setStatus("正在上传…");
    const init = unwrap(
      await state.anna.files.upload_init({
        path,
        content_type: PPTX_MIME,
        size: blob.size,
      }),
    );
    const headers =
      init?.headers && Object.keys(init.headers).length
        ? init.headers
        : { "Content-Type": PPTX_MIME };
    const put = await fetch(init.put_url, { method: "PUT", headers, body: blob });
    if (!put.ok) throw new Error(`上传失败（HTTP ${put.status}）`);

    setStatus("正在校验…");
    await state.anna.files.upload_finalize({ path, size: blob.size });
    setStatus("正在下载…");
    await state.anna.files.download({ path, filename });
    setBusy(false, "");
    toast(`已导出 ${filename}`);
  } catch (e) {
    setBusy(false, "");
    if (state.lastBlob) {
      try {
        triggerDownload(state.lastBlob, filename);
      } catch {
        /* sandbox may block; the link below is the fallback */
      }
    }
    showError(e, "导出失败");
    if (state.lastPath && state.anna?.files && !state.mock) addDownloadLink(state.lastPath, filename);
  }
}

async function addDownloadLink(path, filename) {
  try {
    const res = await state.anna.files.download_url({
      path,
      disposition: `attachment; filename="${filename.replace(/"/g, "")}"`,
    });
    const url = unwrap(res)?.get_url;
    if (!url) return;
    el.errorExtra.textContent = "";
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    a.className = "error-link";
    a.textContent = "备用下载：点此保存 PPTX";
    el.errorExtra.append(a);
  } catch {
    /* no extra fallback */
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function unwrap(res) {
  if (res && typeof res === "object" && res.ok === true && "result" in res) return res.result;
  return res;
}

/* ---------- rendering ---------- */

function renderAll() {
  renderThumbs();
  renderStage();
  renderEditor();
  updateChrome();
}

function renderThumbs() {
  el.slideList.textContent = "";
  if (!state.deck) return;

  state.deck.slides.forEach((slide, i) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `thumb${i === state.selected ? " active" : ""}`;
    btn.setAttribute("aria-label", `第 ${i + 1} 页：${slide.title}`);

    const box = document.createElement("div");
    box.className = "thumb-box";
    const mini = renderSlide(state.deck, slide, i);
    mini.classList.add("thumb-slide");
    box.append(mini);

    const meta = document.createElement("div");
    meta.className = "thumb-meta";
    const num = document.createElement("span");
    num.className = "thumb-num";
    num.textContent = String(i + 1).padStart(2, "0");
    const title = document.createElement("span");
    title.className = "thumb-title";
    title.textContent = slide.title;
    meta.append(num, title);

    btn.append(box, meta);
    btn.addEventListener("click", () => selectSlide(i));
    li.append(btn);
    el.slideList.append(li);
  });

  requestAnimationFrame(() => {
    for (const mini of el.slideList.querySelectorAll(".thumb-slide")) {
      const box = mini.parentElement;
      if (box) mini.style.transform = `scale(${box.clientWidth / 1280})`;
    }
    scrollThumbIntoView();
  });
}

function scrollThumbIntoView() {
  const active = el.slideList.querySelector(".thumb.active");
  if (!active) return;
  // Scroll the list itself, never the page — auto-scrolling the page on open
  // pushed the top bar out of view on narrow windows.
  const box = el.slideList;
  const r = active.getBoundingClientRect();
  const lr = box.getBoundingClientRect();
  if (r.top < lr.top) box.scrollTop -= lr.top - r.top;
  else if (r.bottom > lr.bottom) box.scrollTop += r.bottom - lr.bottom;
  if (r.left < lr.left) box.scrollLeft -= lr.left - r.left;
  else if (r.right > lr.right) box.scrollLeft += r.right - lr.right;
}

function renderStage() {
  if (!state.deck) {
    showEmpty();
    return;
  }
  const idx = clampInt(state.selected, 0, state.deck.slides.length - 1, 0);
  state.selected = idx;
  el.stageInner.textContent = "";
  el.stageInner.append(renderSlide(state.deck, state.deck.slides[idx], idx));
  el.emptyState.hidden = true;
  el.stageViewport.hidden = false;
  el.editor.hidden = false;
  fitStage();
}

function syncStage() {
  if (!state.deck || el.stageViewport.hidden) return;
  const idx = state.selected;
  el.stageInner.textContent = "";
  el.stageInner.append(renderSlide(state.deck, state.deck.slides[idx], idx));
}

function renderEditor() {
  if (!state.deck) return;
  const slide = state.deck.slides[state.selected];
  el.editorIndex.textContent = `第 ${state.selected + 1} 页`;
  el.editorType.textContent = TYPE_LABELS[slide.type] || slide.type;

  el.edTitle.value = slide.title || "";
  el.edSubtitle.value = slide.subtitle || "";
  el.edBullets.value = (slide.bullets || []).join("\n");
  el.edLeftHeading.value = slide.left?.heading || "";
  el.edLeftBullets.value = (slide.left?.bullets || []).join("\n");
  el.edRightHeading.value = slide.right?.heading || "";
  el.edRightBullets.value = (slide.right?.bullets || []).join("\n");
  el.edStatValue.value = slide.stat?.value || "";
  el.edStatLabel.value = slide.stat?.label || "";
  el.edQuote.value = slide.quote || "";
  el.edCite.value = slide.cite || "";
  el.edNotes.value = slide.notes || "";

  for (const node of el.editor.querySelectorAll("[data-show]")) {
    const types = node.dataset.show.split(" ");
    node.hidden = !types.includes(slide.type);
  }
}

function updateChrome() {
  const deck = state.deck;
  el.projectName.textContent = deck?.title || "未命名演示";
  el.exportBtn.disabled = !deck || state.busy;
  el.generateBtn.disabled = state.busy;
  el.slideCountLabel.textContent = deck ? `${deck.slides.length} 页` : "";
  if (deck && THEME_IDS.includes(deck.theme)) el.theme.value = deck.theme;
}

function selectSlide(i) {
  if (!state.deck) return;
  state.selected = clampInt(i, 0, state.deck.slides.length - 1, 0);
  renderThumbs();
  renderStage();
  renderEditor();
}

function onEdit() {
  if (!state.deck) return;
  const s = state.deck.slides[state.selected];

  if (TITLE_TYPES.has(s.type)) s.title = el.edTitle.value.slice(0, 40);
  if (SUBTITLE_TYPES.has(s.type)) s.subtitle = el.edSubtitle.value.slice(0, 80);
  if (BULLET_TYPES.has(s.type)) s.bullets = lines(el.edBullets.value, 6, 120);
  if (s.type === "twoCol") {
    s.left = {
      heading: el.edLeftHeading.value.slice(0, 30),
      bullets: lines(el.edLeftBullets.value, 5, 110),
    };
    s.right = {
      heading: el.edRightHeading.value.slice(0, 30),
      bullets: lines(el.edRightBullets.value, 5, 110),
    };
  }
  if (s.type === "stat") {
    s.stat = {
      value: el.edStatValue.value.slice(0, 16),
      label: el.edStatLabel.value.slice(0, 40),
    };
  }
  if (s.type === "quote") {
    s.quote = el.edQuote.value.slice(0, 200);
    s.cite = el.edCite.value.slice(0, 40);
  }
  s.notes = el.edNotes.value.slice(0, 600);
  if (s.type === "cover") {
    state.deck.title = s.title;
    state.deck.subtitle = s.subtitle;
  }

  syncStage();
  updateChrome();
  scheduleSave();
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(renderThumbs, 220);
}

/* ---------- slide actions ---------- */

function act(action) {
  if (!state.deck) return;
  const slides = state.deck.slides;
  const i = state.selected;
  if (action === "up" && i > 0) {
    [slides[i - 1], slides[i]] = [slides[i], slides[i - 1]];
    state.selected = i - 1;
  } else if (action === "down" && i < slides.length - 1) {
    [slides[i + 1], slides[i]] = [slides[i], slides[i + 1]];
    state.selected = i + 1;
  } else if (action === "add") {
    slides.splice(i + 1, 0, {
      type: "bullets",
      title: "新的一页",
      subtitle: "",
      bullets: [],
      left: null,
      right: null,
      stat: null,
      quote: "",
      cite: "",
      notes: "",
    });
    state.selected = i + 1;
  } else if (action === "dup") {
    const copy = JSON.parse(JSON.stringify(slides[i]));
    slides.splice(i + 1, 0, copy);
    state.selected = i + 1;
  } else if (action === "del") {
    if (slides.length <= 1) {
      toast("至少保留一页");
      return;
    }
    slides.splice(i, 1);
    state.selected = Math.min(i, slides.length - 1);
  } else {
    return;
  }
  renderAll();
  scheduleSave();
}

/* ---------- lifecycle ---------- */

function showEmpty() {
  el.emptyState.hidden = false;
  el.stageViewport.hidden = true;
  el.editor.hidden = true;
}

function setBusy(busy, text) {
  state.busy = busy;
  el.generateBtn.classList.toggle("busy", busy);
  el.generateBtn.disabled = busy;
  el.exportBtn.disabled = busy || !state.deck;
  setStatus(text || "");
}

function setStatus(text) {
  el.status.textContent = text || "";
}

function toast(text) {
  el.toast.textContent = text;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2600);
}

function showError(e, prefix) {
  const msg = explainError(e);
  el.errorText.textContent = prefix ? `${prefix}：${msg}` : msg;
  el.errorExtra.textContent = "";
  el.errorBanner.hidden = false;
  setStatus("");
}

function hideError() {
  el.errorBanner.hidden = true;
  el.errorText.textContent = "";
  el.errorExtra.textContent = "";
}

function explainError(e) {
  const code = String(e?.code || e?.name || "");
  const msg = e?.message || (typeof e === "string" ? e : "");
  if (/quota/i.test(code) || /quota/i.test(msg)) {
    return "AI 额度不足。请稍后再试，或联系管理员补充额度。";
  }
  if (code === "llm_disabled" || /llm_disabled/.test(msg)) {
    return "当前环境未开启 AI（本地调试请用 --llm mock 或 --llm real）。";
  }
  if (/CSP|Refused to connect|Failed to fetch|NetworkError/i.test(msg)) {
    return `浏览器拦截了上传请求。请重试；若持续失败请反馈给开发者。原始信息：${msg}`;
  }
  return msg || "未知错误，请重试。";
}

/* ---------- persistence ---------- */

function readSettings() {
  return {
    topic: el.topic.value.slice(0, 400),
    audience: el.audience.value.slice(0, 120),
    outline: el.outline.value.slice(0, 2000),
    slideCount: Number(el.slideCount.value) || 8,
    tone: el.tone.value,
    language: state.language,
  };
}

function defaultSettings() {
  return { topic: DEMO_DECK.title, audience: "产品与工程团队", outline: "", slideCount: 8, tone: "专业", language: "zh" };
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 700);
}

async function saveNow() {
  if (!state.anna?.storage || !state.deck) return;
  const project = { v: 1, deck: state.deck, settings: readSettings(), savedAt: Date.now() };
  try {
    await state.anna.storage.set({ key: "deckcraft", value: project });
  } catch {
    /* state persistence is best-effort */
  }
}

function restore(project) {
  let p = project;
  if (typeof p === "string") {
    try {
      p = JSON.parse(p);
    } catch {
      return false;
    }
  }
  if (!p?.deck) return false;

  state.deck = normalizeDeck(p.deck);
  state.selected = 0;

  const s = p.settings || {};
  if (s.topic) el.topic.value = String(s.topic).slice(0, 400);
  if (s.audience) el.audience.value = String(s.audience).slice(0, 120);
  if (s.outline) el.outline.value = String(s.outline).slice(0, 2000);
  if (s.tone && TONES.includes(s.tone)) el.tone.value = s.tone;
  if (s.slideCount) el.slideCount.value = String(nearestCount(s.slideCount));
  if (s.language === "en" || s.language === "zh") state.language = s.language;

  el.theme.value = state.deck.theme;
  renderAll();
  return true;
}

function onEntryPayload(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.action === "edit") {
    const text = String(payload.instruction || "").slice(0, 240);
    toast(text ? `修改要求：${text}（可在下方直接编辑）` : "可在下方直接编辑当前页");
    if (state.deck) el.edTitle.focus();
    return;
  }

  let applied = false;
  if (payload.topic) {
    el.topic.value = String(payload.topic).slice(0, 400);
    applied = true;
  }
  if (payload.audience) {
    el.audience.value = String(payload.audience).slice(0, 120);
    applied = true;
  }
  if (payload.outline) {
    el.outline.value = String(payload.outline).slice(0, 2000);
    applied = true;
  }
  if (payload.slideCount) {
    el.slideCount.value = String(nearestCount(payload.slideCount));
    applied = true;
  }
  if (TONES.includes(payload.tone)) {
    el.tone.value = payload.tone;
    applied = true;
  }
  if (THEME_IDS.includes(payload.theme)) {
    el.theme.value = payload.theme;
    applied = true;
  }
  if (payload.language === "en" || payload.language === "zh") {
    state.language = payload.language;
    applied = true;
  }

  if (!state.deck && applied) setStatus("已从对话填入主题，确认后点「生成演示」");
}

/* ---------- helpers ---------- */

function lines(text, maxItems, maxLen) {
  return String(text || "")
    .split(/\r?\n/)
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function nearestCount(value) {
  const n = clampInt(value, 4, 16, 8);
  return SLIDE_COUNTS.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
}

function fitStage() {
  if (!el.stageViewport || el.stageViewport.hidden) return;
  const rect = el.stageViewport.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const scale = Math.min(rect.width / 1280, rect.height / 720);
  el.stageFit.style.width = `${1280 * scale}px`;
  el.stageFit.style.height = `${720 * scale}px`;
  el.stageInner.style.transform = `scale(${scale})`;
}

/* ---------- events ---------- */

function bindEvents() {
  for (const node of document.querySelectorAll("input, textarea")) node.spellcheck = false;

  el.generateBtn.addEventListener("click", generate);
  el.exportBtn.addEventListener("click", exportPptx);
  el.errorClose.addEventListener("click", hideError);

  el.topic.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      generate();
    }
  });
  el.topic.addEventListener("input", scheduleSave);

  for (const node of [el.audience, el.outline, el.tone]) {
    node.addEventListener("change", scheduleSave);
  }
  el.slideCount.addEventListener("change", scheduleSave);

  el.theme.addEventListener("change", () => {
    if (!state.deck) return;
    state.deck.theme = el.theme.value;
    renderAll();
    scheduleSave();
  });

  for (const node of el.editor.querySelectorAll(".editor-grid input, .editor-grid textarea")) {
    node.addEventListener("input", onEdit);
  }
  for (const btn of el.editor.querySelectorAll("[data-act]")) {
    btn.addEventListener("click", () => act(btn.dataset.act));
  }

  el.demoBtn.addEventListener("click", () => {
    state.deck = normalizeDeck(DEMO_DECK);
    state.selected = 0;
    el.topic.value = DEMO_DECK.title;
    el.audience.value = "产品与工程团队";
    el.slideCount.value = String(nearestCount(DEMO_DECK.slides.length));
    el.tone.value = TONES[0];
    el.theme.value = state.deck.theme;
    renderAll();
    scheduleSave();
    toast("已载入示例，可直接改字或导出");
  });

  el.focusTopicBtn.addEventListener("click", () => el.topic.focus());

  el.newBtn.addEventListener("click", () => {
    const now = Date.now();
    if (now < newArmedUntil) {
      newArmedUntil = 0;
      el.newBtn.textContent = "新建";
      resetProject();
      return;
    }
    newArmedUntil = now + 3000;
    el.newBtn.textContent = "确认清空？";
    setTimeout(() => {
      if (Date.now() >= newArmedUntil) el.newBtn.textContent = "新建";
    }, 3100);
  });
}

function resetProject() {
  state.deck = null;
  state.selected = 0;
  state.language = "zh";
  el.topic.value = "";
  el.audience.value = "";
  el.outline.value = "";
  el.slideCount.value = "8";
  el.tone.value = TONES[0];
  el.theme.value = "aurora";
  el.projectName.textContent = "未命名演示";
  el.slideList.textContent = "";
  el.slideCountLabel.textContent = "";
  el.stageInner.textContent = "";
  el.exportBtn.disabled = true;
  showEmpty();
  hideError();
  setStatus("");
  if (state.anna?.storage) {
    state.anna.storage
      .set({ key: "deckcraft", value: { v: 1, deck: null, settings: readSettings() } })
      .catch(() => {});
  }
}

init();
