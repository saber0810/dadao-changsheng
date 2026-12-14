import { BookOpen, Check, LockKeyhole, Star, X } from "lucide-react";
import { Modal, SoundButton, number } from "./GameControls";
import { type useSound } from "./feedback";
import { courses, review, targets, totalMedals, unlocked, type StarBook } from "./starChart";
import { skyURL } from "./skyAtlas";

export function Stars({value,large=false}:{value:number;large?:boolean}) {
  return <span className={large ? "route-stars earned" : "route-stars"} aria-label={value+" 星"}>
    {[1,2,3].map(n=><Star key={n} size={large?34:14} aria-hidden="true" fill={n<=value?"currentColor":"none"}
      className={n<=value?"lit":""}/>)}
  </span>;
}

interface MapProps {
  book?:StarBook;
  index:number;
  select:(index:number)=>void;
  sound:ReturnType<typeof useSound>;
  step:boolean;
  quiet:boolean;
  toggle:()=>void;
  ready:boolean;
  start:()=>void;
  exit:()=>void;
  help:()=>void;
}

export function StarMap({book,index,select,sound,step,quiet,toggle,ready,start,exit,help}:MapProps){
  const course=courses[index];
  const record=review(course,book?.[course.id]);
  const marks=totalMedals(book);
  return <>
    <header className="sky-header">
      <button className="sky-return" data-testid="sky-back" onClick={exit}><X size={18}/>回遊歷</button>
      <span className="sky-total"><Star size={16} fill="currentColor"/>
        {marks===courses.length*3 ? "十二星圓滿" : `星印 ${marks} / ${courses.length*3}`}</span>
      <button type="button" className="icon-button" onClick={help} data-testid="sky-help" aria-label="星渡玩法"><BookOpen/></button>
      <SoundButton sound={sound}/>
    </header>
    <div className="sky-heading">
      <h1><img alt="御劍星渡" src={skyURL("star-title")}/></h1>
      <span><i/>山 海 遊 歷<i/></span>
    </div>
    <section className="sky-map" aria-label="星渡航圖">
      <div className="sky-scroll">
        <div className="sky-place">
          <div><span className="sky-order">{["壹","貳","參","肆"][index]}</span>
            <h2>{course.name}</h2></div>
          <small>{record ? `最佳 ${number(record.points)} 分` : course.speed+" · "+course.gates.length+" 道星芒"}</small>
        </div>
        <p className="sky-verse" key={course.id}>{course.verse}</p>
        <div className="sky-tabs" role="group" aria-label="切換航程">
          {courses.map((c,i)=>{
            const locked=!unlocked(book,i);
            const best=review(c,book?.[c.id]);
            return <button key={c.id} className="sky-route" aria-pressed={index===i} data-testid={"route-"+i}
              aria-label={c.name+(locked?"，通過前一關開啟":"，最高 "+(best?.medals??0)+" 星")}
              disabled={locked} onClick={()=>select(i)}>
              <img alt="" src={skyURL(c.scene)}/><b>{c.name}</b>
              {locked?<LockKeyhole size={15} aria-hidden="true"/>:<Stars value={best?.medals??0}/>}
            </button>;
          })}
        </div>
        <div className="sky-mode">
          <button data-testid="flight-step" role="switch" aria-checked={step} onClick={toggle} disabled={quiet}>
            <span className="step-dot">{step && <Check size={16}/>}</span>靜心模式
          </button>
          <span>{step?"逐次選路，時間不限":"上下滑動，避開劫火"}</span>
        </div>
        <button className="sky-primary" type="button" data-testid="flight-start" onClick={start} disabled={!ready}>
          {ready?(step?"靜心啟程":"御劍出發"):"正在集結星光…"}
        </button>
        <p className="sky-condition">{quiet ? "已依減少動態偏好開啟靜心模式" :
          `收集 ${targets(course)[0]} 顆星芒，${index===courses.length-1?"穿過星河":"開啟下一程"}`}</p>
      </div>
    </section>
  </>;
}

export function HowToFly({index,close}:{index:number;close:()=>void}){
  const c=courses[index];
  const [bronze,silver,gold]=targets(c);
  return <Modal name="flight-help" title="御劍星渡" eyebrow={c.name} close={close}>
    <div className="flight-help">
      <p>阿璃會跟著你穿過上、中、下三條風道。點按或上下拖曳來換道，也可按方向鍵或數字鍵 1、2、3。</p>
      <p>金色星芒碰到角色時算收集成功。連收 5 顆，阿璃會給你一枚護符，抵擋下一次劫火。漏接會中斷連段。</p>
      <p>碰到紅色劫火會損失一點心火。保留至少一點飛到終點，收集 {bronze}、{silver}、{gold} 顆星芒，分別可得一、二、三星。</p>
      {c.scene==="whale" && <p>每逢第 6 道，金星旁會出現青玉。取青玉可回復 1 點心火，最多 3 點，不計星芒且會中斷連收。滿血時優先取金星。</p>}
      <p>本關首度通過可獲得 {c.prize*2} 靈石和 {c.prize*6} 修為。每多一星再得 {c.prize} 靈石和 {c.prize*3} 修為。重玩可挑戰高分，失敗不扣資源。</p>
      <p>靜心模式每次只前進一步，等你選好再飛。兩種模式共用紀錄與獎勵。修行與歷練照常進行。</p>
      <button className="primary" onClick={close}>我知道了</button>
    </div>
  </Modal>;
}
