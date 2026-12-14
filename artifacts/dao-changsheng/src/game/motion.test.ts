import test from "node:test";
import assert from "node:assert/strict";
import { advanceGame, applyAction, createNewGame, enemyForStage, MAX_REALM_INDEX } from "./engine";
import { battleClips, creatureFor, frameAt, freshEvents, heldMeters, withImpactValues, itemIcons, poseFrames, timelineFor, type Pose } from "./motion";
import { deriveCultivationPresentation, deriveLootPresentation } from "./cultivationPresentation";
import { deriveCompanionPresentation } from "./companionPresentation";
import { ITEM_CATALOG } from "./engine";

const now = 1_700_000_000_000;

test("shared tick presents both hits, in simulation order, without a replay", () => {
  const before = applyAction(createNewGame("雲", "劍修", now), {type:"battle.start"}, now);
  before.battleClock = 5;
  const after = advanceGame(before, 1000, now + 1000);
  const snapshot = structuredClone(after);
  const clips = battleClips(after, freshEvents(after, before.log[0].id, now + 1000));
  assert.deepEqual(clips.map(c => c.movement), ["strike","counter"]);
  assert.equal(clips[0].event.damage, before.battle!.hp - after.battle!.hp);
  assert.equal(clips[1].event.damage, before.hp - after.hp);
  assert.ok(clips[0].duration + clips[1].duration < 1000);
  for (const id of [undefined, "old save", after.log[0].id]) {
    assert.deepEqual(freshEvents(after, id, now + 1000), []);
  }
  assert.deepEqual(freshEvents(after, before.log[0].id, now + 2500), []);
  assert.deepEqual(after, snapshot);
});

for (const path of ["劍修","體修","法修"] as const) {
  test(path + " connects before victory, cooldown prevents a double cast", () => {
    const state = applyAction(createNewGame("松", path, now), {type:"battle.start"}, now);
    state.battle!.hp = 1;
    const cast = {type:"battle.skill",skillId:state.skills[0].id} as const;
    const win = applyAction(state, cast, now);
    const clips = battleClips(win, freshEvents(win, state.log[0].id, now));
    assert.deepEqual(clips.map(c => c.movement), ["skill","finish"]);
    assert.equal(clips[0].event.skillName, state.skills[0].name);
    assert.ok(clips[0].contact < clips[0].duration);
    assert.equal(clips[0].pose, "technique");
    const timed = withImpactValues(state, win, clips);
    assert.equal(heldMeters(timed).enemy, 1);
    assert.equal(heldMeters(timed, clips[0].event.id).enemy, undefined);
    assert.equal(clips[0].contact, Math.round(poseFrames.technique[6] * clips[0].duration));
    const [basic] = battleClips(win, freshEvents(win, state.log[0].id, now), false);
    assert.deepEqual(basic, {...clips[0], pose: path === "法修" ? "cast" : "attack"});
    const next = applyAction(win, {type:"battle.start"}, now);
    assert.deepEqual(applyAction(next, cast, now), next);
  });
}

test("a shared tick reveals each meter at its own contact, including a queued skill", () => {
  const before = applyAction(createNewGame("霜", "劍修", now), {type:"battle.start"}, now);
  before.battleClock = 5;
  before.battle!.hp = before.battle!.maxHp = 500;
  const hit = advanceGame(before, 1000, now+1000);
  const skill = applyAction(hit, {type:"battle.skill", skillId:hit.skills[0].id},now+1080);
  const read = (a:typeof before, b:typeof before) => withImpactValues(a,b,
    battleClips(b, freshEvents(b,a.log[0].id,now+1080)));
  const first = read(before,hit);
  const queue = [...first, ...read(hit, skill)];
  assert.deepEqual(queue.map(c=>c.movement), ["strike","counter","skill"]);
  assert.deepEqual(heldMeters(queue), {hero:before.hp, enemy:before.battle!.hp});
  assert.deepEqual(heldMeters(queue,queue[0].event.id), {hero:before.hp, enemy:hit.battle!.hp});
  assert.deepEqual(heldMeters(queue.slice(1),queue[1].event.id), {hero:undefined, enemy:hit.battle!.hp});
  assert.deepEqual(heldMeters(queue.slice(2),queue[2].event.id), {hero:undefined, enemy:undefined});
  assert.ok(skill.battle!.hp < hit.battle!.hp);
});

test("all animation drawings are reachable and finite poses hold their last frame", () => {
  assert.equal(poseFrames.technique.length, 12);
  assert.equal(frameAt("technique", .48), 7);
  assert.equal(frameAt("technique", .48, "spell"), 8);
  timelineFor("technique", "spell").forEach((t,i) => assert.equal(frameAt("technique",t,"spell"),i+1));
  for (const pose of Object.keys(poseFrames) as Pose[]) {
    poseFrames[pose].forEach((t, i) => assert.equal(frameAt(pose,t), i+1));
    assert.equal(frameAt(pose, 1.5), poseFrames[pose].length);
  }
});

test("art follows actual names across boss, encounter and repeat cycles", () => {
  const expected = ["white-mane-wolf","spider","ape","goldhorn-serpent","armored-bear"];
  for (let stage=0; stage<30; stage++) for (const encounter of [false,true]) {
    const enemy = enemyForStage({stage}, encounter);
    assert.doesNotMatch(enemy.name, /王王/);
    assert.equal(creatureFor(enemy.name), expected[Math.floor(stage / 2) % expected.length]);
  }
  assert.equal(creatureFor("裂岩熊王王"), "armored-bear");
  for (const name of Object.keys(ITEM_CATALOG)) assert.ok(Number.isInteger(itemIcons[name]));
});

test("breakthrough survives interleaved combat, ascension is terminal", () => {
  const state = createNewGame("松","體修",now);
  state.cultivation = 1_000_000;
  const up = applyAction(state,{type:"breakthrough"}, now);
  const busy = applyAction(up, {type:"battle.start"}, now);
  assert.equal(deriveCultivationPresentation(busy,now+10).phase,"breakthrough-success");
  busy.realmIndex = MAX_REALM_INDEX;
  assert.equal(deriveCultivationPresentation(busy,now+5000).canBreakthrough, false);
});

test("equipping a drop ends the comparison with its previous slot", () => {
  const state = createNewGame("松","體修",now);
  const item = {...ITEM_CATALOG["青鋒長劍"],id:"test-item",quantity:1};
  state.inventory.push(item);
  state.log.unshift({kind:"loot",id:"drop",time:now,text:"尋得良品法器「青鋒長劍」。"});
  assert.equal(deriveLootPresentation(state,now).recentDrop?.comparison?.attack,3);
  const next = applyAction(state,{type:"inventory.equip",itemId:item.id},now+10);
  assert.equal(deriveLootPresentation(next,now+10).recentDrop?.comparison,null);
});

test("five saved ranks map to the five illustrated fox appearances", () => {
  const s = createNewGame("松","體修",now);
  assert.deepEqual([1,2,3,4,5].map(level=>deriveCompanionPresentation({
    ...s,companion:{...s.companion,level,affection:(level-1)*25}
  },now).tailCount),[1,2,3,5,9]);
});
