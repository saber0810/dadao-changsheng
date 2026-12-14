import { RenderControls } from "./Graphics";
import { useState } from "react";
import { Check, ChevronRight, Download, History, ScrollText, Upload } from "lucide-react";
import { HeroSprite, ItemIcon, ink } from "./ArtAssets";
import { deriveLootPresentation, compareEquipment, equipmentDeltaEntries } from "./cultivationPresentation";
import { getRealmName } from "./engine";
import type { useMotion, useSound } from "./feedback";
import { number } from "./GameControls";
import { Backdrop, Location, type WorldProps } from "./World";
import type { GameItem, GameUIProps } from "./types";

const filters = ["全部", "法器", "丹藥", "靈物"] as const;
const names = { weapon:"兵器", armor:"護具", accessory:"佩飾", pill:"丹藥", material:"靈物" };
const matches = (item: GameItem, index: number) =>
  index === 0 || (index === 1 ? !["pill","material"].includes(item.kind) : names[item.kind] === filters[index]);

/** Group equivalent spare gear visually, retaining a real item id for every action. */
export function Inventory({ctx, initial}: {ctx: WorldProps; initial?: string}) {
  const {state, now, still, act, go} = ctx;
  const fx = deriveLootPresentation(state, now);
  const [filter, setFilter] = useState(0);
  const [chosen, setChosen] = useState(initial || fx.recentDrop?.item?.id || "");
  const inventory = state.inventory;
  const groups = new Map<string, {item: GameItem; count: number}>();
  for (const item of inventory) {
    if (!matches(item, filter) || item.quantity < 1) continue;
    const key = item.name + (item.equipped ? "-on" : "-off");
    const group = groups.get(key);
    if (!group) groups.set(key, {item, count: item.quantity});
    else {
      group.count += item.quantity;
      if (chosen === item.id || fx.recentDrop?.item?.id === item.id) group.item = item;
    }
  }
  const packed = [...groups.values()];
  const active = packed.find(entry => entry.item.id === chosen)?.item ?? packed[0]?.item;
  const gear = active && matches(active, 1);
  const current = gear && inventory.find(i => i.equipped && i.kind === active.kind);
  const deltas = gear && active && !active.equipped ? equipmentDeltaEntries(compareEquipment(active, current || undefined)) : [];
  const healing = active?.name === "回春丹" && state.hp >= state.maxHp;
  const labels = {attack:"攻擊", defense:"防禦", maxHp:"氣血"};
  const pick = (item: GameItem) => { setChosen(item.id); ctx.play("tap"); };
  const lastUse = state.log.find(e => e.text.startsWith("服下") && now >= e.time && now - e.time < 3500);
  return <>
    <section className="stage still-life wardrobe" aria-label="隨身裝備">
      <Backdrop art="cultivation"/>
      <Location name="藏寶閣" seal="器"/>
      <div className="wardrobe-actor"><HeroSprite still={still}/></div>
      <div className="worn-gear">
        {inventory.filter(i => i.equipped).map(item => <button type="button" onClick={() => {setFilter(1);pick(item);}}
          key={item.id}><ItemIcon name={item.name}/><span>{item.name}</span></button>)}
      </div>
      <div className="stage-caption">攻擊 {state.attack}<i/>防禦 {state.defense}<i/>氣血 {Math.ceil(state.hp)}/{state.maxHp}</div>
    </section>
    <section className="folio pack"><div className="folio-core">
      <div className="folio-head">
        <h1>行囊</h1><span className="fox-next">修為 {number(state.cultivation)}</span>
      </div>
      <div className="filters" role="group" aria-label="物品種類">
        {filters.map((label, i) => <button key={label} type="button" data-testid={`inventory-filter-${i}`}
          aria-pressed={i===filter} onClick={() => {setFilter(i);setChosen("");}}>
          {label}<small>{inventory.filter(it => matches(it, i)).reduce((n,it) => n + it.quantity, 0)}</small></button>)}
      </div>
      {active ? <>
        <div className="item-grid">
          {packed.map(({item, count}) => <button type="button" key={item.id} data-rarity={item.rarity}
            aria-pressed={item.id === active.id} aria-label={`${item.name}，${item.equipped ? "已裝備" : count + " 件"}`}
            onClick={() => pick(item)} data-testid={`item-${item.id}`}>
            <ItemIcon name={item.name}/>
            {item.equipped && <Check size={15} className="worn"/>}{count > 1 && <b>×{count}</b>}
          </button>)}
        </div>
        <div className="item-card" key={active.id}>
          <div className="item-heading"><ItemIcon name={active.name}/>
            <h2>{active.name}<small>{active.rarity} · {names[active.kind]}</small></h2>
            {gear ? <button type="button" className="primary small" disabled={active.equipped}
              data-testid={`button-equip-${active.id}`} onClick={() => act({type:"inventory.equip",itemId:active.id})}>
              {active.equipped ? "已裝備" : "裝備"}</button> :
             active.kind === "pill" ? <button type="button" className="primary small" data-testid={`button-use-${active.id}`}
              onClick={() => act({type:"inventory.use",itemId:active.id})} disabled={healing}>{healing ? "已滿血" : "服用"}</button>
             : <button type="button" className="primary small" onClick={() => go("companion")}>見阿璃</button>}
          </div>
          <p>{active.description}</p>
          {gear && <div className="stat-row">
            {(["attack","defense","maxHp"] as const).map(k =>
              <span key={k}>{labels[k]} <b>+{active[k] ?? 0}</b></span>)}
          </div>}
          {deltas.length > 0 && <div className="compare">
            <small>相較{current ? current.name : "空欄位"}</small>
            <div className="stat-row">{deltas.map(d => <span key={d.key} className={d.tone} data-delta={d.key}>
              {labels[d.key]} <b>{d.value > 0 ? "+" : ""}{d.value}</b>
            </span>)}</div>
          </div>}
        </div>
      </> : <p className="empty">此處尚無物品。去歷練或遊歷尋找機緣。</p>}
      <div className="receipt" role="status">
        {lastUse ? lastUse.text : fx.recentlyEquipped ? <span data-testid="equip-banner">已裝備「{fx.recentlyEquipped}」</span> :
         fx.recentDrop ? <span data-testid="drop-banner">新得{fx.recentDrop.rarity} · {fx.recentDrop.name}</span> : "點選物品查看用途與屬性。"}
      </div>
      <button className="next-step" type="button" onClick={() => go("battle")}>
        <span>山門歷練</span><b>第 {state.stage + 1} 階</b><ChevronRight size={16}/></button>
    </div></section>
  </>;
}

export function Archive({ctx, motion, sound, onExport, localSaveFailed, review}: {
  ctx: WorldProps; motion: ReturnType<typeof useMotion>; sound: ReturnType<typeof useSound>;
  onExport: GameUIProps["onExport"]; localSaveFailed?: boolean; review: () => void;
}) {
  const {state, open} = ctx;
  const stamp = new Intl.DateTimeFormat("zh-TW",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  return <>
    <section className="stage still-life sanctuary">
      <Backdrop art="stone-wall"/><Location name="藏經閣" seal="記"/>
      <div className="memory">
        <img alt="大道長生" src={ink("ink-title")}/>
        <p>{state.name} · {getRealmName(state.realmIndex)}</p>
      </div>
    </section>
    <section className="folio archive"><div className="folio-core">
      <div className="folio-head"><h1>典藏</h1>
        <button type="button" onClick={() => open("records")} className="text-link"><ScrollText size={16}/>修行手札</button>
      </div>
      <div className={`save-status ${localSaveFailed ? "problem" : ""}`} data-testid="save-status">
        {localSaveFailed ? "本機儲存失敗，請先匯出備份。" :
          <><Check size={16}/>本機自動儲存 · {stamp.format(state.lastSeenAt)}</>}
      </div>
      <p>進度保存在這個瀏覽器。換裝置、清除資料或結束無痕瀏覽前，請先備份。</p>
      <div className="dual-actions">
        <button className="primary" onClick={() => onExport()} data-testid="button-export">
          <Download size={17}/>匯出備份</button>
        <button className="outline" onClick={() => open("restore")} data-testid="button-import">
          <Upload size={17}/>還原進度</button>
      </div>
      <button type="button" className="row-link" onClick={() => onExport(true)} data-testid="button-text-export">
        複製完整備份文字<ChevronRight size={17}/></button>
      <h2 className="subheading">遊戲偏好</h2>
      <button className="switch" type="button" role="switch" disabled={sound.unavailable} aria-checked={sound.enabled} onClick={sound.toggle}>
        <span>遊戲音效</span><em>{sound.unavailable ? "裝置不支援" : sound.enabled ? "開啟" : "關閉"}</em><i/></button>
      <button className="switch" type="button" role="switch" data-testid="toggle-still" disabled={motion.system}
        aria-checked={motion.system || motion.quiet} onClick={motion.toggle}>
        <span>減少動態效果</span><em>{motion.system ? "依系統設定" : motion.quiet ? "開啟" : "關閉"}</em><i/></button>
      <RenderControls still={motion.system || motion.quiet}/>
      <button type="button" className="row-link" onClick={review} data-testid="button-review-title">
        <span><History size={16}/>回看開場</span><ChevronRight size={17}/></button>
      <div className="credit">大道長生 · 星渡雲海 · 0.3.0</div>
    </div></section>
  </>;
}
