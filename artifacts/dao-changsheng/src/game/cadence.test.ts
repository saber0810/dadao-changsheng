import assert from "node:assert/strict";
import test from "node:test";
import { backingSize, frameGate, frameModes, qualityGovernor, readMode, type FrameMode } from "./cadence";

for (const mode of Object.keys(frameModes) as FrameMode[]) {
  test(mode+" honours the requested cap on screens from 24 to 165 Hz without accumulating drift",()=>{
    for (const rate of [24,30,48,50,59.94,60,75,90,100,120,144,165]) {
      const due = frameGate(mode);
      let n=0;
      for(let i=0;i<rate*10;i++) if(due(Math.round(10000*i/rate)/10)) n++;
      assert.ok(Math.abs(n-10*Math.min(rate,frameModes[mode].hz))<=1,mode+" @ "+rate+" Hz: "+n);
      assert.equal(due(85000),true);
      assert.equal(due(85000.4),false);
    }
  });
}
test("backing resolution is bounded on high density screens and adapts independently of the clock",()=>{
  for (const mode of Object.keys(frameModes) as FrameMode[]) for(const [w,h] of [[320,568],[1366,768],[2160,3840]]) {
    const p=backingSize(w,h,4,mode);
    assert.ok(p.width*p.height<=frameModes[mode].pixels);
    assert.ok(p.width<=2*w && p.height<=2*h);
    assert.ok(p.width>backingSize(w,h,4,mode,.8).width);
  }
  assert.equal(readMode("other"),"smooth");
  const sample=qualityGovernor("smooth");
  const events=[];
  for(let t=1;t<=240;t++) {const r=sample(t*34);if(r)events.push(r)}
  assert.deepEqual(events,[.8,.65]);
  const short=qualityGovernor("native");
  for(let i=1;i<=160;i++) assert.equal(short(i*16+(i===9?10:0)),undefined);
});
