import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
const css = ["GameUI.css","Scenes.css","Details.css"].map(read).join("\n").replace(/\s+/g, " ");
const tsx = ["GameUI", "GameControls", "Entrance", "World", "Battle", "Archive"]
  .map(name => read(`./${name}.tsx`)).join("\n");

// Source checks protect the styles used by the current controls. Touch targets
// are additionally measured on the running build, including landscape.
test("P6: all controls share a 44px floor and page tabs are at least 52px", () => {
  assert.match(css, /\.game-ui button \{ min-height: 44px; min-width: 44px;/);
  assert.match(css, /\.game-ui \.dock nav button \{[^}]*min-height: 52px;/);
  assert.match(css, /\.game-ui \.icon-button \{ width: 44px; height: 44px;/);
  assert.match(css, /\.game-ui \.small \{ min-height: 44px;/);
  assert.match(css, /\.game-ui \.skill \{[^}]*min-height:66px;/);
  assert.match(css, /\.game-ui \.text-link \{ min-height: 44px;/);
  assert.match(tsx, /className="modal-close icon-button"/);
});

test("P6: safe-area, reduced-motion, loading and overflow guards exist", () => {
  for (const edge of ["top", "bottom", "left", "right"]) assert.ok(css.includes(`env(safe-area-inset-${edge}`));
  assert.ok(read("../../index.html").includes("viewport-fit=cover"));
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[^{]*\{[^{]*\{[^}]*animation: none !important;[^}]*transition: none !important;/);
  assert.ok(read("./feedback.ts").includes('matchMedia("(prefers-reduced-motion: reduce)")'));
  assert.match(css, /\.game-loading \{/);
  assert.match(css, /\.game-ui \{ overflow-x: hidden; overflow-x: clip;/);
  // The fixed dock and page clearance must use the same height including the home indicator.
  assert.match(css, /\.game-shell \{[^}]*padding-bottom: calc\(var\(--dock\) \+ var\(--bot\)\)/);
  assert.match(css, /\.dock \{[^}]*height: calc\(var\(--dock\) \+ var\(--bot\)\)/);
});

test("P6: accessibility semantics for nav, meters, path choice and save status", () => {
  assert.ok(tsx.includes('aria-current={view === id ? "page" : undefined}'));
  assert.ok(tsx.includes('role="progressbar"'));
  assert.ok(tsx.includes("aria-pressed={path === p}"));
  assert.ok(tsx.includes('data-testid="save-status"'));
  assert.ok(tsx.includes('aria-label="遊戲頁面"'));
  assert.ok(tsx.includes("element.showModal()"));
  assert.ok(tsx.includes("Math.min(raw, max)"));
});

test("P7.1: legacy geometry removed, large fighters share one scene, readable text plates", () => {
  for (const legacy of ["sun-disc", "mountain-layer", "ink-ridge", "ink-pine", "vertical-script", "qi-orbit"])
    assert.ok(!tsx.includes(legacy), `legacy geometry still rendered: ${legacy}`);
  assert.ok(tsx.includes('className="combat-cast"'));
  assert.match(css, /\.home-actor, \.away-actor \{[^}]*width:min\(51%,49cqh\);/);
  assert.match(css, /\.away-actor \{ width:min\(48%,45cqh\);/);
  assert.match(css, /\.duel-meters \{[^}]*background:linear-gradient/);
  assert.match(css, /\.stage-caption, \.battle-location \{[^}]*background:linear-gradient/);
  assert.match(css, /\.paper, \.frame \{ background: var\(--paper\)/);
  assert.ok(tsx.includes('className="stage roaming"'));
  assert.ok(tsx.includes('className="stage fox-sanctuary"'));
  assert.ok(!tsx.includes("g-mobile-heading"));
});

test("P7.2 white-screen guard: async SDK, loading fallback, external art files", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  assert.ok(html.includes('<script async src="https://assets.playdrop.ai/sdk/playdrop.js">'));
  assert.ok(html.includes("山門開啟中"));
  assert.ok(!html.includes('href="/favicon.svg"'));
  const art = readFileSync(new URL("./ArtAssets.tsx", import.meta.url), "utf8");
  assert.ok(!art.includes("artData"), "base64 art must not be bundled into the JS bundle");
  const extractor = readFileSync(new URL("../../scripts/extract-art.mjs", import.meta.url), "utf8");
  assert.ok(extractor.includes("public/art"));
  assert.ok(art.includes("art/${key}"));
});
