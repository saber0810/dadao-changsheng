import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, createNewGame, getBreakthroughRequirement } from "./engine";
import { compareEquipment, deriveCultivationPresentation, deriveLootPresentation, equipmentDeltaEntries } from "./cultivationPresentation";

const NOW = 1_700_000_000_000;

test("P2: training/ready phases and missing amounts from real state", () => {
  const s = createNewGame("測試", "劍修", NOW);
  const p = deriveCultivationPresentation(s, NOW + 60_000);
  assert.equal(p.phase, s.training ? "training" : "idle");
  assert.ok(p.trainingRate > 0);
  assert.equal(p.missingCultivation, getBreakthroughRequirement(0).cultivation);
  const ready = { ...s, cultivation: 9999, stones: 9999, log: [] };
  assert.equal(deriveCultivationPresentation(ready, NOW).phase, "ready");
});

test("P2: real breakthrough success, major realm, and blocked attempt", () => {
  let s = createNewGame("測試", "法修", NOW);
  s = applyAction(s, { type: "breakthrough" }, NOW);
  assert.equal(deriveCultivationPresentation(s, NOW).phase, "breakthrough-blocked");
  let m = createNewGame("測試", "法修", NOW);
  m = { ...m, realmIndex: 9, cultivation: 99999, stones: 99999 };
  m = applyAction(m, { type: "breakthrough" }, NOW);
  assert.equal(m.realmIndex, 10);
  assert.equal(deriveCultivationPresentation(m, NOW).phase, "breakthrough-major");
  let n = { ...createNewGame("測試", "體修", NOW), cultivation: 9999, stones: 9999 };
  n = applyAction(n, { type: "breakthrough" }, NOW);
  assert.equal(deriveCultivationPresentation(n, NOW).phase, "breakthrough-success");
  // stale event no longer drives ceremony
  assert.notEqual(deriveCultivationPresentation(n, NOW + 60_000).phase, "breakthrough-success");
});

test("P3: recent drop, rarity tier, comparison and equip feedback from real logs", () => {
  let s = createNewGame("測試", "劍修", NOW);
  const blade = { id: "drop1", name: "玄鐵重刃", kind: "weapon" as const, rarity: "珍品" as const, description: "x", quantity: 1, attack: 14 };
  s = { ...s, inventory: [...s.inventory, blade], log: [{ id: "l1", time: NOW, text: "尋得珍品法器「玄鐵重刃」。", kind: "loot" as const }] };
  const loot = deriveLootPresentation(s, NOW);
  assert.equal(loot.recentDrop?.tier, 2);
  assert.ok((loot.recentDrop?.comparison?.attack ?? 0) > 0);
  assert.equal(deriveLootPresentation(s, NOW + 60_000).recentDrop, null);
  const equipped = applyAction(s, { type: "inventory.equip", itemId: "drop1" }, NOW + 1000);
  assert.equal(deriveLootPresentation(equipped, NOW + 1000).recentlyEquipped, "玄鐵重刃");
  assert.deepEqual(compareEquipment(blade, undefined), { attack: 14, defense: 0, maxHp: 0 });
});

test("P3 fix: per-stat deltas shown separately, no composite total, presentation mutates nothing", () => {
  const equipped = { id: "cur", name: "舊甲", kind: "armor" as const, rarity: "良品" as const, description: "x", quantity: 1, attack: 2, defense: 9, maxHp: 40, equipped: true };
  const candidate = { id: "new", name: "新甲", kind: "armor" as const, rarity: "珍品" as const, description: "x", quantity: 1, attack: 7, defense: 4, maxHp: 40 };
  const cmp = compareEquipment(candidate, equipped);
  assert.deepEqual(cmp, { attack: 5, defense: -5, maxHp: 0 });
  assert.equal("total" in cmp, false);
  assert.deepEqual(equipmentDeltaEntries(cmp).map(e => [e.text, e.tone]), [
    ["ΔATK +5", "up"], ["ΔDEF -5", "down"], ["ΔHP 0", "flat"],
  ]);
  // Presentation layer is read-only: state, items and derived stats unchanged.
  let s = createNewGame("測試", "劍修", NOW);
  s = { ...s, inventory: [equipped, candidate],
    log: [{ id: "l9", time: NOW, text: "尋得珍品法器「新甲」。", kind: "loot" as const }] };
  const before = JSON.stringify(s);
  const loot = deriveLootPresentation(s, NOW);
  deriveCultivationPresentation(s, NOW);
  equipmentDeltaEntries(compareEquipment(candidate, equipped));
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual(loot.recentDrop?.comparison, { attack: 5, defense: -5, maxHp: 0 });
});
