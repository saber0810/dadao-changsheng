import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Crossing } from "./flightClock";
import { Graphics, runFrames } from "./Graphics";
import { buildAtlas } from "./skyAtlas";
import { createBatch, type SkyBatch } from "./skyBatch";
import { paintFlight, type FlightPage } from "./paintFlight";

export function Sky(props:{
  run:Crossing; page:FlightPage; step:boolean; quiet:boolean;
  tick:(now:number)=>void; paused:()=>void; load:(state:"ready"|"error")=>void;
}) {
  const root=useRef<HTMLDivElement>(null);
  const [batch,assign]=useState<SkyBatch|null>(null);
  const [software,fallback]=useState(false);
  const live=useRef(props);
  const graphics=useContext(Graphics)!;
  const {page,quiet,step,run}=props;
  const frozen = quiet || page==="paused" || page==="result";
  const stillKey = frozen ? run.course.id+run.tally.path : "";
  useLayoutEffect(()=>{live.current=props;});
  useEffect(()=>{
    let expired=false;
    let current:SkyBatch | undefined;
    const lost=(e:Event)=>{
      e.preventDefault();
      live.current.paused();
      assign(null);
      fallback(true);
    };
    void buildAtlas().then(sheet=>{
      if(expired || !root.current)return;
      current=createBatch(sheet,software);
      const {canvas,backend}=current;
      canvas.dataset.backend=backend;
      canvas.addEventListener("webglcontextlost",lost);
      root.current.replaceChildren(canvas);
      assign(current);
      live.current.load("ready");
    }).catch(()=>{
      if(!expired)live.current.load("error");
    });
    return () => {
      expired=true;
      if(current){
        current.canvas.removeEventListener("webglcontextlost",lost);
        current.canvas.remove();
        current.dispose();
      }
    };
  },[software]);

  useLayoutEffect(()=>{
    if(!batch)return;
    const start=performance.now();
    let crossedAt=-Infinity, gateIndex=live.current.run.tally.path.length;
    return runFrames(batch.canvas,graphics,(now,w,h)=>{
      const p=live.current;
      if(p.page==="flying" && !p.step) p.tick(now);
      // A frame callback's timestamp can precede the effect that installed it.
      const t=p.page==="map" || step ? Math.max(0,now-start)/1000 : p.run.elapsed/1000;
      if(gateIndex!==p.run.tally.path.length) {
        crossedAt=now;
        gateIndex=p.run.tally.path.length;
      }
      paintFlight(batch,p.run,w,h,t,p.page,step,graphics.mode==="saver",quiet,now-crossedAt);
    },()=>{},frozen);
  },[batch,graphics,page,quiet,step,frozen,stillKey]);
  return <div ref={root} className="sky-canvas" aria-hidden="true"/>;
}
