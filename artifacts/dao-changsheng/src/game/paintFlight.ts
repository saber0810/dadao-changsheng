import { altitude, type Crossing } from "./flightClock";
import { hasFire, lanes } from "./starChart";
import { tiles as a } from "./skyAtlas";
import type { SkyBatch } from "./skyBatch";

export type FlightPage = "map" | "flying" | "paused" | "result";
const tau=2*Math.PI;
const seed=(i:number)=>i*79.47173 % 1;
const wave=(n:number)=>n-Math.floor(n);
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const laneY=(i:number)=>.28+i*.22;

function skyline(b:SkyBatch, w:number, h:number, t:number, chapter:string, map:boolean, saver:boolean) {
  const unit=Math.min(h,w);
  const slow=map?.52:1;
  for(let i=1;i<=5;i++) {
    const distance = wave(.61*i-t*(.027+.005*i)*slow);
    const width = Math.min(w*.9,unit*(.59+seed(i)*.82));
    b.sprite(a.cloud[i%2], (w+width)*distance-width*.5, h*(.16+seed(i*3.74)*.72),width,undefined,0,.36);
  }
  if(chapter==="lantern") {
    for(let i=1;i<9;i++) {
      const size=unit*(.027+.05*seed(i));
      const p=wave(i*.361-t*(.036+i*.002)*slow);
      b.sprite(a.lantern,(w+size)*p-size*.5,h*(.12+wave(i*.57-.012*t)*.77),size,undefined,.12*Math.sin(t+i),.58);
    }
  } else {
    for(let i=0;i<2;i++) {
      const size=unit*(i?.52:.35);
      const x=wave(.26+.44*i-t*(.024+i*.014)*slow)*(size+w)-size*.5;
      b.sprite(a.cliffs[i],x,h*(i?.91:.68)+Math.sin(t*.47+i)*6,size,undefined,0,chapter==="dawn"?.84:.58);
    }
  }
  const count=saver?14:32;
  for(let i=0;i<count;i++) {
    const d=seed(i*3.28+1);
    const x=w*wave(seed(i*.579)-t*slow*(.04+.15*d));
    const y=h*(.08+.84*seed(i*1.671)) + Math.sin(t*.67+i)*13;
    const size=(2+d*4.5)*(.85+.47*Math.cos(t*2+i));
    b.sprite(a.gold,x,y,size*2.2,undefined,0,.78);
    b.sprite(a.glint,x,y,size,undefined,t*.38,.94);
  }
}

function gates(b:SkyBatch,run:Crossing,w:number,h:number,t:number,heroX:number,step:boolean,saver:boolean) {
  const {course,tally,elapsed}=run;
  const unit=Math.min(w,h);
  const size=Math.min(w*.121,h*.101,77);
  const sight=course.sight*(w>h*1.35?1.28:1);
  let lastX=heroX,lastY=h*laneY(altitude(run));
  for(let i=tally.path.length;i<course.gates.length;i++) {
    const gate=course.gates[i];
    const n=i-tally.path.length;
    const x=heroX+(w-heroX)*(step ? .43+n*.35 : (gate.at-elapsed)/sight);
    if (x>w+size) break;
    const y=h*laneY(gate.star);
    const focus=n===0;
    const alpha=focus?1:step?.43:.91;
    // Short dotted stream indicates the next two turns without a separate UI.
    const beads=Math.min(15,Math.floor((x-lastX)/(saver?23:14)));
    for(let j=1;j<beads;j++) {
      const p=j/beads,q=p*p*(3-2*p);
      const k=lastX+(x-lastX)*p, l=lastY+(y-lastY)*q;
      const r=Math.min(4.7,unit*.0074);
      b.sprite(a.gold,k,l,r*5,undefined,0,.59*alpha);
      b.sprite(a.glint,k,l,r*1.72,undefined,0,alpha);
    }
    lastX=x; lastY=y;
    for(const lane of lanes) {
      if(!hasFire(gate,lane)) continue;
      const fy=h*laneY(lane);
      const r=size*1.4;
      b.sprite(a.red,x,fy,r*1.58,undefined,0,.78*alpha);
      b.sprite(a.fire,x+r*.1,fy-r*.08,r,undefined,.08*Math.cos(t*6+i),alpha);
    }
    if (gate.jade !== undefined) {
      const jy=h*laneY(gate.jade);
      const sway=.11*Math.sin(t*4+i);
      b.sprite(a.night,x,jy,size*1.7,undefined,0,.95*alpha);
      b.sprite(a.mint,x,jy,size*1.85,undefined,0,.86*alpha);
      b.sprite(a.jade,x,jy,size*1.05,undefined,sway,alpha);
      if (focus) b.sprite(a.ward,x,jy,size*1.44,undefined,-t*.47,.82);
    }
    const pulse=1+Math.sin(4*t+i)*.054;
    b.sprite(a.night,x,y,size*1.68,undefined,0,.83*alpha);
    b.sprite(a.gold,x,y,size*1.67*pulse,undefined,0,.9*alpha);
    b.sprite(a.star,x,y,size*pulse,undefined,.08*Math.sin(t*3),alpha);
    if (focus) {
      b.sprite(a.ring,x,y,size*1.32,undefined,t*.48,.91);
      b.sprite(a.glint,x-size*.23,y-size*.32,size*.31,undefined,t*1.6,.91);
    }
  }
}

function impact(b:SkyBatch,run:Crossing,w:number,h:number,x:number,since?:number) {
  const {course,tally,elapsed,last}=run;
  if(!last || !tally.path.length)return;
  const gate=course.gates[tally.path.length-1];
  const p=(since ?? (elapsed-gate.at))/540;
  if(p<0 || p>1 || last==="miss")return;
  const y=h*laneY(Number(tally.path.at(-1)));
  const radius=Math.min(w,h)*.24;
  const k=1-(1-p)**3;
  const color=last==="hit"?a.red:last==="blocked"||last==="ward"||last==="full"||last==="heal"?a.mint:a.gold;
  b.sprite(color,x,y,radius*1.7*(1-k),undefined,0,1-k);
  b.sprite(color===a.mint?a.ward:a.ring,x,y,radius*1.6*k,undefined,k,.72*(1-p));
  for(let i=0;i<19;i++) {
    const angle=seed(i*2.476)*tau;
    const distance=k*(.32+.89*seed(i+.71))*radius;
    const px=x+Math.cos(angle)*distance-radius*p*.25,py=y+Math.sin(angle)*distance+p*p*radius*.48;
    const len=radius*(.07+.09*seed(i*5))*(1-p);
    b.sprite(color,px,py,len*2.1,8,angle,1-p);
    b.sprite(a.glint,px,py,len,5,angle,1-p);
  }
}

export function paintFlight(b:SkyBatch,run:Crossing,w:number,h:number,seconds:number,page:FlightPage,
  step:boolean,saver:boolean,quiet:boolean,since:number) {
  const map=page==="map";
  const t=quiet ? 0 : Math.max(0,seconds);
  const unit=Math.min(w,h), wide=w>=820 && w>h*1.08 || w>=600 && h<=515;
  const x=w*(map?(wide?.303:.53):.226);
  const riding=map ? Math.min(w*(wide?.37:.64),h*(wide?.52:.34),590) : Math.min(w*.382,h*.31,270);
  const height=altitude(run);
  const rise=quiet?0:Math.sin(t*2.65)*Math.min(6,unit*.009);
  const y=(map?(wide?.55:.349):laneY(height))*h+rise;
  const tilt=quiet||map?0:Math.max(-.18,Math.min(.18,(run.target-height)*.18));
  const feet=y+riding*.224;
  b.begin(w,h);
  skyline(b,w,h,t,run.course.scene,map,saver);
  if(!map) {
    for (const i of lanes) {
      const bias=run.target===i;
      b.sprite(a.night,w*.48,h*laneY(i),w*2.15,h*.275,0,bias?.25:.12);
      b.sprite(a.mint,w*.48,h*laneY(i),w*2.1,bias?6:3,0,bias?.48:.25);
    }
    gates(b,run,w,h,t,x,step,saver);
  }
  // Two separate speed ribbons converge at the board. Small particles
  // follow, rather than being attached to the painted hair or cloak.
  const stream=riding*(map?1.4:1.15);
  for(let i=0;i<3;i++) {
    const a0=(tilt*.83)+.034*Math.sin(t*3+i*2);
    b.sprite(a.ribbon,x-stream*.55,feet-stream*.49*a0+i*3,stream,riding*(i?.12:.18),a0,.89-i*.19);
  }
  b.sprite(a.mint,x,feet,riding*.92,riding*.19,tilt,.94);
  b.sprite(a.night,x,y,riding*.87,riding*.91,0,map?.38:.56);
  const sheet=quiet?0:Math.floor(t*9)%4;
  b.sprite(a.rider[sheet],x,y,riding,undefined,tilt);
  const foxSize=riding*(map?.278:.294);
  const fx=x-riding*.301, fy=y+riding*.042+(quiet?0:Math.sin(t*3.35)*riding*.05);
  b.sprite(a.gold,fx,fy,foxSize*1.28,undefined,0,.49);
  b.sprite(a.fox[quiet?3:Math.floor(t*12)%8],fx,fy,foxSize,undefined,tilt*.62);
  if(!map && run.tally.ward) {
    const d=riding*.84;
    b.sprite(a.ward,x,y,d,undefined,t*.61,.86);
    b.sprite(a.jade,x+riding*.263,y-riding*.219,riding*.215);
  }
  if(page==="flying" && !quiet) impact(b,run,w,h,x,step ? since : undefined);
  if(!quiet) {
    const speed=map?.16:.37;
    for(let i=0;i<(saver?7:16);i++){
      const p=wave(t*speed*(1+seed(i))+i*.28);
      const r=(.04+.13*seed(i*1.43))*unit;
      const py=(i%2?.82:.155)*h+Math.sin(i*8)*h*.055;
      b.sprite(a.ribbon,(1-p)*(w+r)-r*.5,py,r,4,0,.25+.2*seed(i));
    }
  }
  b.flush();
}
