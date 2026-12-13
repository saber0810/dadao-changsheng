import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, createNewGame } from "./engine";
import { deriveCompanionPresentation } from "./companionPresentation";

const NOW = 1_700_000_000_000;

test("P5: stage appearance, ornaments and growth derive from real level/affection", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const fresh = deriveCompanionPresentation(base, NOW + 60_000);
  assert.equal(fresh.level, 1);
  assert.equal(fresh.tailCount, 1);
  assert.deepEqual(fresh.ornaments, { halo: false, bell: false, foreheadMark: false, aura: false });
  assert.equal(fresh.nextLevelAt, 25);
  assert.equal(fresh.tierLabel, "尚待培養情誼");

  const grown = deriveCompanionPresentation(
    { ...base, companion: { ...base.companion, affection: 80, level: 4 } },
    NOW + 60_000,
  );
  assert.equal(grown.level, 4);
  assert.equal(grown.tailCount, 5);
  assert.deepEqual(grown.ornaments, { halo: true, bell: true, foreheadMark: true, aura: false });
  assert.equal(grown.nextLevelAt, 100);
  assert.equal(grown.affectionToNext, 20);
  assert.equal(grown.levelProgressPct, 20);
  assert.equal(grown.tierLabel, "心意相通");

  const max = deriveCompanionPresentation(
    { ...base, companion: { ...base.companion, affection: 100, level: 5 } },
    NOW + 60_000,
  );
  assert.equal(max.level, 5);
  assert.equal(max.tailCount, 9);
  assert.equal(max.ornaments.aura, true);
  assert.equal(max.nextLevelAt, null);
  assert.equal(max.levelProgressPct, 100);
  assert.equal(max.tierLabel, "生死相依");
});

test("P5: pet/feed/gift reactions come from real engine actions and logs", () => {
  let s = createNewGame("測試", "法修", NOW - 60_000);
  s = { ...s, companion: { ...s.companion, lastInteractionAt: 0 } };
  const petted = applyAction(s, { type: "fox.pet" }, NOW);
  const petFx = deriveCompanionPresentation(petted, NOW);
  assert.equal(petFx.reaction, "pet");
  assert.equal(petFx.affection, s.companion.affection + 3);
  assert.equal(petFx.canInteract, false);
  assert.equal(petFx.interactionCooldownSec, 8);
  // Stale reaction no longer animates.
  assert.equal(deriveCompanionPresentation(petted, NOW + 60_000).reaction, null);
  assert.equal(deriveCompanionPresentation(petted, NOW + 60_000).canInteract, true);

  let f = createNewGame("測試", "體修", NOW - 60_000);
  f = {
    ...f,
    companion: { ...f.companion, lastInteractionAt: 0 },
    inventory: [...f.inventory, { id: "fruit1", name: "靈果", kind: "material" as const, rarity: "良品" as const, description: "x", quantity: 1 }],
  };
  const fed = applyAction(f, { type: "fox.feed" }, NOW);
  assert.equal(deriveCompanionPresentation(fed, NOW).reaction, "feed");
  assert.equal(fed.companion.affection, f.companion.affection + 10);

  let g = createNewGame("測試", "劍修", NOW - 60_000);
  g = { ...g, stones: 100, companion: { ...g.companion, lastInteractionAt: 0 } };
  const gifted = applyAction(g, { type: "fox.gift" }, NOW);
  assert.equal(deriveCompanionPresentation(gifted, NOW).reaction, "gift");
  assert.equal(gifted.stones, 85);
});
