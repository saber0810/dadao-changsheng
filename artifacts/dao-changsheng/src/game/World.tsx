import { useEffect, useRef } from "react";
import { ArrowRight, Check, ChevronRight, Heart, PawPrint, TriangleAlert } from "lucide-react";
import { FoxSprite, HeroSprite, ItemIcon, ink, sceneUrl } from "./ArtAssets";
import { deriveAdventurePresentation } from "./adventurePresentation";
import { deriveCompanionPresentation } from "./companionPresentation";
import { deriveCultivationPresentation } from "./cultivationPresentation";
import { MAX_REALM_INDEX, getBreakthroughRequirement, getRealmName } from "./engine";
import { duration, Meter, number } from "./GameControls";
import { totalMedals, courses } from "./starChart";
import { InkEffects } from "./InkEffects";
import type { Cue } from "./feedback";
import type { GameAction, GameState, GameView } from "./types";

export type Sheet = "records" | "journey" | "restore" | "travel" | "beasts" | "crossing" | null;
export interface WorldProps {
  state: GameState;
  now: number;
  still: boolean;
  act: (action: GameAction) => void;
  go: (view: GameView, itemId?: string) => void;
  open: (sheet: Sheet) => void;
  play: (cue: Cue) => void;
}

export function Backdrop({art}: {art: string}) {
  return <div className="backdrop" aria-hidden="true">
    <img key={art} src={sceneUrl(art)} alt="" draggable={false} fetchPriority="high"/>
    <span className="drift" />
  </div>;
}

export function Location({name, seal}: {name: string; seal: string}) {
  return <div className="location"><b>{name}</b><span className="red-seal">{seal}</span></div>;
}

export function Cultivation({ctx}: {ctx: WorldProps}) {
  const {state, now, still, act, open, go, play} = ctx;
  const data = deriveCultivationPresentation(state, now);
  const major = data.phase === "breakthrough-major";
  const success = data.phase === "breakthrough-success" || major;
  const last = useRef(data.eventId);
  const max = state.realmIndex >= MAX_REALM_INDEX;
  const cost = getBreakthroughRequirement(state.realmIndex);
  const seconds = Math.ceil(Math.max(0, cost.cultivation - state.cultivation) / data.trainingRate);
  const enoughQi = state.cultivation >= cost.cultivation;
  const pill = state.inventory.find(i => i.name === "凝氣丹" && i.quantity);
  const resting = !state.training;
  useEffect(() => {
    if (success && last.current !== data.eventId) play("ascend");
    last.current = data.eventId;
  }, [success, play, data.eventId]);
  return <>
    <section className={`stage retreat ${success ? "attained" : ""} ${major ? "major" : ""}`}
      data-testid="cultivation-scene" data-phase={data.phase} aria-label="雲岫靜修">
      <Backdrop art={success ? "breakthrough" : "retreat"}/>
      <Location name={success ? "天門初開" : "雲岫峰"} seal="修"/>
      <div className="retreat-cast">
        <div className={`monk ${resting || success ? "standing" : "seated"}`} key={success ? data.eventId : String(resting)}>
          {resting || success
            ? <HeroSprite still={still} pose={success ? "victory" : "idle"} duration={success ? 1590 : undefined}/>
            : <img className="meditate" src={ink("lotus")} alt="閉目吐納" draggable={false}/>}
        </div>
        {!success && <button type="button" className="familiar" aria-label="去看靈狐阿璃"
          onClick={() => go("companion")}><FoxSprite level={state.companion.level} still={still}/></button>}
      </div>
      {!still && <InkEffects key={success ? data.eventId : data.phase} weather={success ? "ascend" : resting ? "mist" : "gather"}/>}
      {success && <div key={data.eventId} className="proclamation" data-testid="status-breakthrough" role="status">
        <small>{major ? "大境界突破" : "突破成功"}</small>
        <b>{getRealmName(state.realmIndex)}</b><span>氣血已回滿</span>
      </div>}
      <div className="stage-caption">
        <span className="live-light"/>{resting ? state.hp < state.maxHp ? "調息回血" : "調息中" : "吐納中"}
        <i/>{resting ? "氣血 " + number(state.hp) + " / " + state.maxHp : "每秒 +" + data.trainingRate.toFixed(2) + " 修為"}
      </div>
    </section>
    <section className="folio" aria-label="修行進度">
      <div className="folio-core">
        <div className="folio-head">
          <div><small className="eyebrow">{state.spiritRoot} · {state.path}</small>
            <h1>{getRealmName(state.realmIndex)}{!max && <><ArrowRight size={18}/><em>{data.nextRealmName}</em></>}</h1></div>
          <button className="text-link" onClick={() => open("journey")}>境界譜<ChevronRight size={16}/></button>
        </div>
        <Meter label={max ? "累積修為" : "修為"} value={state.cultivation} max={max ? Math.max(1, Math.floor(state.cultivation)) : cost.cultivation} />
        <div className="guide" data-testid={data.canBreakthrough ? "breakthrough-ready" : "breakthrough-blocked"}>
          {max ? "已臻飛昇。山外有山，且與阿璃同行。" :
           data.canBreakthrough ? <><Check size={16}/>{cost.stones ? `消耗 ${cost.stones} 靈石` : "修為已滿"}，突破後回滿氣血</> :
           enoughQi ? `尚缺 ${number(data.missingStones)} 靈石，可在歷練中取得。` :
           resting ? "調息時暫停累積修為，恢復吐納即可繼續。" :
           `再修行約 ${duration(seconds)}${cost.stones ? "，叩關需 " + number(cost.stones) + " 靈石" : "，即可突破"}`}
        </div>
        <div className="dual-actions">
          <button className="outline" onClick={() => act({type:"training.toggle"})} data-testid="button-toggle-training">
            {resting ? "恢復吐納" : "暫歇調息"}</button>
          <button className="primary" data-testid="button-breakthrough" disabled={!data.canBreakthrough}
            onClick={() => act({type:"breakthrough"})}>{max ? "已飛昇" : data.nextIsMajor ? "叩關破境" : "突破境界"}</button>
        </div>
        {state.battle || state.autoBattle || (enoughQi && data.missingStones > 0) || data.canBreakthrough || !pill || max ?
          <button type="button" className="next-step" onClick={() => go("battle")}>
            <span>{state.battle ? (state.autoBattle ? "迎戰中" : "待迎戰") : "山門歷練"}</span>
            <b>{state.battle?.name ?? `第 ${state.stage + 1} 階 · ${state.stage === 0 ? "初試身手" : "挑戰妖獸"}`}</b>
            <ChevronRight size={16}/>
          </button> :
          <button className="next-step" onClick={() => go("inventory", pill.id)}>
            <ItemIcon name="凝氣丹"/><b>凝氣丹 × {pill.quantity}</b><span>服用可得 45 修為</span><ChevronRight size={16}/>
          </button>}
      </div>
    </section>
  </>;
}

const destinations: Record<string,string> = {
  靈泉悟道: "spirit-spring", 石壁遺藏: "stone-wall", 林間靈果: "forest", 妖獸突襲: "monster-encounter",
};
export function Adventure({ctx}: {ctx: WorldProps}) {
  const {state, now, still, act, open, go} = ctx;
  const fx = deriveAdventurePresentation(state, now);
  const place = fx.latest?.title ?? "山門小徑";
  const meeting = fx.latest?.category === "enemy";
  const scene = destinations[place] ?? "forest";
  const medals = totalMedals(state.starBook);
  return <>
    <section className="stage roaming" data-testid="adventure-scene" data-event={place} aria-label={place}>
      <Backdrop art={scene}/>
      <Location name={place} seal={fx.latest?.seal || "遊"}/>
      <div className="travellers" key={fx.eventId}>
        <div className="traveller"><HeroSprite still={still}/></div>
        <div className="familiar"><FoxSprite level={state.companion.level} still={still}/></div>
      </div>
      {!still && <InkEffects weather={fx.justHappened && !meeting ? "treasure" : "mist"} key={fx.eventId}/>}
      {fx.latest?.rewardLabel && !meeting && <div className="stage-caption reward" key={fx.eventId}>
        {place === "林間靈果" && <ItemIcon name="靈果"/>}{fx.latest.rewardLabel}</div>}
    </section>
    <section className="folio roam-folio"><div className="folio-core">
      <div className="folio-head">
        <div><small className="eyebrow">山海遊歷 · {fx.latest?.categoryLabel ?? "啟程"}</small><h1>{place}</h1></div>
        <button className="text-link" onClick={() => open("travel")}>遊記<ChevronRight size={16}/></button>
      </div>
      <p className="story" data-testid="adventure-result" role="status">{state.adventure.lastResult}</p>
      {fx.blockedByBattle ? <p className="guide"><TriangleAlert size={16}/>先完成眼前的戰鬥，才能再出發。</p>
        : <p className="guide">{fx.cooldownRemainingSec ? "山路漸平，可在等待中繼續修行。" : "每 30 秒可探索一次，途中可能遇敵。"}</p>}
      {fx.blockedByBattle ? <button className="primary" onClick={() => go("battle")}>前往迎戰</button> :
        <button className="primary filling" onClick={() => act({type:"adventure.explore"})}
          disabled={!fx.canExplore} data-testid="button-explore">
          {!fx.canExplore && <i style={{width: `${fx.cooldownElapsedPct}%`}}/>}
          <span>{fx.canExplore ? fx.latest ? "繼續遊歷" : "出發探索" : `再等 ${fx.cooldownRemainingSec} 秒`}</span>
        </button>}
      <button className="sky-gate" type="button" onClick={() => {ctx.play("open");open("crossing");}}
        data-testid="button-star-flight">
        <span>御劍星渡<small>{medals ? `星印 ${medals} / ${courses.length*3}` : "穿雲集星"}</small></span>
        <b>啟程</b>
      </button>
    </div></section>
  </>;
}

export function Companion({ctx}: {ctx: WorldProps}) {
  const {state, now, still, act, go} = ctx;
  const fx = deriveCompanionPresentation(state, now);
  const fruit = state.inventory.find(i => i.name === "靈果")?.quantity ?? 0;
  const max = fx.affection >= 100;
  const locked = !fx.canInteract;
  const pet = () => act({type:"fox.pet"});
  return <>
    <section className="stage fox-sanctuary" data-testid="fox-sanctuary" aria-label="靈狐阿璃">
      <Backdrop art="retreat"/><Location name="靈犀台" seal="契"/>
      <button className="fox-focus" onClick={pet} aria-label="輕撫阿璃" disabled={locked}>
        <FoxSprite key={fx.eventId} level={fx.level} reaction={fx.reaction} still={still}/>
      </button>
      {!still && <InkEffects key={fx.eventId} weather={fx.reaction ? "pet" : "mist"}/>}
      <div className="stage-caption" data-testid="fox-growth">
        <Heart size={15}/>{fx.tierLabel}<i/>{fx.tailCount} 尾 · 第 {fx.level} 階</div>
    </section>
    <section className="folio"><div className="folio-core">
      <div className="folio-head">
        <div><small className="eyebrow">同行靈狐</small><h1>{state.companion.name}</h1></div>
        <span className="fox-next">{max ? "情誼圓滿" : `再 ${fx.affectionToNext} 點升階`}</span>
      </div>
      <Meter label="親密" value={fx.affection} max={100} tone="rose"/>
      <p className="guide" data-testid={fx.reaction ? "fox-reaction" : undefined} role="status">
        {fx.reactionText || (max ? "阿璃與你形影相隨。仍可輕撫牠。" : fruit ? "阿璃豎起耳朵，等你伸手。" : "山間遊歷有機會採到靈果。")}</p>
      <div className="fox-actions">
        <button className="primary" onClick={pet} disabled={locked} data-testid="button-pet-fox">
          <PawPrint size={19}/><b>輕撫</b><small>{max ? "不消耗" : "親密 +3"}</small></button>
        <button className="outline" onClick={() => act({type:"fox.feed"})} disabled={max || locked || fruit < 1}
          data-testid="button-feed-fox"><ItemIcon name="靈果"/><b>餵食</b><small>1 靈果 · +10</small></button>
        <button className="outline" onClick={() => act({type:"fox.gift"})} disabled={max || locked || state.stones < 15}
          data-testid="button-gift-fox"><ItemIcon name="靈石"/><b>贈禮</b><small>15 靈石 · +12</small></button>
      </div>
      <button type="button" className="next-step" onClick={() => go("adventure")}>
        <span>靈果 × {fruit}</span><b>{locked ? `歇息 ${fx.interactionCooldownSec} 秒` :
          state.stones < 15 && !max ? "靈石不足，去遊歷" : "遊歷尋果"}</b><ChevronRight size={16}/>
      </button>
    </div></section>
  </>;
}
