import assert from "node:assert/strict";
import test from "node:test";
import { advanceTo, altitude, complete, laneFromHeight, startRun, steer, stepChoice } from "./flightClock";
import { advanceGame, applyAction, createNewGame, deserializeSave, grantOfflineRewards, SAVE_LIMITS, validateSave } from "./engine";
import {
  blankTally, courses, credit, decide, hasFire, lanes, rating, review, targets, totalMedals, unlocked, validBook,
  type Course, type Lane,
} from "./starChart";

const now = 1_730_000_000_000;
const perfect = (c:Course) => c.gates.map(g=>g.star).join("");
const award = (index:number,path=perfect(courses[index])) => ({type:"star.finish",course:index,path} as const);

for (const [i,c] of courses.entries()) {
  test(c.name+" is readable, has no impossible gate and can be completed on foot or in flight",()=>{
    assert.ok(c.gates.length>=18);
    const s=startRun(c);
    for(const [n,g] of c.gates.entries()) {
      assert.equal(hasFire(g,g.star),false);
      assert.ok(g.at-(c.gates[n-1]?.at??0)>=600);
      assert.ok(c.sight>1_000);
      stepChoice(s,g.star);
    }
    assert.equal(s.tally.path,perfect(c));
    assert.equal(s.tally.longest,c.gates.length);
    assert.equal(complete(s),true);
    assert.equal(rating(c,s.tally),3);
    assert.deepEqual(review(c,s.tally.path),{...s.tally,medals:3});
    const snapshot = structuredClone(s);
    stepChoice(s,2); steer(s,0); advanceTo(s,90000);
    assert.deepEqual(s,snapshot);
  });
  test(c.name+" scores the same input at 20/30/60/90/120/144 Hz including a stall",()=>{
    const runAt = (hz:number)=>{
      const s=startRun(c);
      let tick = 0;
      for (const [j,g] of c.gates.entries()) {
        const when=g.at-(j===4?70:300);
        while(tick<when) {
          advanceTo(s,tick);
          tick += (j===6 ? 340 : 1000/hz);
        }
        advanceTo(s,when);
        steer(s,g.star);
      }
      advanceTo(s,1e6);
      return s.tally;
    };
    const first=runAt(60);
    assert.ok(rating(c,first)>0);
    for(const hz of [20,30,60,90,120,144]) assert.deepEqual(runAt(hz),first);
  });
  test(c.name+" records exactly one reward for each achieved rank",()=>{
    let state=createNewGame("雲","劍修",now);
    for(let prev=0;prev<i;prev++) state=applyAction(state,award(prev),now);
    assert.equal(unlocked(state.starBook,i),true);
    const initial=state;
    const expected=credit(state.starBook,i,perfect(c))!;
    const nearPerfect=perfect(c).split("");
    // Shield absorbs an intentional miss after building a five-star chain.
    nearPerfect[6]=String((c.gates[6].star+1)%3);
    state=applyAction(state,award(i,nearPerfect.join("")),now);
    assert.equal(totalMedals(state.starBook),i*3+2);
    const win=applyAction(state,award(i),now);
    assert.equal(win.stones-initial.stones,expected.stones);
    assert.equal(win.cultivation-initial.cultivation,expected.cultivation);
    assert.equal(totalMedals(win.starBook),(i+1)*3);
    assert.deepEqual(applyAction(win,award(i),now),win);
    assert.deepEqual(applyAction(win,award(i,nearPerfect.join("")),now),win);
    const restored=deserializeSave(JSON.stringify(win),now);
    assert.deepEqual(restored.starBook,win.starBook);
    const later=grantOfflineRewards(restored,now+15_000).state;
    assert.equal(applyAction(later,award(i),now+15_000).stones,later.stones);
  });
}

test("zero life, early abandonment, locked and forged entries do not change the log or inventory",()=>{
  const s=createNewGame("晨","法修",now);
  assert.equal(validBook(s.starBook),false);
  assert.equal(validateSave(s,now).ok,true);
  assert.equal(unlocked(s.starBook,1),false);
  for(const a of [award(1),award(2),award(0,""),award(0,"1".repeat(99)),award(0,"9".repeat(18)),award(-1,"0"),award(.5,"")]) {
    assert.deepEqual(applyAction(s,a,now),s);
  }
  const r=startRun(courses[0]);
  for(const g of r.course.gates) stepChoice(r,lanes.find(l=>hasFire(g,l))??0);
  assert.equal(r.tally.life,0);
  assert.equal(rating(r.course,r.tally),0);
  assert.deepEqual(applyAction(s,award(0,r.tally.path),now),s);
  for(const fake of [null,[],{extra:"0"},{qiandeng:perfect(courses[1])},{qingya:"012"},{qingya:r.tally.path},
    {qingya:{score:99999}},{qingya:"x".repeat(18)}]) {
    assert.equal(validateSave({...s,starBook:fake},now).ok,false);
  }
});

test("a five-light chain grants a single shield. Safe misses only break the chain",()=>{
  const t=blankTally();
  const g={at:100,star:1 as Lane,fire:1};
  for(let i=0;i<4;i++) assert.equal(decide(t,g,1),"star");
  assert.equal(decide(t,g,1),"ward");
  assert.equal(decide(t,g,2),"miss");
  assert.equal(t.ward,true);
  assert.equal(decide(t,g,0),"blocked");
  assert.equal(t.life,3);
  assert.equal(t.combo,0);
  assert.equal(t.ward,false);
  assert.equal(decide(t,g,0),"hit");
  assert.equal(t.life,2);
  assert.equal(t.longest,5);
});
test("touch and keyboard can reverse mid-flight without teleporting, even across a delayed frame",()=>{
  const r=startRun(courses[0]);
  assert.deepEqual([.01,.38,.4,.6,.62,.93].map(laneFromHeight),[0,0,1,1,2,2]);
  steer(r,0); advanceTo(r,90);
  const mid=altitude(r);
  assert.equal(mid,.5);
  steer(r,2);
  assert.equal(altitude(r),mid);
  advanceTo(r,500); assert.equal(altitude(r),2);
  advanceTo(r,10);assert.equal(r.elapsed,500);
  advanceTo(r,5600);
  assert.equal(r.tally.path,"222");
});
test("bronze requires a full flight, half the stars and surviving the final gate",()=>{
  const c=courses[0], [bronze,silver,gold]=targets(c);
  const t=blankTally();
  t.lights=bronze;
  assert.equal(rating(c,t),0);
  t.path="0".repeat(c.gates.length);
  for(const [n,want] of [[bronze-1,0],[bronze,1],[silver,2],[gold,3]]) {
    t.lights=n;assert.equal(rating(c,t),want);
  }
  t.life=0;assert.equal(rating(c,t),0);
});

test("a crossing paid near capacity remains reloadable even after further training",()=>{
  const s=createNewGame("滄海","劍修",now);
  s.cultivation=SAVE_LIMITS.maxCultivation-5.25;
  s.stones=SAVE_LIMITS.maxStones-1;
  const win=applyAction(s,award(0),now);
  assert.equal(win.stones,SAVE_LIMITS.maxStones);
  assert.equal(win.cultivation,s.cultivation+5);
  assert.match(win.log[0].text,/5 修為、1 靈石/);
  const trained=advanceGame(win,2000,now+2000);
  assert.equal(trained.cultivation,SAVE_LIMITS.maxCultivation);
  const offline=grantOfflineRewards(win,now+300_000).state;
  for (const state of [win,trained,offline]) {
    assert.equal(validateSave(state,now+300_000).ok,true);
    assert.equal(totalMedals(deserializeSave(JSON.stringify(state),now+300_000).starBook),3);
  }
});

test("the astral current offers a safe choice every sixth gate and faithfully replays health",()=>{
  const c=courses.find(c=>c.scene==="whale")!;
  const r=startRun(c);
  const lives:number[]=[];
  for (const [i,g] of c.gates.entries()) {
    assert.equal(g.jade!==undefined,(i+1)%6===0);
    if (g.jade!==undefined) {
      assert.notEqual(g.jade,g.star);
      assert.equal(hasFire(g,g.jade),false);
    }
    if (i===1) stepChoice(r,lanes.find(l=>hasFire(g,l))!);
    else if (i===5||i===11) stepChoice(r,g.jade!);
    else stepChoice(r,g.star);
    if (i===5||i===11) {
      assert.equal(r.last,i===5 ? "heal" : "full");
      assert.equal(r.tally.combo,0);
    }
    lives.push(r.tally.life);
  }
  assert.deepEqual(lives.slice(0,7),[3,2,2,2,2,3,3]);
  assert.equal(Math.max(...lives),3);
  assert.equal(r.tally.lights,c.gates.length-3);
  assert.deepEqual(review(c,r.tally.path),{...r.tally,medals:2});
});
