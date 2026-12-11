import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("node_modules/@pdftron/webviewer/public");
const destination = resolve("public/lib");

if (!existsSync(source)) {
  console.warn("Apryse WebViewer package not installed; skipping asset copy.");
  process.exit(0);
}

mkdirSync(destination, { recursive: true });
cpSync(source, destination, { recursive: true });
console.log("Copied Apryse WebViewer assets to public/lib.");
