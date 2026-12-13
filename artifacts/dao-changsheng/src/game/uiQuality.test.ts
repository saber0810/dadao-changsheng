import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/**
 * P6 static UI-quality checks. This environment has no browser, so these
 * assert the shipped CSS/TSX contract (touch targets, safe-area,
 * reduced-motion, ARIA) rather than claiming E2E/device verification.
 */
const css = readFileSync(new URL("./GameUI.css", import.meta.url), "utf8");
const tsx = readFileSync(new URL("./GameUI.tsx", import.meta.url), "utf8");

test("P6: touch targets are at least 44px for small/skill/nav/close controls", () => {
  for (const rule of [
    ".g-button.small,.g-button.skill{min-height:44px",
    ".item-actions .g-button{min-height:44px}",
    ".g-mobile-actions button{min-height:44px}",
    ".offline-close,.restore-close{min-width:44px;min-height:44px",
    ".g-mobile-nav button{min-height:52px}",
    ".text-link{min-height:44px",
  ]) assert.ok(css.includes(rule), `missing touch-target rule: ${rule}`);
});

test("P6: safe-area, reduced-motion, loading and overflow guards exist", () => {
  assert.ok(css.includes("env(safe-area-inset-bottom)"));
  assert.ok(css.includes("env(safe-area-inset-top)"));
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(css.includes(".game-loading{"));
  assert.ok(css.includes(".game-ui{overflow-x:hidden}"));
  // Bottom content padding clears the fixed mobile nav + home indicator.
  assert.ok(css.includes("padding-bottom:calc(112px + env(safe-area-inset-bottom))"));
});

test("P6: accessibility semantics for nav, meters, path choice and save status", () => {
  assert.ok(tsx.includes('aria-current={view === id ? "page" : undefined}'));
  assert.ok(tsx.includes('role="progressbar"'));
  assert.ok(tsx.includes("aria-pressed={path === p}"));
  assert.ok(tsx.includes('data-testid="save-status"'));
  assert.ok(tsx.includes('aria-label="遊戲頁面"'));
});

test("P7.1: legacy CSS geometry removed, large fighters, text plates", () => {
  for (const legacy of ["sun-disc", "mountain-layer", "ink-ridge", "ink-pine", "vertical-script", "qi-orbit"])
    assert.ok(!tsx.includes(legacy), `legacy geometry still rendered: ${legacy}`);
  assert.ok(css.includes(".combat-sigil{width:100%;height:300px"));
  assert.ok(css.includes(".combat-sigil{height:215px}"));
  assert.ok(css.includes("background:rgba(250,248,240,.94)"));
  assert.ok(css.includes(".adventure-ink{min-height:0;height:340px"));
  assert.ok(css.includes(".fox-details{background:#faf8f0;color:#27332f}"));
  assert.ok(css.includes(".g-mobile-heading{display:none!important}"));
});

test("P7.2 white-screen guard: async SDK, loading fallback, external art files", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  assert.ok(html.includes('<script async src="https://assets.playdrop.ai/sdk/playdrop.js">'));
  assert.ok(html.includes("山門開啟中"));
  assert.ok(!html.includes('href="/favicon.svg"'));
  const art = readFileSync(new URL("./ArtAssets.tsx", import.meta.url), "utf8");
  assert.ok(!art.includes("artData"), "base64 art must not be bundled into JS");
  const extractor = readFileSync(new URL("../../scripts/extract-art.mjs", import.meta.url), "utf8");
  assert.ok(extractor.includes("public/art"));
  assert.ok(art.includes("export function HeroSprite"));
  assert.ok(art.includes("export function FoxSprite"));
  assert.ok(art.includes("export function MonsterSprite"));
  assert.ok(art.includes("export function SceneArt"));
  assert.ok(art.includes("export function SkillEffect"));
  const game = readFileSync(new URL("./GameUI.tsx", import.meta.url), "utf8");
  assert.ok(game.includes("<FoxSprite"));
  assert.ok(game.includes("<MonsterSprite"));
  assert.ok(game.includes("<SceneArt"));
  assert.ok(!game.includes("sceneUrl("));
  assert.ok(!game.includes("foxUrl("));
  assert.ok(!game.includes("monsterUrl("));
});
