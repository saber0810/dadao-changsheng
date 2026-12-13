import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, createNewGame } from "./engine";
import { deriveAdventurePresentation, parseAdventureLog } from "./adventurePresentation";

const NOW = 1_700_000_000_000;

function withEvent(title: string, result: string, time = NOW) {
  const s = createNewGame("測試", "劍修", NOW - 60_000);
  return {
    ...s,
    adventure: { lastEvent: title, lastResult: result, cooldownUntil: NOW + 30_000 },
    log: [{ id: "adv1", time, text: `${title}：${result}`, kind: "adventure" as const }],
  };
}

test("P4: encounter categories and reward labels parse from real result text", () => {
  const spring = deriveAdventurePresentation(withEvent("靈泉悟道", "你在山澗尋得一汪靈泉，靜坐片刻，修為增加 42 點。"), NOW);
  assert.equal(spring.category, "resource");
  assert.equal(spring.latest?.rewardLabel, "修為 +42");
  assert.equal(spring.justHappened, true);

  const stones = deriveAdventurePresentation(withEvent("石壁遺藏", "石壁後藏著 17 枚靈石，已收入囊中。"), NOW);
  assert.equal(stones.latest?.rewardLabel, "靈石 +17");

  const fruit = deriveAdventurePresentation(withEvent("林間靈果", "你在枝頭採下一枚靈果，阿璃一定會喜歡。"), NOW);
  assert.equal(fruit.category, "special");
  assert.equal(fruit.latest?.rewardLabel, "靈果 +1");

  const enemy = deriveAdventurePresentation(withEvent("妖獸突襲", "草叢驟然一動，迷途妖獸攔住去路！"), NOW);
  assert.equal(enemy.category, "enemy");
  assert.equal(enemy.latest?.categoryLabel, "遇敵");
});

test("P4: history comes only from real adventure log entries, notices excluded", () => {
  const s = createNewGame("測試", "法修", NOW - 60_000);
  const state = {
    ...s,
    adventure: { lastEvent: "石壁遺藏", lastResult: "石壁後藏著 12 枚靈石，已收入囊中。", cooldownUntil: 0 },
    log: [
      { id: "a3", time: NOW, text: "石壁遺藏：石壁後藏著 12 枚靈石，已收入囊中。", kind: "adventure" as const },
      { id: "a2", time: NOW - 1000, text: "山路尚未平息，片刻後再出發。", kind: "adventure" as const },
      { id: "a1", time: NOW - 2000, text: "妖獸突襲：草叢驟然一動，迷途妖獸攔住去路！", kind: "adventure" as const },
      { id: "b1", time: NOW - 3000, text: "擊敗山野灰狼，獲得修為 10、靈石 5。", kind: "battle" as const },
    ],
  };
  const p = deriveAdventurePresentation(state, NOW);
  assert.deepEqual(p.history.map(h => h.title), ["石壁遺藏", "妖獸突襲"]);
  assert.equal(parseAdventureLog("山路尚未平息，片刻後再出發。"), null);
  // No history is invented for a fresh game.
  const fresh = deriveAdventurePresentation(createNewGame("新", "體修", NOW), NOW);
  assert.equal(fresh.category, "none");
  assert.deepEqual(fresh.history, []);
  assert.equal(fresh.canExplore, true);
});

test("P4: cooldown, battle block and stale-event animation gating", () => {
  const cooling = deriveAdventurePresentation(withEvent("靈泉悟道", "修為增加 35 點。", NOW - 60_000), NOW);
  assert.equal(cooling.cooldownRemainingSec, 30);
  assert.equal(cooling.cooldownElapsedPct, 0);
  assert.equal(cooling.canExplore, false);
  assert.equal(cooling.justHappened, false);

  const half = deriveAdventurePresentation(
    { ...withEvent("靈泉悟道", "修為增加 35 點。"), adventure: { lastEvent: "靈泉悟道", lastResult: "修為增加 35 點。", cooldownUntil: NOW + 15_000 } },
    NOW,
  );
  assert.equal(half.cooldownElapsedPct, 50);

  // Real engine: exploring during battle is blocked and records no event.
  let s = createNewGame("測試", "劍修", NOW);
  s = applyAction(s, { type: "battle.start" }, NOW);
  const blocked = deriveAdventurePresentation(s, NOW);
  assert.equal(blocked.blockedByBattle, true);
  assert.equal(blocked.canExplore, false);
});

test("P4: real engine explore events drive category/reward; presentation mutates nothing", () => {
  const original = Math.random;
  try {
    const cases: Array<[number, string, string]> = [
      [0.1, "resource", "修為 +37"],
      [0.3, "resource", "靈石 +15"],
      [0.6, "special", "靈果 +1"],
      [0.9, "enemy", "進入戰鬥"],
    ];
    for (const [roll, category, reward] of cases) {
      const fresh = createNewGame("測試", "劍修", NOW);
      Math.random = () => roll;
      const explored = applyAction(fresh, { type: "adventure.explore" }, NOW);
      Math.random = original;
      assert.equal(explored.adventure.cooldownUntil, NOW + 30_000);
      const before = JSON.stringify(explored);
      const p = deriveAdventurePresentation(explored, NOW);
      assert.equal(p.category, category);
      assert.equal(p.latest?.rewardLabel, reward);
      assert.equal(p.justHappened, true);
      assert.equal(p.history.length, 1);
      assert.equal(JSON.stringify(explored), before);
    }
  } finally {
    Math.random = original;
  }
});
