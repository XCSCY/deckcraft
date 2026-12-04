// Builds a deterministic --mock-llm fixture that returns the demo deck.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_DECK } from "../bundle/demo-deck.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
mkdirSync(join(root, "fixtures"), { recursive: true });

const entry = {
  ns: "llm",
  method: "complete",
  match: { contentIncludes: "主题" },
  result: {
    role: "assistant",
    content: { type: "text", text: JSON.stringify(DEMO_DECK) },
    model: "mock",
    stopReason: "endTurn",
    usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    _meta: { quotaConsumed: 0 },
  },
};

writeFileSync(join(root, "fixtures", "replies.jsonl"), `${JSON.stringify(entry)}\n`);
console.log("wrote fixtures/replies.jsonl");
