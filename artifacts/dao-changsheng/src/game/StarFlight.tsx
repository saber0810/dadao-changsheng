import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Heart, Pause, RotateCcw, Star } from "lucide-react";
import { advanceTo, complete, laneFromHeight, startRun, steer, stepChoice } from "./flightClock";
import { courses, credit, hasFire, laneNames, lanes, rating, targets, unlocked, type Lane, type Outcome } from "./starChart";
import { StarMap, Stars, HowToFly } from "./StarMap";
import { Sky } from "./Sky";
import { skyURL } from "./skyAtlas";
import { type FlightPage } from "./paintFlight";
import { number, SoundButton } from "./GameControls";
import type { useSound } from "./feedback";
import type { GameState, GameUIProps } from "./types";
import "./StarFlight.css";

const landing:Record<Outcome,string> = {
  heal:"青玉 · 心火 +1",full:"心火已滿",star:"拾得星芒",ward:"阿璃護佑",blocked:"護符擋下劫火",miss:"星芒掠過",hit:"心火 −1",
};
const pageNames = ["青崖初渡","萬燈引路","白龍歸星","鯤躍九霄"];

export default function StarFlight({state,act,close,sound,quiet,blocked}:{
  state:GameState; act:GameUIProps["onAction"]; close:()=>void;
  sound:ReturnType<typeof useSound>; quiet:boolean; blocked:boolean;
}){
  const [index,select]=useState(()=> {
    const upcoming=courses.findIndex(c=>!state.starBook?.[c.id]);
    return upcoming<0?0:upcoming;
  });
  const [page,setPage]=useState<FlightPage>("map");
  const [help,showHelp]=useState(false);
  const [calm,toggle]=useState(quiet);
  const [status,loading]=useState<"loading"|"ready"|"error">("loading");
  const [attempt,retry]=useState(0);
  const [receipt,saveReceipt]=useState<{stones:number;cultivation:number;best:boolean;full:boolean}|null>(null);
  const [,refresh]=useState(0);
  const redraw=()=>refresh(n=>n+1);
  const display=useRef<HTMLElement>(null);
  const live=useRef(false);
  const session=useRef(startRun(courses[index]));
  const clock=useRef(0);
  const step=calm||quiet;
  const course=courses[index];
  const run=session.current;
  const t=run.tally;
  const gate=course.gates[t.path.length];
  const medals=rating(course,t);
  const paused=page==="paused";
  const map=page==="map";
  const goal=targets(course)[0];
  const last=index===courses.length-1;

  function changeCourse(n:number){
    if(!unlocked(state.starBook,n))return;
    live.current=false;
    session.current=startRun(courses[n]);
    select(n);
    saveReceipt(null);
    setPage("map");
    sound.play("tap");
  }
  function launch(){
    if(status!=="ready" || !unlocked(state.starBook,index))return;
    session.current=startRun(course);
    clock.current=performance.now();
    live.current=true;
    saveReceipt(null);
    setPage("flying");
    sound.play("open");
  }
  function pause(){
    if(!live.current)return;
    live.current=false;
    setPage("paused");
  }
  function resume(){
    if(blocked || status!=="ready")return;
    live.current=true;
    clock.current=performance.now()+600;
    setPage("flying");
  }
  function resolveGate(){
    const r=session.current;
    if(complete(r)) {
      live.current=false;
      const result=credit(state.starBook,index,r.tally.path);
      const paid=result?.best ? act({type:"star.finish",course:index,path:r.tally.path}) : null;
      saveReceipt(result && {
        best:result.best, full:!!paid && result.stones>0 && !paid.stones && !paid.cultivation,
        stones:paid?.stones ?? 0, cultivation:paid?.cultivation ?? 0,
      });
      sound.play(result?"finish":"burn");
      setPage("result");
    } else {
      if (r.last!=="miss") sound.play(r.last==="hit"?"burn":r.last==="star"?"spark":"guard");
      redraw();
    }
  }
  function tick(now:number){
    if(!live.current || step || now<=clock.current)return;
    const delta=now-clock.current;
    // A suspended browser must return to a player-controlled resume point.
    if(delta>450 || document.hidden || blocked){pause();return;}
    clock.current=now;
    const r=session.current;
    const first=r.tally.path.length;
    advanceTo(r,r.elapsed+delta);
    if(first!==r.tally.path.length)resolveGate();
  }
  function fly(lane:Lane) {
    if(!live.current || blocked)return;
    const r=session.current;
    if(step){
      stepChoice(r,lane);
      resolveGate();
    } else {
      tick(performance.now());
      if(!live.current || r.target===lane)return;
      steer(r,lane);
      redraw();
    }
  }
  function touch(e:PointerEvent<HTMLDivElement>) {
    if(!e.isPrimary || e.button>0 || step || !live.current)return;
    if(e.type==="pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const box=display.current?.getBoundingClientRect();
    if(box)fly(laneFromHeight((e.clientY-box.top)/box.height));
  }

  useEffect(()=>{
    const leave=()=>{if(document.hidden)pause()};
    document.addEventListener("visibilitychange",leave);
    window.addEventListener("pagehide",pause);
    window.addEventListener("dao-pause",pause);
    window.addEventListener("blur",pause);
    return ()=>{
      document.removeEventListener("visibilitychange",leave);
      window.removeEventListener("pagehide",pause);
      window.removeEventListener("dao-pause",pause);
      window.removeEventListener("blur",pause);
    };
  },[]);
  useLayoutEffect(()=>{
    if(blocked)pause();
    if(quiet && !calm) { pause();toggle(true); }
  },[blocked,quiet,calm]);
  useLayoutEffect(()=>{
    if (!blocked) display.current?.focus({preventScroll:true});
  },[page,blocked]);
  useEffect(()=>{
    function keyboard(e:KeyboardEvent) {
      if(blocked || help || e.metaKey || e.ctrlKey || e.altKey)return;
      const key=e.key.toLowerCase();
      if(e.repeat && step)return;
      if(key==="escape"){
        e.preventDefault();
        if(map)close(); else if(paused)resume(); else if(page==="result")changeCourse(index); else pause();
        return;
      }
      if(!live.current)return;
      if(key==="p"){pause();return;}
      let lane:Lane;
      if(key==="arrowup" || key==="w")lane=Math.max(0,session.current.target-1) as Lane;
      else if(key==="arrowdown"||key==="s")lane=Math.min(2,session.current.target+1) as Lane;
      else if(key==="1"||key==="2"||key==="3")lane=Number(key)-1 as Lane;
      else return;
      e.preventDefault();
      if(!e.repeat)fly(lane);
    }
    window.addEventListener("keydown",keyboard);
    return ()=>window.removeEventListener("keydown",keyboard);
  });

  return <section className="crossing" ref={display} tabIndex={-1} aria-label="御劍星渡"
    data-testid="star-flight" data-scene={course.scene} data-page={page} data-step={step || undefined}>
    <div className="sky-far" key={course.id}><img src={skyURL(course.scene)} alt="" fetchPriority="high"/></div>
    <Sky key={attempt} run={run} page={page} step={step} quiet={quiet} tick={tick} paused={pause} load={loading}/>
    {status==="error" ? <div className="sky-veil"><section className="sky-card" role="alert">
      <h2>雲路未開</h2><p>畫面載入未完成，進度仍保留。</p>
      <button className="sky-primary" onClick={()=>{loading("loading");retry(n=>n+1);}}>重新載入</button>
      <button className="sky-secondary" onClick={close}>返回遊歷</button></section></div> :
    map ? <StarMap book={state.starBook} index={index} select={changeCourse} sound={sound}
      step={step} quiet={quiet} toggle={()=>toggle(!step)} start={launch} ready={status==="ready"}
      exit={close} help={()=>showHelp(true)}/> : page==="flying" ? <>
      <div className="sky-touch" onPointerDown={touch} onPointerMove={touch} aria-hidden="true"/>
      <div className="flight-hud">
        <header className="sky-header">
          <div className="flight-name"><b>{course.name}</b><small>{t.path.length} / {course.gates.length}</small></div>
          <div className="life" role="img" aria-label={"心火剩餘 "+t.life+(t.ward?"，阿璃護符生效":"")} data-testid="flight-life">
            {lanes.map(i=><Heart key={i} size={18} fill={i<t.life?"currentColor":"none"}/>)}
            <span className="ward-icon" aria-hidden="true" data-ready={t.ward}/></div>
          <SoundButton sound={sound}/>
          <button className="icon-button" data-testid="flight-pause" onClick={pause} aria-label="暫停星渡"><Pause fill="currentColor"/></button>
        </header>
        <div className="sky-progress" role="progressbar" aria-label="航程" aria-valuemin={0}
          aria-valuemax={course.gates.length} aria-valuenow={t.path.length}>
          <i style={{transform:`scaleX(${t.path.length/course.gates.length})`}}/>
        </div>
        <div className="flight-score">
          <b data-testid="flight-collected"><Star size={17} fill="currentColor"/>{t.lights}
            <small>{t.lights>=goal?"已達標":"目標 "+goal}</small></b>
          <span data-testid="flight-points">{number(t.points)} 分</span>
        </div>
      </div>
      {run.last && <div key={t.path.length} data-outcome={run.last} className="sky-combo">
        {run.last==="star" && t.combo>=2 ? `連收 ${t.combo} 顆` : landing[run.last]}
      </div>}
      <div className="sky-pilot">
        <p aria-live={step?"polite":"off"} data-testid="flight-cue">{step && gate ?
          `金星在${laneNames[gate.star]}${gate.jade!==undefined?" · 青玉在"+laneNames[gate.jade]:""}${gate.fire?" · 劫火在"+lanes.filter(i=>hasFire(gate,i)).map(l=>laneNames[l]).join("、"):""}` :
          course.scene==="whale" && (t.path.length < 3 || gate?.jade!==undefined) ?
            (t.life<3 ? "青玉可補 1 點心火，金星可留住連收" : "心火已滿，跟著金星飛") :
          t.ward ? "阿璃的護符可擋一次劫火" :
          t.path.length<3 ? "上下滑動或選擇風道，跟著金星飛" : "連收 5 顆星芒，阿璃就會護佑你"}</p>
        <div role="group" aria-label={step?"選擇下一步":"選擇風道"}>
          {lanes.map(i=><button type="button" key={i}
            onPointerDown={e=>{if(!step && e.isPrimary && e.button===0)fly(i)}}
            onClick={e=>{if(step || e.detail===0)fly(i)}} aria-pressed={run.target===i}
            data-testid={"lane-"+i}><kbd>{i+1}</kbd>{laneNames[i]}層</button>)}
        </div>
      </div>
    </> : <div className="sky-veil">
      <section className="sky-card" data-testid={"flight-"+page}>
        <div className="sky-card-seal"><span/>{course.name}<span/></div>
        {paused ? <>
          <h2>暫歇雲間</h2>
          <p>已收集 {t.lights} 顆星芒，還有 {course.gates.length-t.path.length} 道。</p>
          <button className="sky-primary" data-testid="flight-resume" onClick={resume}>繼續飛行</button>
          <button className="sky-secondary" data-testid="flight-restart" onClick={launch}><RotateCcw size={17}/>重新挑戰</button>
        </> : <>
          <h2>{medals ? pageNames[index] : t.life===0 ? "心火暫熄" : "惜別星河"}</h2>
          <Stars value={medals} large/>
          <p>{medals ? course.end : t.life===0 ? "阿璃帶你回到了雲端。下次記得躲開紅色劫火。" :
            `再收集 ${goal-t.lights} 顆星芒就能過關。試試靜心模式，慢慢選路。`}</p>
          <div className="sky-totals">
            <span><b>{t.lights}</b>星芒</span><span><b>{number(t.points)}</b>得分</span>
            <span><b>{t.longest}</b>最高連收</span>
          </div>
          <div className="sky-prize" role="status" data-testid="flight-award">
            {receipt?.full ? "已記錄星印，修為和靈石已滿" :
              receipt && (receipt.stones || receipt.cultivation) ? `修為 +${receipt.cultivation}　靈石 +${receipt.stones}` :
              receipt?.best ? "刷新最高分" : medals ? "已領過此星級獎勵" : "可自由重試，修行資源不扣減"}
          </div>
          {!!medals && !last && <button className="sky-primary" data-testid="flight-next" onClick={()=>changeCourse(index+1)}>
            下一程 · {courses[index+1].name}</button>}
          <button className={medals&&!last?"sky-secondary":"sky-primary"} data-testid="flight-retry" onClick={launch}>
            <RotateCcw size={16}/>再飛一次</button>
        </>}
        <button className="sky-link" data-testid="flight-map" onClick={()=>changeCourse(index)}>
          {paused?"結束本趟，回到航圖":"回到航圖"}</button>
      </section>
    </div>}
    {help && <HowToFly index={index} close={()=>showHelp(false)}/>}
  </section>;
}
