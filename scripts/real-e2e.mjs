// Drives the real-mode harness (real LLM + real APS) through one generation
// and one export. Usage:
//   node scripts/real-e2e.mjs http://127.0.0.1:5181/ "topic"
import puppeteer from "puppeteer-core";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const DEMO = process.argv.includes("--demo");
const BASE = process.argv[2] || "http://127.0.0.1:5181/";
const TOPIC = process.argv[3] || "给大学生讲如何用 AI 高效完成课程汇报";

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: "new",
  args: ["--no-first-run", "--disable-gpu", "--hide-scrollbars"],
});

const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const text = m.text();
  if (/favicon|Failed to load resource: the server responded with a status of 404/i.test(text)) return;
  errors.push(`console: ${text}`);
});

try {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });

  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    frame = page.frames().find((f) => f.url().includes("/anna-apps/"));
    if (!frame) await new Promise((r) => setTimeout(r, 500));
  }
  if (!frame) throw new Error("app iframe did not mount");

  await frame.waitForSelector("#topic", { timeout: 30000 });

  let gen;
  if (DEMO) {
    await frame.click("#demoBtn");
    await frame.waitForFunction(() => document.querySelectorAll(".thumb").length > 0, {
      timeout: 30000,
    });
    gen = await frame.evaluate(() => ({
      kind: "ok",
      thumbs: document.querySelectorAll(".thumb").length,
      title: document.getElementById("projectName").textContent,
    }));
    console.log("demo loaded:", JSON.stringify(gen));
  } else {
    await frame.click("#topic");
    await frame.type("#topic", TOPIC, { delay: 10 });
    await frame.click("#generateBtn");
    console.log("generate: submitted, waiting for the real model…");

    const genHandle = await frame.waitForFunction(
      () => {
        const err = document.getElementById("errorBanner");
        if (err && !err.hidden) {
          return { kind: "error", text: document.getElementById("errorText").textContent };
        }
        const thumbs = document.querySelectorAll(".thumb").length;
        if (thumbs > 0) {
          return {
            kind: "ok",
            thumbs,
            title: document.getElementById("projectName").textContent,
          };
        }
        return false;
      },
      { timeout: 300000, polling: 500 },
    );
    gen = await genHandle.jsonValue();
    console.log("generate result:", JSON.stringify(gen));
  }

  if (gen.kind === "ok") {
    await frame.click("#exportBtn");
    console.log("export: clicked, waiting for PPTX + upload…");
    const expHandle = await frame.waitForFunction(
      () => {
        const toast = document.getElementById("toast");
        const t = toast?.textContent || "";
        if (t.includes("已导出") || t.includes("已开始下载")) return { kind: "ok", text: t };
        const err = document.getElementById("errorBanner");
        if (err && !err.hidden) {
          return {
            kind: "error",
            text: document.getElementById("errorText").textContent,
            extra: document.getElementById("errorExtra").textContent,
          };
        }
        return false;
      },
      { timeout: 240000, polling: 500 },
    );
    console.log("export result:", JSON.stringify(await expHandle.jsonValue()));
  }

  console.log("browser errors:", JSON.stringify(errors));
  if (errors.length) process.exitCode = 2;
} finally {
  await browser.close();
}
