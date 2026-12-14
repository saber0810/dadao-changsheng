import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { ChevronRight, CloudMoon, X } from "lucide-react";
import { Archive, Inventory } from "./Archive";
import { ItemIcon, Mark, ink } from "./ArtAssets";
import { Battle, Bestiary } from "./Battle";
import { deriveAdventurePresentation } from "./adventurePresentation";
import { deriveCultivationPresentation } from "./cultivationPresentation";
import { Entrance, Restore } from "./Entrance";
import { getRealmName } from "./engine";
import { BackupText, duration, JournalButton, Journey, Logbook, Modal, number, SoundButton } from "./GameControls";
import { useMotion, useSound } from "./feedback";
import type { GameAction, GameState, GameUIProps, GameView } from "./types";
import { Adventure, Companion, Cultivation, type Sheet, type WorldProps } from "./World";
import { FrameGauge, Graphics, useGraphics } from "./Graphics";
import "./GameUI.css";

const StarFlight = lazy(() => import("./StarFlight"));

const pages: [GameView, string][] = [
  ["cultivation", "修行"], ["battle", "歷練"], ["inventory", "行囊"],
  ["adventure", "遊歷"], ["companion", "靈狐"], ["settings", "典藏"],
];

function Navigation({state, view, go, mobile, ready}: {
  state: GameState; view: GameView; go: WorldProps["go"]; mobile: boolean; ready: boolean;
}) {
  return <nav className={mobile ? "g-mobile-nav" : "g-nav"} aria-label="遊戲頁面">
    {pages.map(([id, label], i) => {
      const badge = id === "cultivation" && ready ? "可突破" : id === "battle" && state.autoBattle ? "迎戰中" : "";
      return <button type="button" key={id} aria-current={view === id ? "page" : undefined}
        onClick={() => go(id)} data-testid={mobile ? `mobile-nav-${id}` : `nav-${id}`}>
        <Mark index={i}/><span>{label}</span>{badge && view !== id && <i aria-label={badge} title={badge}/>}
      </button>;
    })}
  </nav>;
}

function Offline({summary, done}: {summary: NonNullable<GameUIProps["offlineSummary"]>; done: () => void}) {
  return <Modal close={done} closeId="button-dismiss-offline" name="offline" title="道友歸來" eyebrow="閉關所得">
    <p><CloudMoon size={17}/> 離開了 {duration(summary.seconds)}</p>
    <div className="offline-reward">修為 <b>+{number(summary.cultivation)}</b>
      {summary.stones > 0 && <span>靈石 +{number(summary.stones)}</span>}</div>
    <p>修為已入帳。離線吐納最多累積八小時，期間不會自動戰鬥。</p>
    <button className="primary" onClick={done} data-testid="button-claim-offline">繼續修行</button>
  </Modal>;
}

export function GameUI(props: GameUIProps) {
  const {state, view, onNavigate, onCreate, onAction, onExport, onImportFile, offlineSummary,
    onDismissOffline, backupText, onCloseBackup, notice, onDismissNotice, localSaveFailed} = props;
  const [sheet, open] = useState<Sheet>(null);
  const crossing = sheet === "crossing" && !!state;
  const [selectedItem, setSelectedItem] = useState("");
  const [review, setReview] = useState(false);
  const graphics = useGraphics();
  const motion = useMotion();
  const sound = useSound();
  const {play} = sound;
  const now = Date.now();
  const close = () => open(null);
  const restore = () => {onDismissNotice();open("restore");};
  const go = (next: GameView, itemId = "") => {
    close();
    setSelectedItem(itemId);
    play("tap");
    onNavigate(next);
    if (next === view) window.scrollTo({top: 0, behavior: "instant"});
  };
  const act = (action: GameAction) => {
    if (action.type.startsWith("fox.")) play("pet");
    else if (action.type.startsWith("inventory.")) play("equip");
    else if (action.type === "adventure.explore") play("explore");
    else if (action.type !== "breakthrough" && action.type !== "battle.skill" && action.type !== "star.finish") play("tap");
    return onAction(action);
  };
  useLayoutEffect(() => { window.scrollTo({top:0, behavior:"instant"}); }, [view, state?.createdAt, review, crossing]);
  useEffect(() => {
    if (!notice || localSaveFailed || sheet === "restore") return;
    const id = window.setTimeout(onDismissNotice, 5200);
    return () => window.clearTimeout(id);
  }, [notice, localSaveFailed, sheet, onDismissNotice]);
  const entry = !state || review;
  const ctx: WorldProps | null = state && {state, now, still: motion.still, act, go, open, play};
  const ready = state && deriveCultivationPresentation(state, now).canBreakthrough;
  const adventure = state && sheet === "travel" ? deriveAdventurePresentation(state, now) : null;
  const controls = ctx && {
    cultivation: <Cultivation ctx={ctx}/>,
    battle: <Battle ctx={ctx} openBook={() => open("beasts")}/>,
    inventory: <Inventory key={String(state?.createdAt) + selectedItem} ctx={ctx} initial={selectedItem}/>,
    adventure: <Adventure ctx={ctx}/>,
    companion: <Companion ctx={ctx}/>,
    settings: <Archive ctx={ctx} motion={motion} sound={sound} localSaveFailed={localSaveFailed}
      onExport={onExport} review={() => setReview(true)}/>,
  };
  return <Graphics.Provider value={graphics}><main className={`game-ui ${motion.still ? "is-still" : ""} ${entry ? "creation-screen" : "game-shell"}`}
    data-view={crossing ? "crossing" : view} data-render={graphics.mode}>
    <FrameGauge/>
    {crossing && state ? <Suspense fallback={<div className="game-loading">阿璃正在引路……</div>}>
      <StarFlight key={state.createdAt} state={state} act={act} close={close} sound={sound}
        quiet={motion.quiet || motion.system} blocked={!!offlineSummary}/>
    </Suspense> : entry ? <Entrance sound={sound} still={motion.still} onCreate={onCreate} restore={restore}
      resume={state ? () => { setReview(false); onNavigate("cultivation"); } : undefined}/> :
      <>
        <header className="gamebar">
          <button type="button" className="player" aria-label="查看修行者與境界" onClick={() => open("journey")}>
            <span className="avatar"><img alt="" src={ink("lotus")} draggable={false}/></span>
            <span><b>{state.name}</b><small>{getRealmName(state.realmIndex)} · {state.path}</small></span>
          </button>
          <div className="stones" title="靈石"><ItemIcon name="靈石"/><span className="sr-only">靈石</span>{number(state.stones)}</div>
          <SoundButton sound={sound}/>
          <JournalButton open={() => open("records")}/>
        </header>
        <div key={view} className="frame">
          {controls?.[view]}
          <aside className="aside-log">
            <button type="button" className="row-link" onClick={() => open("records")}>
              <b>修行手札</b><span>查看全部<ChevronRight size={15}/></span>
            </button>
            <Logbook items={state.log} limit={3}/>
          </aside>
        </div>
        <footer className="dock">
          <button type="button" className="home" data-testid="button-home" aria-label="回到修行"
            onClick={() => go("cultivation")}><img src={ink("ink-title")} alt="大道長生"/></button>
          <Navigation state={state} view={view} go={go} mobile={false} ready={!!ready}/>
          <Navigation state={state} view={view} go={go} mobile ready={!!ready}/>
          <button type="button" className="quick-save" onClick={() => onExport()} data-testid="button-quick-save">匯出備份</button>
        </footer>
      </>}
    {notice && sheet !== "restore" && <div data-testid="status-notice" role="status" className="notice">{notice}
      <button type="button" className="icon-button" aria-label="關閉訊息" onClick={onDismissNotice}><X size={17}/></button></div>}
    {backupText ? <BackupText data={backupText} close={onCloseBackup}/> :
     offlineSummary ? <Offline summary={offlineSummary} done={onDismissOffline}/> :
     sheet === "restore" ? <Restore first={!state} close={close} onImport={onImportFile} notice={notice}/> :
     sheet === "journey" && state ? <Modal name="journey" title="境界譜" close={close}><Journey state={state}/></Modal> :
     sheet === "beasts" && state ? <Modal name="beasts" title="妖獸圖鑑" close={close}><Bestiary state={state}/></Modal> :
     sheet === "records" && state ? <Modal name="journal" title="修行手札" close={close}>
       <Logbook items={state.log}/>
     </Modal> :
     sheet === "travel" && adventure ? <Modal name="travel" title="山海遊記" close={close}>
       {adventure.history.length ? <ol className="logbook">{adventure.history.map(e =>
         <li key={e.id}><b>{e.seal}</b><span>{e.title} · {e.result}</span></li>)}</ol>
         : <p>手札裡還沒有奇遇。走入山間，看看今天的機緣。</p>}
     </Modal> : null}
  </main></Graphics.Provider>;
}

export default GameUI;
