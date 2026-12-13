import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, advanceGame, createNewGame } from "./engine";
import { deriveBattlePresentation, parseBattleLog } from "./battlePresentation";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;

function battling(): GameState {
  let s = createNewGame("測試", "劍修", NOW);
  s = applyAction(s, { type: "battle.start" }, NOW);
  assert.ok(s.battle);
  return s;
}

test("presentation: parses every real engine battle log shape", () => {
  const skills = ["裂空劍訣"];
  const cases: Array<[string, string]> = [
    ["遭遇敵人：青狼！", "spawn"],
    ["妖王現身：青狼王！", "boss-spawn"],
    ["飛劍命中青狼，造成 12 點傷害。", "player-strike"],
    ["裂空劍訣命中青狼，造成 30 點傷害。", "skill-strike"],
    ["青狼反擊，造成 5 點傷害。", "enemy-strike"],
    ["青狼落敗，戰鬥勝利。", "victory"],
    ["妖王青狼王已伏誅！第 5 階試煉完成。", "boss-victory"],
    ["青狼暫時佔上風。你退回安全處，氣血回復，試煉未失敗。", "retreat"],
    ["獲得 15 點修為與 8 枚靈石。", "loot"],
    ["尋得珍品法器「玄鐵重刃」。", "item-loot"],
  ];
  for (const [text, kind] of cases) {
    const event = parseBattleLog({ id: "x", time: NOW, text, kind: "battle" }, skills);
    assert.equal(event?.kind, kind, text);
  }
  assert.equal(
    parseBattleLog({ id: "x", time: NOW, text: "山風送來一縷清氣。", kind: "system" }, skills),
    null,
  );
});

test("presentation: charge warning follows the real counterattack schedule", () => {
  const s = battling();
  // battleClock 2 -> next tick lands on 3, the counterattack tick.
  s.battleClock = 2;
  let p = deriveBattlePresentation(s, NOW + 10_000);
  assert.equal(p.chargeWarning, true);
  assert.equal(p.phase, "enemy-charge");
  s.battleClock = 3;
  p = deriveBattlePresentation(s, NOW + 10_000);
  assert.equal(p.chargeWarning, false);
  // No warning when auto battle is off: no counterattack is scheduled.
  s.battleClock = 2;
  s.autoBattle = false;
  assert.equal(deriveBattlePresentation(s, NOW + 10_000).chargeWarning, false);
});

test("presentation: real engine ticks drive strike, counterattack and hurt phases", () => {
  let s = battling();
  s.battle!.hp = 100_000;
  s.battle!.maxHp = 100_000;
  s.battle!.attack = 1;
  // Tick 1: nothing yet. Tick 2: player strike + charge warning.
  s = advanceGame(s, 2_000, NOW + 2_000);
  let p = deriveBattlePresentation(s, NOW + 2_000);
  assert.equal(p.phase, "player-strike");
  assert.ok((p.enemyDamage ?? 0) > 0);
  assert.equal(p.chargeWarning, true);
  // Tick 3: enemy counterattack lands.
  s = advanceGame(s, 1_000, NOW + 3_000);
  p = deriveBattlePresentation(s, NOW + 3_000);
  assert.equal(p.phase, "enemy-strike");
  assert.ok((p.playerDamage ?? 0) > 0);
});

test("presentation: skill cast is distinguished from a normal strike", () => {
  let s = battling();
  s.battle!.hp = 100_000;
  s.battle!.maxHp = 100_000;
  s = applyAction(s, { type: "battle.skill", skillId: s.skills[0].id }, NOW + 500);
  const p = deriveBattlePresentation(s, NOW + 500);
  assert.equal(p.phase, "skill");
  assert.equal(p.skillName, s.skills[0].name);
  assert.ok((p.enemyDamage ?? 0) > 0);
});

test("presentation: victory shows the real reward and next-enemy transition", () => {
  let s = battling();
  const stageBefore = s.stage;
  s.battle!.hp = 1;
  s = advanceGame(s, 2_000, NOW + 2_000);
  assert.equal(s.battle, null);
  assert.equal(s.stage, stageBefore + 1);
  const p = deriveBattlePresentation(s, NOW + 2_000);
  assert.equal(p.phase, "victory");
  assert.ok(p.victoryEnemyName);
  assert.ok(p.reward);
  assert.ok(p.reward!.cultivation > 0);
  assert.ok(p.reward!.stones > 0);
  assert.equal(p.nextEnemyIn, 2);
  assert.equal(p.nextStage, s.stage + 1);
  // After the victory window, only the transition remains while waiting.
  s.nextBattleIn = 1;
  const later = deriveBattlePresentation(s, NOW + 2_000 + 60_000);
  assert.equal(later.phase, "next-enemy");
  assert.equal(later.reward, null);
});

test("presentation: boss victory is its own phase with stage reward", () => {
  let s = createNewGame("測試", "法修", NOW);
  s.stage = 4;
  s = applyAction(s, { type: "battle.start" }, NOW);
  assert.equal(s.battle?.isBoss, true);
  s.battle!.hp = 1;
  s = advanceGame(s, 2_000, NOW + 2_000);
  const p = deriveBattlePresentation(s, NOW + 2_000);
  assert.equal(p.phase, "boss-victory");
  assert.equal(p.isBossVictory, true);
  assert.ok(p.reward);
});

test("presentation: retreat phase after player defeat, no fake victory", () => {
  let s = battling();
  s.battle!.attack = 10_000;
  s.hp = 1;
  s = advanceGame(s, 3_000, NOW + 3_000);
  assert.equal(s.autoBattle, false);
  const p = deriveBattlePresentation(s, NOW + 3_000);
  assert.equal(p.phase, "retreat");
  assert.equal(p.reward, null);
});

test("presentation: spawn phase only inside its window", () => {
  const s = battling();
  assert.equal(deriveBattlePresentation(s, NOW).phase, "spawn");
  assert.equal(deriveBattlePresentation(s, NOW + 60_000).phase, "idle");
});
