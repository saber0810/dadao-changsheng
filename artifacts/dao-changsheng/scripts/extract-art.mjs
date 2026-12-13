// Extract base64 art from src/game/artData.ts into public/art/* webp files at
// build time, so the JS bundle stays small (white-screen guard) while the
// repo source remains text-only. Generated files are gitignored.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(path.join(root, "src/game/artData.ts"), "utf8");
const items = [...src.matchAll(/"([^"]+)":\s*"data:image\/webp;base64,([^"]+)"/g)];
if (items.length === 0) throw new Error("extract-art: no art entries found");
for (const [, key, b64] of items) {
  const out = path.join(root, "public/art", key);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(b64, "base64"));
}
console.log(`extract-art: wrote ${items.length} files to public/art`);
