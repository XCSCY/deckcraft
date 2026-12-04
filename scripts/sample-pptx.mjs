// Generates out/sample.pptx from the demo deck so the PPTX layout can be
// inspected without opening Anna.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pptxgen from "pptxgenjs";
import { buildPptx } from "../bundle/pptx-export.js";
import { DEMO_DECK } from "../bundle/demo-deck.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
mkdirSync(join(root, "out"), { recursive: true });

const pptx = buildPptx(DEMO_DECK, pptxgen);
const buffer = await pptx.write({ outputType: "nodebuffer" });
const target = join(root, "out", "sample.pptx");
writeFileSync(target, buffer);
console.log(`wrote ${target} (${buffer.length} bytes)`);
