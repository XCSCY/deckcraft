import test from "node:test";
import assert from "node:assert/strict";
import { buildMessages, makeFilename, normalizeDeck, parseDeck } from "../bundle/lib.js";

test("parseDeck accepts plain JSON", () => {
  const { deck, error } = parseDeck(
    JSON.stringify({
      title: "T",
      theme: "paper",
      slides: [{ type: "cover", title: "T" }, { type: "closing", title: "谢谢" }],
    }),
  );
  assert.equal(error, undefined);
  assert.equal(deck.theme, "paper");
  assert.equal(deck.slides.length, 2);
});

test("parseDeck strips code fences and trailing commas", () => {
  const text = '好的，结果如下：\n```json\n{"title":"A","slides":[{"type":"bullets","title":"B","bullets":["x","y",],},],}\n```';
  const { deck } = parseDeck(text);
  assert.equal(deck.title, "A");
  assert.deepEqual(deck.slides[0].bullets, ["x", "y"]);
});

test("parseDeck rejects non-JSON", () => {
  assert.equal(parseDeck("抱歉，我无法完成。").error, "no_json");
  assert.equal(parseDeck("").error, "empty");
});

test("normalizeDeck fills missing structure and infers types", () => {
  const deck = normalizeDeck({
    slides: [
      { title: "开场", bullets: ["a"] },
      { stat: { value: "10x", label: "提升" }, title: "数据" },
      { quote: "一句话", cite: "某人" },
      { title: "结束" },
    ],
  });
  assert.equal(deck.theme, "aurora");
  // A first slide that already carries bullets keeps them instead of being
  // forced into a cover, which would silently drop content.
  assert.equal(deck.slides[0].type, "bullets");
  assert.equal(deck.slides[1].type, "stat");
  assert.equal(deck.slides[2].type, "quote");
  assert.equal(deck.slides[3].type, "closing");
});

test("normalizeDeck unwraps a nested deck object", () => {
  const deck = normalizeDeck({ deck: { title: "内层", slides: [{ type: "cover", title: "内层" }] } });
  assert.equal(deck.title, "内层");
});

test("normalizeDeck accepts common model aliases", () => {
  const deck = normalizeDeck({
    title: "别名",
    theme: "PAPER",
    slides: [
      { layout: "two-column", title: "两栏", left: { title: "A", points: ["x"] }, right: { heading: "B", items: ["y"] } },
      { type: "stats", title: "数", stat: "3x" },
      { type: "end", title: "完" },
    ],
  });
  assert.equal(deck.theme, "paper");
  assert.equal(deck.slides[0].type, "twoCol");
  assert.deepEqual(deck.slides[0].left.bullets, ["x"]);
  assert.deepEqual(deck.slides[0].right.bullets, ["y"]);
  assert.equal(deck.slides[1].type, "stat");
  assert.equal(deck.slides[1].stat.value, "3x");
  assert.equal(deck.slides[2].type, "closing");
});

test("normalizeDeck turns a newline string into bullets", () => {
  const deck = normalizeDeck({
    slides: [{ type: "bullets", title: "B", bullets: "- 一\n- 二\n\n三" }],
  });
  assert.deepEqual(deck.slides[0].bullets, ["一", "二", "三"]);
});

test("buildMessages clamps and includes user constraints", () => {
  const req = buildMessages({ topic: "AI 趋势", slideCount: 99, tone: "专业", audience: "产品团队" });
  assert.equal(req.maxTokens, 4096);
  assert.match(req.messages[0].content, /主题：AI 趋势/);
  assert.match(req.messages[0].content, /16 页/);
  assert.match(req.messages[0].content, /产品团队/);
});

test("makeFilename strips characters illegal on Windows", () => {
  assert.equal(makeFilename({ title: 'a/b:c*?"d' }), "a b c d.pptx");
});
