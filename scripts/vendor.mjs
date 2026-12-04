import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
mkdirSync(join(root, "bundle", "vendor"), { recursive: true });
copyFileSync(
  join(root, "node_modules", "pptxgenjs", "dist", "pptxgen.bundle.js"),
  join(root, "bundle", "vendor", "pptxgen.bundle.js"),
);
console.log("vendored pptxgenjs -> bundle/vendor/pptxgen.bundle.js");
