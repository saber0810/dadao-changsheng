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
/** Foreground ticking: one monotonic second at a time. */
function tick(s: GameState, seconds: number, startNow = NOW): GameState {
  let cur = s;
  for (let i = 1; i <= seconds; i += 1) cur = advanceGame(cur, 1_000, startNow + i * 1000);
  return cur;
}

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
  const after = tick(s, 60);
  assert.ok(after.cultivation > s.cultivation);
  const paused = applyAction(s, { type: "training.toggle" }, NOW);
  paused.hp = 10;
  const healed = tick(paused, 10);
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
  w = tick(w, 4);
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
  s = tick(s, 6);
  assert.ok(s.hp > 1);
  assert.equal(s.autoBattle, false);
});

// ---------- inventory ----------
test("inventory: equip recalculates stats, replace keeps one per kind, pill use", () => {
  let s = createNewGame("測試", "劍修", NOW);
  const attackBefore = s.attack;
  s.inventory.push({
    id: "test-weapon", name: "玄鐵重刃", kind: "weapon", rarity: "珍品",
    description: "沉如山嶽，揮動時有風雷之聲。", quantity: 1, attack: 13,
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
      s.inventory.push({ id: "w2", name: "青鋒長劍", kind: "weapon", rarity: "良品",
        description: "", quantity: 1, attack: 7, equipped: true });
    }],
    ["pill equipped", (s) => {
      s.inventory.find((i: any) => i.kind === "pill").equipped = true;
    }],
    ["duplicate item ids", (s) => { s.inventory[1].id = s.inventory[0].id; }],
    ["inventory too large", (s) => {
      s.inventory = Array.from({ length: 501 }, (_, i) => ({
        id: `i${i}`, name: "靈果", kind: "material", rarity: "良品",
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

// ---------- round-2 review fixes ----------
test("save: equipped weapon attack edited to 1000 is rejected, not adopted", () => {
  const s = validSave() as unknown as Record<string, any>;
  const weapon = s.inventory.find((i: any) => i.kind === "weapon" && i.equipped);
  weapon.attack = 1000;
  const result = validateSave(s, NOW);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes("目錄")));
});

test("save: kind/stat combinations must match the trusted catalog", () => {
  const cases: Array<[string, (s: Record<string, any>) => void]> = [
    ["weapon relabeled as armor", (s) => {
      s.inventory.find((i: any) => i.kind === "weapon").kind = "armor";
    }],
    ["attack grafted onto accessory", (s) => {
      s.inventory.push({ id: "acc", name: "溫玉佩", kind: "accessory", rarity: "珍品",
        description: "", quantity: 1, maxHp: 24, defense: 2, attack: 50, equipped: true });
    }],
    ["attack grafted onto pill", (s) => {
      s.inventory.find((i: any) => i.kind === "pill").attack = 10;
    }],
    ["unknown item name", (s) => {
      s.inventory.push({ id: "x", name: "滅世神劍", kind: "weapon", rarity: "靈品",
        description: "", quantity: 1, attack: 999 });
    }],
    ["rarity upgraded", (s) => {
      s.inventory.find((i: any) => i.kind === "weapon").rarity = "靈品";
    }],
    ["stat removed", (s) => {
      delete s.inventory.find((i: any) => i.kind === "weapon").attack;
    }],
    ["non-stackable quantity", (s) => {
      s.inventory.find((i: any) => i.kind === "weapon").quantity = 5;
    }],
    ["skill multiplier edited within cap", (s) => { s.skills[0].multiplier = 9; }],
  ];
  for (const [label, mutate] of cases) {
    const s = validSave() as unknown as Record<string, any>;
    mutate(s);
    assert.equal(validateSave(s, NOW).ok, false, `expected rejection: ${label}`);
  }
  // A genuine catalog drop validates and syncStats adopts its real stats.
  const s = validSave() as unknown as Record<string, any>;
  s.inventory.push({ id: "drop", name: "玄鐵重刃", kind: "weapon", rarity: "珍品",
    description: "", quantity: 1, attack: 13, equipped: true });
  s.inventory.find((i: any) => i.name === "青竹劍").equipped = false;
  const ok = validateSave(s, NOW);
  assert.equal(ok.ok, true);
  assert.ok(ok.state!.attack >= 13 && ok.state!.attack < 100);
});

test("foreground: wall clock +4min per tick grants only monotonic time", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const rate = getTrainingRate(base);
  let cur = clone(base);
  // System clock jumps +4 minutes before every 1-second foreground tick.
  for (let i = 1; i <= 10; i += 1) {
    cur = advanceGame(cur, 1_000, NOW + i * 4 * 60_000);
  }
  assert.ok(Math.abs(cur.cultivation - base.cultivation - rate * 10) < 0.001);
  // Even a caller passing the wall delta is capped per foreground call.
  let capped = clone(base);
  for (let i = 1; i <= 10; i += 1) {
    capped = advanceGame(capped, 4 * 60_000, NOW + i * 4 * 60_000);
  }
  assert.ok(capped.cultivation - base.cultivation <= rate * 5 * 10 + 0.001);
});

test("offline: gradual +4min advances never exceed wall-clock elapsed", () => {
  // Documented limitation: repeated short absences are indistinguishable
  // from gradual clock advances in a local save. What must hold is that
  // credited time never exceeds total wall-clock advance (no double count)
  // and each settlement stays within the 8-hour cap.
  const base = createNewGame("測試", "劍修", NOW);
  const rate = getTrainingRate(base);
  let cur = clone(base);
  for (let i = 1; i <= 10; i += 1) {
    cur = grantOfflineRewards(cur, NOW + i * 4 * 60_000).state;
  }
  const credited = (cur.cultivation - base.cultivation) / rate;
  assert.ok(Math.abs(credited - 10 * 240) < 0.001);
});

test("clock anomaly: continuous rollback counts once per episode", () => {
  const base = createNewGame("測試", "劍修", NOW);
  let cur = clone(base);
  for (let i = 0; i < 10; i += 1) {
    cur = grantOfflineRewards(cur, NOW - 3_600_000 + i * 1000).state;
    cur = advanceGame(cur, 1_000, NOW - 3_600_000 + i * 1000);
  }
  assert.equal(cur.clockAnomalyCount, 1);
  assert.equal(cur.cultivation, base.cultivation);
  // Clock restored: episode clears; a new rollback counts again.
  cur = grantOfflineRewards(cur, NOW + 60_000).state;
  assert.equal(cur.clockAnomalyActive, false);
  cur = grantOfflineRewards(cur, NOW - 3_600_000).state;
  assert.equal(cur.clockAnomalyCount, 2);
});

test("sub-second remainder accumulates across settlements", () => {
  const base = createNewGame("測試", "劍修", NOW);
  const rate = getTrainingRate(base);
  // Offline: three 400ms absences = 1.2s credited as 1s + 200ms carried.
  let cur = clone(base);
  for (let i = 1; i <= 3; i += 1) {
    cur = grantOfflineRewards(cur, NOW + i * 400).state;
  }
  assert.ok(Math.abs(cur.cultivation - base.cultivation - rate * 1) < 0.001);
  assert.equal(cur.subSecondRemainderMs, 200);
  // Foreground: three 400ms ticks tick exactly one whole second.
  let fg = clone(base);
  for (let i = 1; i <= 3; i += 1) fg = advanceGame(fg, 400, NOW + i * 400);
  assert.ok(Math.abs(fg.cultivation - base.cultivation - rate * 1) < 0.001);
  assert.equal(fg.subSecondRemainderMs, 200);
  // Remainder survives save validation; out-of-range remainder is rejected.
  assert.equal(validateSave(clone(cur), NOW + 1200).ok, true);
  const bad = clone(cur) as unknown as Record<string, any>;
  bad.subSecondRemainderMs = 5000;
  assert.equal(validateSave(bad, NOW + 1200).ok, false);
});

test("fractional sub-second remainder round-trips; invalid remainders rejected; old save without field imports", () => {
  const base = createNewGame("測試", "劍修", NOW);
  // Foreground ticking uses performance.now(), whose deltas are fractional:
  // a fractional tick must produce a fractional remainder in [0, 1000) that
  // the game's own export/import accepts.
  const ticked = advanceGame(clone(base), 400.37, NOW + 400);
  assert.ok(Math.abs((ticked.subSecondRemainderMs ?? -1) - 400.37) < 0.001);
  const exported = JSON.stringify(ticked);
  const imported = deserializeSave(exported, NOW + 400);
  assert.ok(Math.abs((imported.subSecondRemainderMs ?? -1) - 400.37) < 0.001);
  // Offline settlement carrying a fractional remainder also stays in range.
  const settled = grantOfflineRewards(imported, NOW + 1000).state;
  assert.ok(
    settled.subSecondRemainderMs !== undefined &&
      settled.subSecondRemainderMs >= 0 &&
      settled.subSecondRemainderMs < 1000,
  );
  assert.equal(validateSave(clone(settled), NOW + 1000).ok, true);
  // Boundary and malformed values are still rejected.
  for (const value of [-0.1, -1, 1000, 1000.5, "400", null, Number.NaN]) {
    const bad = clone(ticked) as unknown as Record<string, any>;
    bad.subSecondRemainderMs = value;
    assert.equal(validateSave(bad, NOW + 400).ok, false, `remainder ${String(value)} must be rejected`);
  }
  // 0 and just-under-1000 fractional values are accepted.
  for (const value of [0, 999.999]) {
    const okSave = clone(ticked) as unknown as Record<string, any>;
    okSave.subSecondRemainderMs = value;
    assert.equal(validateSave(okSave, NOW + 400).ok, true, `remainder ${value} must be accepted`);
  }
  // Old save without the field (pre-fix branch / main) still imports.
  const old = clone(base) as unknown as Record<string, unknown>;
  delete old.subSecondRemainderMs;
  assert.equal(validateSave(old, NOW).ok, true);
  assert.equal(deserializeSave(JSON.stringify(old), NOW).name, base.name);
});
