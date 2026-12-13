import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceGame,
  applyAction,
  createNewGame,
  deserializeSave,
  getTrainingRate,
  grantOfflineRewards,
  validateSave,
} from "./engine.ts";
import type { CultivationPath, GameState } from "./types.ts";

const NOW = 1_800_000_000_000;
const clone = (s: GameState): GameState => structuredClone(s);

// ---------- creation / paths ----------
test("new game: three paths initialize with distinct stats and skills", () => {
  const seen = new Set<string>();
  for (const path of ["劍修", "法修", "體修"] as CultivationPath[]) {
    const s = createNewGame("測試", path, NOW);
    assert.equal(s.path, path);
    assert.equal(s.realmIndex, 0);
    assert.equal(s.skills.length, 1);
    assert.ok(s.maxHp > 0 && s.hp === s.maxHp);
    seen.add(s.skills[0].id);
  }
  assert.equal(seen.size, 3);
});

// ---------- cultivation / breakthrough ----------
test("training accrues cultivation; paused training heals instead", () => {
  const s = createNewGame("測試", "劍修", NOW);
  const after = advanceGame(s, 60_000, NOW + 60_000);
  assert.ok(after.cultivation > s.cultivation);
  const paused = applyAction(s, { type: "training.toggle" }, NOW);
  paused.hp = 10;
  const healed = advanceGame(paused, 10_000, NOW + 10_000);
  assert.equal(healed.cultivation, paused.cultivation);
  assert.ok(healed.hp > 10);
});

test("breakthrough consumes resources; insufficient resources block it", () => {
  const s = createNewGame("測試", "劍修", NOW);
  const blocked = applyAction(s, { type: "breakthrough" }, NOW);
  assert.equal(blocked.realmIndex, 0);
  s.cultivation = 1_000;
  const done = applyAction(s, { type: "breakthrough" }, NOW);
  assert.equal(done.realmIndex, 1);
  assert.ok(done.cultivation < 1_000);
  assert.equal(done.hp, done.maxHp);
});

// ---------- offline rewards ----------
test("offline: 1 minute / 1 hour / 8 hours / over 8 hours (capped)", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const rate = getTrainingRate(base);
  for (const [seconds, expected] of [
    [60, 60],
    [3600, 3600],
    [8 * 3600, 8 * 3600],
    [72 * 3600, 8 * 3600],
  ] as const) {
    const { state, summary } = grantOfflineRewards(clone(base), NOW + seconds * 1000);
    assert.equal(summary?.seconds, expected);
    assert.ok(Math.abs(state.cultivation - base.cultivation - rate * expected) < 1);
  }
});

test("offline: under 60 seconds is accumulated, not discarded", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const { state, summary } = grantOfflineRewards(clone(base), NOW + 30_000);
  assert.equal(summary, null);
  assert.ok(state.cultivation > base.cultivation);
});

test("offline: clock rollback grants nothing and keeps the watermark", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const { state, summary } = grantOfflineRewards(clone(base), NOW - 3_600_000);
  assert.equal(summary, null);
  assert.equal(state.cultivation, base.cultivation);
  assert.equal(state.lastSeenAt, NOW);
  assert.equal(state.clockAnomalyCount, 1);
});

test("offline: forward-back-forward cannot re-claim the same period", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const first = grantOfflineRewards(clone(base), NOW + 8 * 3_600_000);
  assert.ok(first.summary);
  // Clock wound back to before the claim, then forward again to the same point.
  const back = grantOfflineRewards(first.state, NOW + 3_600_000);
  assert.equal(back.summary, null);
  assert.equal(back.state.cultivation, first.state.cultivation);
  const again = grantOfflineRewards(back.state, NOW + 8 * 3_600_000);
  assert.equal(again.summary, null);
  assert.equal(again.state.cultivation, first.state.cultivation);
});

test("offline: repeated claim at the same time grants nothing twice", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const first = grantOfflineRewards(clone(base), NOW + 3_600_000);
  const second = grantOfflineRewards(first.state, NOW + 3_600_000);
  assert.equal(second.summary, null);
  assert.equal(second.state.cultivation, first.state.cultivation);
});

test("offline: training off grants no cultivation", () => {
  const base = createNewGame("測試", "劍修", NOW);
  base.training = false;
  const { state, summary } = grantOfflineRewards(base, NOW + 3_600_000);
  assert.equal(summary, null);
  assert.equal(state.cultivation, base.cultivation);
});

test("advanceGame: backwards clock does not move lastSeenAt back", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const after = advanceGame(base, -3_600_000, NOW - 3_600_000);
  assert.equal(after.lastSeenAt, NOW);
  assert.equal(after.cultivation, base.cultivation);
});

// ---------- battle ----------
test("battle: auto battle damages enemy, skill respects cooldown, victory loots", () => {
  let s = createNewGame("測試", "劍修", NOW);
  s = applyAction(s, { type: "battle.start" }, NOW);
  assert.ok(s.battle);
  const enemyHp = s.battle!.hp;
  s = applyAction(s, { type: "battle.skill", skillId: s.skills[0].id }, NOW);
  assert.ok(!s.battle || s.battle.hp < enemyHp);
  assert.ok(s.skills[0].cooldownRemaining > 0);
  const before = clone(s);
  s = applyAction(s, { type: "battle.skill", skillId: s.skills[0].id }, NOW);
  assert.equal(s.skills[0].cooldownRemaining, before.skills[0].cooldownRemaining);

  // Weak enemy dies to auto battle and grants loot + stage.
  let w = createNewGame("測試", "劍修", NOW);
  w = applyAction(w, { type: "battle.start" }, NOW);
  w.battle!.hp = 1;
  const stonesBefore = w.stones;
  w = advanceGame(w, 4_000, NOW + 4_000);
  assert.equal(w.stage, 1);
  assert.ok(w.stones > stonesBefore);
});

test("battle: player defeat restores hp and stops auto battle; boss at stage 5", () => {
  let s = createNewGame("測試", "體修", NOW);
  s.stage = 4;
  s = applyAction(s, { type: "battle.start" }, NOW);
  assert.equal(s.battle?.isBoss, true);
  s.hp = 1;
  s.battle!.attack = 10_000;
  s = advanceGame(s, 6_000, NOW + 6_000);
  assert.ok(s.hp > 1);
  assert.equal(s.autoBattle, false);
});

// ---------- inventory ----------
test("inventory: equip recalculates stats, replace keeps one per kind, pill use", () => {
  let s = createNewGame("測試", "劍修", NOW);
  const attackBefore = s.attack;
  s.inventory.push({
    id: "test-weapon", name: "試劍", kind: "weapon", rarity: "珍品",
    description: "測試", quantity: 1, attack: 13,
  });
  s = applyAction(s, { type: "inventory.equip", itemId: "test-weapon" }, NOW);
  assert.ok(s.attack > attackBefore);
  assert.equal(s.inventory.filter((i) => i.kind === "weapon" && i.equipped).length, 1);

  const pill = s.inventory.find((i) => i.name === "凝氣丹")!;
  const cultivationBefore = s.cultivation;
  s = applyAction(s, { type: "inventory.use", itemId: pill.id }, NOW);
  assert.equal(s.cultivation, cultivationBefore + 45);
  // Using a non-existent / depleted item is a no-op.
  const after = applyAction(s, { type: "inventory.use", itemId: "missing" }, NOW);
  assert.equal(after.cultivation, s.cultivation);
});

// ---------- save validation ----------
function validSave(): GameState {
  return createNewGame("測試", "法修", NOW);
}

test("save: legitimate save round-trips; old save without new fields is compatible", () => {
  const s = validSave();
  const restored = deserializeSave(JSON.stringify(s), NOW);
  assert.equal(restored.name, s.name);
  assert.equal(restored.path, s.path);
  const old = clone(s) as unknown as Record<string, unknown>;
  delete old.lastOfflineClaimAt;
  delete old.clockAnomalyCount;
  assert.equal(validateSave(old, NOW).ok, true);
});

test("save: derived stats are recomputed, not trusted from the file", () => {
  const s = validSave() as unknown as Record<string, unknown>;
  s.attack = 999_999;
  s.defense = 999_999;
  const result = validateSave(s, NOW);
  assert.equal(result.ok, true);
  assert.ok(result.state!.attack < 1_000);
  assert.ok(result.state!.defense < 1_000);
});

test("save: illegal values are rejected", () => {
  const cases: Array<[string, (s: Record<string, any>) => void]> = [
    ["negative cultivation", (s) => { s.cultivation = -1; }],
    ["huge cultivation", (s) => { s.cultivation = 1e15; }],
    ["negative stones", (s) => { s.stones = -5; }],
    ["huge stones", (s) => { s.stones = 1e12; }],
    ["realm too high", (s) => { s.realmIndex = 999; }],
    ["realm fractional", (s) => { s.realmIndex = 1.5; }],
    ["hp above max", (s) => { s.hp = s.maxHp + 1; }],
    ["hp negative", (s) => { s.hp = -1; }],
    ["stage huge", (s) => { s.stage = 1e9; }],
    ["affection over 100", (s) => { s.companion.affection = 101; }],
    ["affection negative", (s) => { s.companion.affection = -1; }],
    ["skill multiplier huge", (s) => { s.skills[0].multiplier = 999; }],
    ["skill cooldown zero", (s) => { s.skills[0].cooldown = 0; }],
    ["item stat huge", (s) => { s.inventory[0].attack = 1e9; }],
    ["item quantity huge", (s) => { s.inventory[0].quantity = 1e9; }],
    ["enemy hp above max", (s) => {
      s.battle = { name: "狼", title: "獸", hp: 100, maxHp: 10, attack: 1, defense: 0, isBoss: false };
    }],
    ["enemy attack huge", (s) => {
      s.battle = { name: "狼", title: "獸", hp: 10, maxHp: 10, attack: 1e12, defense: 0, isBoss: false };
    }],
    ["two weapons equipped", (s) => {
      s.inventory.push({ id: "w2", name: "劍二", kind: "weapon", rarity: "凡品",
        description: "", quantity: 1, attack: 1, equipped: true });
    }],
    ["pill equipped", (s) => {
      s.inventory.find((i: any) => i.kind === "pill").equipped = true;
    }],
    ["duplicate item ids", (s) => { s.inventory[1].id = s.inventory[0].id; }],
    ["inventory too large", (s) => {
      s.inventory = Array.from({ length: 501 }, (_, i) => ({
        id: `i${i}`, name: "物", kind: "material", rarity: "凡品",
        description: "", quantity: 1,
      }));
    }],
    ["missing field", (s) => { delete s.stones; }],
    ["wrong type", (s) => { s.cultivation = "999999"; }],
    ["unknown path", (s) => { s.path = "魔修"; }],
    ["unknown root", (s) => { s.spiritRoot = "混沌靈根"; }],
    ["future lastSeenAt", (s) => { s.lastSeenAt = NOW + 365 * 24 * 3_600_000; }],
    ["NaN cultivation", (s) => { s.cultivation = Number.NaN; }],
  ];
  for (const [label, mutate] of cases) {
    const s = validSave() as unknown as Record<string, any>;
    mutate(s);
    const result = validateSave(s, NOW);
    assert.equal(result.ok, false, `expected rejection: ${label}`);
    assert.ok(result.errors.length > 0, label);
  }
});

test("save: malformed JSON throws and leaves caller state untouched", () => {
  const current = validSave();
  assert.throws(() => deserializeSave("{not json", NOW));
  assert.throws(() => deserializeSave(JSON.stringify({ version: 1 }), NOW));
  assert.throws(() => deserializeSave("null", NOW));
  assert.equal(current.cultivation, validSave().cultivation);
});
