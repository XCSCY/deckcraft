// Browser smoke test: loads the bundle, generates a deck from the mock LLM,
// edits a title, exports a PPTX blob, and fails on any page/console error.
import puppeteer from "puppeteer-core";
import assert from "node:assert/strict";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = process.env.SMOKE_BASE || "http://127.0.0.1:5173/index.html";

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: "new",
  args: ["--no-first-run", "--disable-gpu", "--hide-scrollbars"],
});

const errors = [];
const watch = (page) => {
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    const url = m.location()?.url || "";
    // Standalone preview has no Anna host, so the SDK import 404s by design.
    if (/favicon|net::ERR_FILE_NOT_FOUND/i.test(text)) return;
    if (/static\/anna-apps/.test(url) || /static\/anna-apps/.test(text)) return;
    // The standalone preview's SDK import 404s; resource 404s are network
    // noise here, JS failures still surface as pageerror.
    if (/Failed to load resource: the server responded with a status of 404/i.test(text)) return;
    errors.push(`console: ${text}`);
  });
};

try {
  // 1. Demo deck loads, renders, edits, exports.
  const page = await browser.newPage();
  watch(page);
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}?demo=1`, { waitUntil: "networkidle0", timeout: 30000 });
  await page.waitForSelector(".slide", { timeout: 15000 });

  const thumbs = await page.$$eval(".thumb", (els) => els.length);
  assert.equal(thumbs, 8, "demo deck should render 8 thumbnails");

  await page.evaluate(() => document.querySelectorAll(".thumb")[2].click());
  await page.waitForFunction(
    () => document.querySelector(".stage-inner .slide-title")?.textContent.includes("三个信号"),
  );

  await page.click("#edTitle", { clickCount: 3 });
  await page.type("#edTitle", "测试标题");
  await page.waitForFunction(
    () => document.querySelector(".stage-inner .slide-title")?.textContent === "测试标题",
  );

  await page.click('[data-act="add"]');
  await page.waitForFunction(() => document.querySelectorAll(".thumb").length === 9);

  await page.click("#exportBtn");
  await page.waitForFunction(
    () => document.getElementById("toast")?.textContent.includes("下载"),
    { timeout: 30000 },
  );

  // 2. End-to-end generation path against the mock LLM.
  const gen = await browser.newPage();
  watch(gen);
  await gen.setViewport({ width: 1280, height: 900 });
  await gen.goto(`${BASE}?autogen=1&topic=AI%20Agent%20%E8%90%BD%E5%9C%B0`, {
    waitUntil: "networkidle0",
    timeout: 30000,
  });
  await gen.waitForFunction(
    () => document.querySelectorAll(".thumb").length === 8,
    { timeout: 15000 },
  );
  const project = await gen.$eval("#projectName", (el) => el.textContent);
  assert.ok(project.includes("AI Agent"), "generated deck title should appear");

  assert.deepEqual(errors, [], `browser errors:\n${errors.join("\n")}`);
  console.log("SMOKE OK: render, edit, export, generate; 0 page/console errors");
} finally {
  await browser.close();
}
