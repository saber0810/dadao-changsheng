import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  Activity, Backpack, BookOpen, Check, ChevronRight, Clock3, CloudMoon,
  Compass, Download, Heart, HeartHandshake, Leaf, LockKeyhole, Mountain,
  PawPrint, Play, Plus, ScrollText, Shield, Sparkles, Sword,
  Swords, Upload, UserRound, WandSparkles, X, Zap,
} from "lucide-react";
import { getBreakthroughRequirement, getRealmName } from "./engine";
import { deriveBattlePresentation } from "./battlePresentation";
import { compareEquipment, deriveCultivationPresentation, deriveLootPresentation, equipmentDeltaEntries, type EquipmentComparison } from "./cultivationPresentation";
import { deriveAdventurePresentation } from "./adventurePresentation";
import { deriveCompanionPresentation } from "./companionPresentation";
import type { GameUIProps, GameView, CultivationPath, GameAction, GameItem, GameState } from "./types";
import { InkBeast, InkCultivator } from "./InkArt";
import "./GameUI.css";

const views: Array<{ id: GameView; label: string; icon: typeof Mountain }> = [
  { id: "cultivation", label: "修行", icon: Mountain },
  { id: "battle", label: "歷練", icon: Swords },
  { id: "inventory", label: "行囊", icon: Backpack },
  { id: "adventure", label: "遊歷", icon: Compass },
  { id: "companion", label: "靈狐", icon: PawPrint },
  { id: "settings", label: "典藏", icon: ScrollText },
];
const realmLadder = [
  { name: "凡人", start: 0 },
  { name: "練氣", start: 1 },
  { name: "築基", start: 10 },
  { name: "金丹", start: 13 },
  { name: "元嬰", start: 16 },
  { name: "化神", start: 19 },
  { name: "渡劫", start: 22 },
  { name: "飛昇", start: 25 },
];

const pathNotes: Record<CultivationPath, string> = {
  劍修: "以意御劍，鋒芒藏於心。攻伐凌厲，破妄斬邪。",
  法修: "引天地靈氣，化萬象為術。術法綿長，應變自如。",
  體修: "淬骨煉魄，身若山嶽。不假外物，自有雷霆之力。",
};

function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h} 時 ${m} 分` : `${m} 分`;
}
function timeLeft(until: number) {
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}
function pct(value: number, max: number) {
  return max > 0 ? Math.max(0, Math.min(100, value / max * 100)) : 0;
}
function realmName(index: number) {
  return getRealmName(index);
}
function Stat({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return <div className="g-stat"><span className="g-stat-label">{icon}{label}</span><strong>{value}</strong></div>;
}
function Meter({ label, value, max, tone = "jade", suffix }: { label: string; value: number; max: number; tone?: string; suffix?: string }) {
  return <div className="g-meter">
    <div className="g-meter-head"><span>{label}</span><b>{value.toLocaleString()}{suffix ?? ""}<i> / {max.toLocaleString()}</i></b></div>
    <div className="g-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}><span className={`g-fill ${tone}`} style={{ width: `${pct(value, max)}%` }} /></div>
  </div>;
}
function Panel({ title, eyebrow, children, className = "" }: { title: string; eyebrow?: string; children: ReactNode; className?: string }) {
  return <section className={`g-panel ${className}`}><div className="g-panel-title">{eyebrow && <span>{eyebrow}</span>}<h2>{title}</h2><i /></div>{children}</section>;
}
function ActionButton({ children, onClick, kind = "primary", disabled, ...props }: { children: ReactNode; onClick: () => void; kind?: string; disabled?: boolean; "data-testid"?: string }) {
  return <button className={`g-button ${kind}`} onClick={onClick} disabled={disabled} {...props}>{children}</button>;
}
/** Per-stat equipment deltas (ΔATK/ΔDEF/ΔHP); no composite score. */
function DeltaChips({ comparison }: { comparison: EquipmentComparison }) {
  return <span className="delta-chips" aria-label="與目前裝備的屬性差異">{equipmentDeltaEntries(comparison).map(entry =>
    <span key={entry.key} className={`delta-chip compare-${entry.tone}`} data-delta={entry.key}>{entry.text}</span>)}</span>;
}
function SectionHeader({ index, title, sub }: { index: string; title: string; sub: string }) {
  return <header className="g-section-head"><span className="g-kicker">{index} / 修行手札</span><h1>{title}</h1><p>{sub}</p></header>;
}

export function GameUI(props: GameUIProps) {
  const { state, view, offlineSummary, onCreate, onNavigate, onAction, onExport, onImportFile, backupText, onCloseBackup, onDismissOffline, onDismissNotice, notice } = props;
  const [name, setName] = useState("");
  const [path, setPath] = useState<CultivationPath>("劍修");
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const displayNotice = localNotice ?? notice;
  const handleImport = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLocalNotice(null);
        onImportFile(reader.result);
      } else {
        setLocalNotice("無法讀取所選備份檔。");
      }
    };
    reader.onerror = () => setLocalNotice("無法讀取所選備份檔。");
    reader.readAsText(file);
    event.currentTarget.value = "";
  };


  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const pasteImport = (
    <div className="paste-import">
      <button type="button" onClick={() => setShowPaste(v => !v)} data-testid="button-paste-toggle">貼上備份文字還原</button>
      {showPaste && <>
        <textarea value={pasteText} onChange={e => setPasteText(e.target.value)} rows={5} placeholder="貼上備份 JSON 文字" data-testid="textarea-paste-import" />
        <button type="button" disabled={!pasteText.trim()} onClick={() => { onImportFile(pasteText); setPasteText(""); }} data-testid="button-paste-import">還原貼上的備份</button>
      </>}
    </div>
  );
  const restoreDialog = showPaste ? (
    <div className="restore-overlay" role="presentation">
      <section className="restore-dialog" role="dialog" aria-modal="true" aria-labelledby="restore-title">
        <button type="button" className="restore-close" onClick={() => setShowPaste(false)} aria-label="關閉還原視窗"><X size={18} /></button>
        <span className="g-kicker">典藏 · 備份還原</span>
        <h2 id="restore-title">還原修行進度</h2>
        <p>請貼上先前複製保存的完整 JSON 備份文字。匯入成功後，現有進度會由備份內容取代。</p>
        <textarea value={pasteText} onChange={e => setPasteText(e.target.value)} rows={8} placeholder="在此長按並貼上備份 JSON 文字" data-testid="textarea-paste-import" />
        <div className="restore-actions">
          <button type="button" onClick={() => setShowPaste(false)}>取消</button>
          <button type="button" disabled={!pasteText.trim()} onClick={() => { onImportFile(pasteText); setPasteText(""); setShowPaste(false); }} data-testid="button-paste-import">確認還原備份</button>
        </div>
      </section>
    </div>
  ) : null;
  const backupDialog = backupText ? (
    <div className="backup-dialog" role="dialog" aria-label="備份文字" data-testid="dialog-backup-text">
      <b>複製備份文字保存</b>
      <p>此裝置不支援直接下載檔案，請複製以下文字保存；還原時貼上即可。進度已先儲存在本機。</p>
      <textarea readOnly rows={8} value={backupText} onFocus={e => e.currentTarget.select()} data-testid="textarea-backup-text" />
      <div>
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(backupText); setLocalNotice("備份文字已複製。"); } catch { setLocalNotice("請長按上方文字手動複製。"); } }} data-testid="button-copy-backup">複製備份</button>
        <button type="button" onClick={onCloseBackup} data-testid="button-close-backup">關閉</button>
      </div>
    </div>
  ) : null;

  if (!state) return <main className="game-ui creation-screen">
    <div className="creation-grain" />
    <div className="creation-mark"><span>道</span></div>
    <div className="creation-copy">
      <div className="g-kicker">山海無盡 · 修行始於此刻</div>
      <h1>大道<span>長生</span></h1>
      <p>雲深不知處，且問長生路。<br />以一念入山，從此天地皆為道場。</p>
      {displayNotice && <div className="g-notice" role="status" data-testid="status-notice">{displayNotice}<button type="button" onClick={() => { setLocalNotice(null); onDismissNotice(); }} aria-label="關閉訊息"><X size={14} /></button></div>}
    </div>
    <section className="creation-form">
      <label className="g-label" htmlFor="cultivator-name">道號</label>
      <input id="cultivator-name" className="g-input" maxLength={12} placeholder="為自己取一個道號" value={name} onChange={e => setName(e.target.value)} data-testid="input-cultivator-name" />
      <span className="g-form-hint">一字一念，名號可用 1–12 個字。</span>
      <div className="g-label path-label">選擇修行之道</div>
      <div className="path-options">{(["劍修", "法修", "體修"] as CultivationPath[]).map((p, i) => {
        const Icon = [Sword, WandSparkles, Shield][i];
        return <button key={p} type="button" aria-pressed={path === p} className={`path-choice ${path === p ? "selected" : ""}`} onClick={() => setPath(p)} data-testid={`path-${p}`}>
          <span className="path-icon"><Icon size={20} /></span><strong>{p}</strong><span>{pathNotes[p]}</span>{path === p && <Check size={16} className="path-check" />}
        </button>;
      })}</div>
      <ActionButton onClick={() => onCreate(name.trim(), path)} disabled={!name.trim()} data-testid="button-begin-cultivation">踏入仙途 <ChevronRight size={17} /></ActionButton>
      <div className="creation-import"><button type="button" onClick={() => fileRef.current?.click()} data-testid="button-import-start">從備份還原</button><input ref={fileRef} type="file" accept=".json,application/json" className="g-hidden-file" onChange={handleImport} data-testid="input-import-start" /></div>
      {pasteImport}{backupDialog}<div className="creation-foot"><span />此間山河，皆待你書寫<span /></div>
    </section>
  </main>;

  const currentView = views.find(v => v.id === view) ?? views[0];
  const cooldown = timeLeft(state.adventure.cooldownUntil);
  const pillCount = state.inventory.filter(item => item.kind === "pill").reduce((sum, item) => sum + item.quantity, 0);
  const fruitCount = state.inventory.filter(item => item.name === "靈果").reduce((sum, item) => sum + item.quantity, 0);
  const breakthrough = getBreakthroughRequirement(state.realmIndex);
  const canBreakthrough = state.cultivation >= breakthrough.cultivation && state.stones >= breakthrough.stones;
  const interactionCooldown = Math.max(0, 8 - Math.floor((Date.now() - state.companion.lastInteractionAt) / 1000));
  const currentRealmGroup = realmLadder.reduce(
    (active, realm, index) => (state.realmIndex >= realm.start ? index : active),
    0,
  );
  const cultFx = deriveCultivationPresentation(state, Date.now());
  const lootFx = deriveLootPresentation(state, Date.now());
  const breakthroughSuccess = cultFx.phase === "breakthrough-success" || cultFx.phase === "breakthrough-major";
  const logItems = state.log.slice(0, 8);
  const action = (a: GameAction) => onAction(a);
  const combatStyle = state.path === "劍修" ? "sword" : state.path === "法修" ? "spell" : "body";
  // P1: all battle animation phases derive from real engine events/state.
  const battleFx = deriveBattlePresentation(state, Date.now());
  const advFx = deriveAdventurePresentation(state, Date.now());
  const foxFx = deriveCompanionPresentation(state, Date.now());
  const recentSkill = battleFx.phase === "skill";

  const renderCultivation = () => <div className="g-page">
    <SectionHeader index="壹" title="靜室修行" sub="心神歸一，吐納天地靈息。" />
    <div className="g-hero-panel">
      <div className={`mountain-art cult-phase-${cultFx.phase} ${breakthroughSuccess ? "breakthrough-scene" : ""}`} data-testid="cultivation-scene" data-phase={cultFx.phase}><div className="qi-orbit" aria-hidden="true"><span /><span /><span /><i /></div><div key={breakthroughSuccess ? state.log[0]?.id : "calm"} className="breakthrough-vision" aria-hidden="true"><span /><i /><b /></div><div className="sun-disc" /><div className="mountain-layer back" /><div className="mountain-layer mid" /><div className="mountain-layer front" /><div className="mist mist-a" /><div className="mist mist-b" /><InkCultivator path={state.path} className="cultivator-illustration" /></div>
      <div className="hero-summary">
        <div className="g-kicker">道友 · 靈根：{state.spiritRoot}</div>
        <h2>{state.name}<small> · {state.path}</small></h2>
        <div className="realm-line"><span className="realm-stamp">{String(state.realmIndex + 1).padStart(2, "0")}</span><div><b>{realmName(state.realmIndex)}境</b><span>妖獸試煉已過 {state.stage} 階</span></div></div>
        <Meter label="境界進境" value={state.cultivation} max={breakthrough.cultivation} tone="jade" />
      </div>
    </div>
    <div className="g-main-grid">
      <Panel title="吐納周天" eyebrow="修行進度">
        <p className="g-prose">靈氣循經脈運轉，積累至圓滿方可叩關。修行中的每一刻，皆不曾虛度。</p>
        <div className="training-status"><span className={`status-dot ${state.training ? "is-on" : ""}`} /><b>{state.training ? "正在吐納" : "暫歇調息"}</b><span>{state.training ? `靈氣流轉中 · 每秒 +${cultFx.trainingRate.toFixed(2)} 修為` : "天地靈息靜候召引"}</span></div>
        <ActionButton onClick={() => action({ type: "training.toggle" })} kind={state.training ? "quiet" : "primary"} data-testid="button-toggle-training">{state.training ? <><Activity size={16} /> 暫停修行</> : <><Play size={16} /> 開始吐納</>}</ActionButton>
      </Panel>
      <Panel title="叩關條件" eyebrow="境界突破">
        <div className="breakthrough-seal"><Sparkles size={19} /><span>下一境界 · {realmName(state.realmIndex + 1)}</span></div>
        <Meter label="修為" value={state.cultivation} max={breakthrough.cultivation} />
        <div className="requirement-row"><span>修為需求</span><b>{Math.floor(state.cultivation).toLocaleString()} / {breakthrough.cultivation.toLocaleString()}</b></div>
        <div className="requirement-row"><span>靈石需求</span><b>{state.stones.toLocaleString()} / {breakthrough.stones.toLocaleString()}</b></div>
        {cultFx.phase === "ready" && <div className="breakthrough-ready-note" role="status" data-testid="breakthrough-ready">{cultFx.nextIsMajor ? `大境界將至：${cultFx.nextRealmName}，靈氣已蓄勢待發。` : "靈氣圓滿，可以叩關。"}</div>}
        {cultFx.phase === "breakthrough-blocked" && <div className="breakthrough-blocked-note" role="status" data-testid="breakthrough-blocked">叩關未成：尚缺修為 {cultFx.missingCultivation}、靈石 {cultFx.missingStones}，根基未損。</div>}
        <ActionButton onClick={() => action({ type: "breakthrough" })} kind="gold" disabled={!canBreakthrough} data-testid="button-breakthrough"><Sparkles size={16} /> {canBreakthrough ? "嘗試突破" : "條件未滿"}</ActionButton>
      </Panel>
    </div>
    <Panel title="修行根基" eyebrow="道體狀態" className="foundation-panel">
      <div className="g-stats"><Stat label="氣血" value={`${state.hp} / ${state.maxHp}`} icon={<Heart size={15} />} /><Stat label="攻擊" value={state.attack} icon={<Sword size={15} />} /><Stat label="防禦" value={state.defense} icon={<Shield size={15} />} /><Stat label="靈石" value={state.stones.toLocaleString()} icon={<Sparkles size={15} />} /><Stat label="丹藥" value={`${pillCount} 枚`} icon={<Leaf size={15} />} /></div>
    </Panel>
    <Panel title="長生境序" eyebrow="境界次第">
      <div className="realm-ladder">{realmLadder.map((realm, index) => <div className={`realm-step ${index === currentRealmGroup ? "current" : index < currentRealmGroup ? "passed" : ""}`} key={realm.name} aria-current={index === currentRealmGroup ? "step" : undefined}><span>{String(index + 1).padStart(2, "0")}</span><b>{realm.name}</b></div>)}</div>
      <p className="realm-ladder-caption">目前境界：{realmName(state.realmIndex)}　·　下一境：{realmName(state.realmIndex + 1)}</p>
    </Panel>
    <LogPanel items={logItems} />
  </div>;

  const renderBattle = () => <div className="g-page">
    <SectionHeader index="貳" title="山門歷練" sub="刀光劍影間，磨礪道心與本領。" />
    {state.battle ? <div className={`battle-arena ${state.battle.isBoss ? "boss-arena" : ""} path-${combatStyle} phase-${battleFx.phase} ${battleFx.chargeWarning ? "enemy-charging" : ""}`} data-testid="battle-arena" data-phase={battleFx.phase}>
      <div className="arena-top"><span className="g-kicker">{state.battle.isBoss ? "境界試煉 · 首領" : "山野妖物"}</span><span className="arena-location"><Mountain size={14} /> 青岫山脈</span></div>
      {battleFx.chargeWarning && <div className="charge-warning" role="status" data-testid="charge-warning"><Zap size={14} />{battleFx.chargeIsBoss ? "妖王蓄力，下一擊將至！" : `${state.battle.name}蓄力，下一擊將至！`}</div>}
      {battleFx.phase === "retreat" && <div className="retreat-banner" role="status" data-testid="retreat-banner">暫退安全處，氣血回復，試煉未失敗。</div>}
      <div key={battleFx.latestEvent?.id ?? "idle"} className={`skill-visual skill-${combatStyle} ${recentSkill ? "is-active" : ""}`} aria-hidden="true" /><div className="duel">
        <div className={`combatant player-combatant ${battleFx.phase === "enemy-strike" ? "is-hurt" : ""} ${battleFx.phase === "player-strike" || battleFx.phase === "skill" ? "is-attacking" : ""}`}><div className="combat-sigil player-sigil"><InkCultivator path={state.path} className="combatant-ink-player" />{battleFx.playerDamage !== null && <span key={battleFx.latestEvent?.id} className="damage-float hurt-float" data-testid="player-damage">-{battleFx.playerDamage}</span>}</div><span className="combat-tag">修行者</span><h3>{state.name}</h3><Meter label="氣血" value={state.hp} max={state.maxHp} tone="red" /><div className="player-combat-stats"><span><Sword size={13} /> 攻擊 {state.attack}</span><span><Shield size={13} /> 防禦 {state.defense}</span></div></div>
        <div className="versus-mark">VS</div>
        <div className={`combatant enemy-combatant ${battleFx.phase === "player-strike" || battleFx.phase === "skill" ? "is-hurt" : ""} ${battleFx.phase === "enemy-strike" ? "is-attacking" : ""} ${battleFx.phase === "spawn" ? "is-spawning" : ""}`}><div className="combat-sigil enemy-sigil"><InkBeast className="combatant-ink-beast" />{battleFx.enemyDamage !== null && <span key={battleFx.latestEvent?.id} className={`damage-float ${battleFx.phase === "skill" ? "skill-float" : ""}`} data-testid="enemy-damage">-{battleFx.enemyDamage}</span>}</div><span className="combat-tag">{state.battle.isBoss ? "山域首領" : "妖獸"}</span><h3>{state.battle.name}<small>{state.battle.title}</small></h3><Meter label="氣血" value={state.battle.hp} max={state.battle.maxHp} tone="red" /></div>
      </div>
      {battleFx.phase === "skill" && battleFx.skillName && <div className="skill-cast-banner" role="status" data-testid="skill-cast">{battleFx.skillName}</div>}
      <div className="enemy-stats"><span><Sword size={14} /> 攻擊 {state.battle.attack}</span><span><Shield size={14} /> 防禦 {state.battle.defense}</span><span><Heart size={14} /> {state.battle.hp} / {state.battle.maxHp}</span></div>
      <div className="arena-actions">
        <div><span className={`status-dot ${state.autoBattle ? "is-on" : ""}`} /><b>{state.autoBattle ? "自動迎戰中" : "自動迎戰已停"}</b></div>
        <ActionButton onClick={() => action({ type: "battle.toggle" })} kind={state.autoBattle ? "quiet" : "primary"} data-testid="button-toggle-autobattle">{state.autoBattle ? "停止自動迎戰" : "開啟自動迎戰"}</ActionButton>
      </div>
       {state.battle.isBoss && <div className="boss-milestone"><span>山域試煉里程</span><b>第 {state.stage + 1} 階</b></div>}
    </div> : (battleFx.phase === "victory" || battleFx.phase === "boss-victory") ? <div className={`battle-arena victory-arena ${battleFx.isBossVictory ? "boss-victory-arena" : ""}`} data-testid="victory-arena" data-phase={battleFx.phase}>
      <div className="victory-scene" aria-hidden="true"><InkBeast className="victory-beast" /><span className="victory-rays" /><span className="victory-seal">{battleFx.isBossVictory ? "誅" : "勝"}</span></div>
      <h2>{battleFx.isBossVictory ? `妖王${battleFx.victoryEnemyName ?? ""}已伏誅` : `${battleFx.victoryEnemyName ?? "妖獸"}落敗`}</h2>
      <p>{battleFx.isBossVictory ? `第 ${state.stage} 階試煉完成，山域重歸清明。` : "戰鬥勝利，山風拂過衣袂。"}</p>
      {battleFx.reward && <div className="reward-panel" data-testid="reward-panel">
        <span>修為 <b>+{battleFx.reward.cultivation}</b></span>
        <span>靈石 <b>+{battleFx.reward.stones}</b></span>
        {battleFx.reward.itemName && <span className="reward-item">{battleFx.reward.itemRarity}法器 <b>「{battleFx.reward.itemName}」</b></span>}
      </div>}
      {battleFx.nextEnemyIn !== null
        ? <div className="next-enemy-note" role="status" data-testid="next-enemy">下一敵將至：第 {battleFx.nextStage} 階{battleFx.nextIsBoss ? "（妖王）" : ""} · {battleFx.nextEnemyIn} 秒後迎戰</div>
        : <ActionButton onClick={() => action({ type: "battle.start" })} data-testid="button-start-battle"><Swords size={16} /> 再尋敵切磋</ActionButton>}
    </div> : battleFx.phase === "next-enemy" ? <div className="g-empty battle-empty next-enemy-panel" data-testid="next-enemy-panel">
      <div className="empty-mark"><Swords /></div><h2>下一敵將至</h2>
      <p>第 {battleFx.nextStage} 階{battleFx.nextIsBoss ? "妖王" : "妖獸"}氣息漸近，{battleFx.nextEnemyIn} 秒後迎戰。</p>
      <ActionButton onClick={() => action({ type: "battle.toggle" })} kind="quiet" data-testid="button-toggle-autobattle">停止自動迎戰</ActionButton>
    </div> : <div className="g-empty battle-empty"><div className="empty-mark"><Swords /></div><h2>山野暫無妖物</h2><p>此刻風平浪靜，歇息片刻，或前往遊歷尋訪機緣。</p><ActionButton onClick={() => action({ type: "battle.start" })} data-testid="button-start-battle"><Swords size={16} /> 尋敵切磋</ActionButton><button className="text-link" onClick={() => onNavigate("adventure")}>前往遊歷 <ChevronRight size={15} /></button></div>}
    <div className="g-main-grid battle-lower">
      <Panel title="心法招式" eyebrow="戰鬥技藝"><p className="g-prose">施展招式需要等待冷卻。把握時機，讓每一道術法都不落空。</p>
        {state.skills.length ? <div className="skill-list">{state.skills.map(skill => <div className="skill-row" key={skill.id}><div className="skill-symbol"><Zap size={16} /></div><div className="skill-copy"><b>{skill.name}</b><span>{skill.description}</span><small>威力 {skill.multiplier} 倍 · 冷卻 {skill.cooldown} 秒</small></div><ActionButton kind="skill" disabled={!state.battle || skill.cooldownRemaining > 0} onClick={() => action({ type: "battle.skill", skillId: skill.id })} data-testid={`button-skill-${skill.id}`}>{skill.cooldownRemaining > 0 ? <><Clock3 size={14} /> {skill.cooldownRemaining}s</> : "施展"}</ActionButton></div>)}</div> : <div className="g-inline-empty">尚未領悟心法招式。</div>}
      </Panel>
      <LogPanel items={logItems} />
    </div>
  </div>;

  const renderInventory = () => {
    const equipment = state.inventory.filter(item => item.kind === "weapon" || item.kind === "armor" || item.kind === "accessory");
    const consumables = state.inventory.filter(item => item.kind === "pill" || item.kind === "material");
    const ItemRow = ({ item }: { item: GameItem }) => <article className={`item-row rarity-${item.rarity}`} key={item.id}>
      <div className="item-glyph">{item.kind === "weapon" ? <Sword size={18} /> : item.kind === "armor" ? <Shield size={18} /> : item.kind === "pill" ? <Leaf size={18} /> : <Sparkles size={18} />}</div>
      <div className="item-info"><div><b>{item.name}</b><span className="rarity-tag">{item.rarity}</span></div><p>{item.description}</p><div className="item-bonuses">{item.attack !== undefined && <span>攻擊 +{item.attack}</span>}{item.defense !== undefined && <span>防禦 +{item.defense}</span>}{item.maxHp !== undefined && <span>氣血 +{item.maxHp}</span>}<span>持有 {item.quantity}</span>{!item.equipped && (item.kind === "weapon" || item.kind === "armor" || item.kind === "accessory") && <DeltaChips comparison={compareEquipment(item, state.inventory.find(i => i.equipped && i.kind === item.kind))} />}</div></div>
      <div className="item-actions">{item.equipped ? <span className="equipped"><Check size={13} /> 已裝備</span> : item.kind === "weapon" || item.kind === "armor" || item.kind === "accessory" ? <ActionButton kind="quiet small" onClick={() => action({ type: "inventory.equip", itemId: item.id })} data-testid={`button-equip-${item.id}`}>裝備</ActionButton> : item.kind === "pill" ? <ActionButton kind="quiet small" onClick={() => action({ type: "inventory.use", itemId: item.id })} data-testid={`button-use-${item.id}`}>使用</ActionButton> : null}</div>
    </article>;
    return <div className="g-page"><SectionHeader index="參" title="乾坤行囊" sub="所得皆是機緣，善用方能化作修為。" />
      <div className="inventory-summary"><div><Backpack size={19} /><span>行囊所藏</span></div><b>{state.inventory.reduce((sum, item) => sum + item.quantity, 0)} <small>件物品</small></b><span className="inventory-wallet">靈石 <strong>{state.stones.toLocaleString()}</strong></span></div>
      {lootFx.recentDrop && <div className={`drop-banner drop-tier-${lootFx.recentDrop.tier}`} role="status" data-testid="drop-banner"><Sparkles size={16} /> 新得{lootFx.recentDrop.rarity}法器「{lootFx.recentDrop.name}」{lootFx.recentDrop.comparison && <span className="drop-compare">較目前裝備 <DeltaChips comparison={lootFx.recentDrop.comparison} /></span>}</div>}
      {lootFx.recentlyEquipped && <div className="equip-banner" role="status" data-testid="equip-banner"><Check size={15} /> 已裝備「{lootFx.recentlyEquipped}」，道體氣息一新。</div>}
      <Panel title={`法器與衣裝（${equipment.length}）`} eyebrow="裝備"><div className="item-list">{equipment.length ? equipment.map(item => <ItemRow item={item} key={item.id} />) : <div className="g-inline-empty">尚未收納法器衣裝。妖物或許藏有機緣。</div>}</div></Panel>
      <Panel title={`丹藥與材料（${consumables.length}）`} eyebrow="珍藏"><div className="item-list">{consumables.length ? consumables.map(item => <ItemRow item={item} key={item.id} />) : <div className="g-inline-empty">此處尚空，遊歷山野或可有所斬獲。</div>}</div></Panel>
      <p className="g-note"><LockKeyhole size={14} /> 裝備更換後的道體數值，將隨遊戲狀態更新。</p>
    </div>;
  };

  const renderAdventure = () => <div className="g-page">
    <SectionHeader index="肆" title="雲遊四方" sub="離開洞府，山川湖海自有奇遇。" />
    <div className={`adventure-scene adv-cat-${advFx.category} ${advFx.justHappened ? "adv-just-happened" : ""}`} data-testid="adventure-scene" data-category={advFx.category} data-event={advFx.latest?.title ?? ""}>
      <div className="adventure-ink"><span className="ink-moon" /><div className="ink-ridge ridge-one" /><div className="ink-ridge ridge-two" /><div className="ink-ridge ridge-three" /><div className="ink-pine">松</div><span className="vertical-script">青岫入雲</span>
        {advFx.latest && <span key={advFx.eventId ?? advFx.latest.title} className="adv-event-motif" aria-hidden="true">{advFx.latest.seal}</span>}
      </div>
      <div className="adventure-caption"><span className="g-kicker">今日行腳 · 山野一隅</span><h2>青岫山脈</h2><p>雲霧繞峰，古木含靈。每次探訪，皆可能遇見不同的人事與機緣。</p>
        <div className="cooldown-note"><Clock3 size={15} />{advFx.blockedByBattle ? "先完成眼前的戰鬥，再踏上新的旅程" : cooldown > 0 ? `再候 ${formatDuration(cooldown)} 方可再次探索` : "山風正好，可以動身了"}</div>
        {cooldown > 0 && <div className="adv-cooldown-track" role="progressbar" aria-label="探索冷卻進度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(advFx.cooldownElapsedPct)}><span style={{ width: `${advFx.cooldownElapsedPct}%` }} /></div>}
        <ActionButton onClick={() => action({ type: "adventure.explore" })} disabled={!advFx.canExplore} data-testid="button-explore"><Compass size={16} />{advFx.blockedByBattle ? "戰鬥中" : cooldown > 0 ? "稍候再探" : "踏入山野"}</ActionButton>
        {advFx.category === "enemy" && state.battle && <button className="text-link" onClick={() => onNavigate("battle")}>前往迎戰 <ChevronRight size={15} /></button>}
      </div>
    </div>
    <Panel title="最近奇遇" eyebrow="山海見聞">{advFx.latest ? <div key={advFx.eventId ?? "latest"} className={`adventure-result adv-result-${advFx.latest.category} ${advFx.justHappened ? "adv-result-fresh" : ""}`} role="status" data-testid="adventure-result"><div className="event-seal">{advFx.latest.seal}</div><div><span className="adv-category-tag">{advFx.latest.categoryLabel}</span><h3>{advFx.latest.title}</h3><p>{advFx.latest.result || "風過林梢，天地無言。"}</p>{advFx.latest.rewardLabel && <span className="adv-reward">{advFx.latest.rewardLabel}</span>}</div></div> : <div className="g-empty compact-empty"><div className="empty-mark"><CloudMoon /></div><h3>尚無山海見聞</h3><p>你的第一段旅途，正待啟程。</p></div>}</Panel>
    <Panel title="奇遇回顧" eyebrow="旅途足跡">{advFx.history.length ? <div className="adv-history">{advFx.history.map(entry => <div className={`adv-history-row adv-result-${entry.category}`} key={entry.id}><span className="event-seal small">{entry.seal}</span><div><b>{entry.title}</b><span className="adv-category-tag">{entry.categoryLabel}</span><p>{entry.result}</p></div><time>{new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(entry.time)}</time></div>)}</div> : <div className="g-inline-empty">尚無奇遇紀錄；踏入山野後，見聞會記在此處。</div>}</Panel>
    <LogPanel items={logItems.filter(entry => entry.kind === "adventure" || entry.kind === "loot")} />
  </div>;

  const renderCompanion = () => <div className="g-page">
    <SectionHeader index="伍" title="靈狐相伴" sub="山中有靈，與你同行的日子也有了回響。" />
    <div className={`fox-sanctuary fox-level-${foxFx.level} ${foxFx.reaction ? `fox-reacting fox-reaction-${foxFx.reaction}` : ""}`} data-testid="fox-sanctuary" data-level={foxFx.level} data-reaction={foxFx.reaction ?? "idle"}>
      <div className="fox-art" aria-hidden="true">
        <div className={`fox-halo ${foxFx.ornaments.halo ? "fox-halo-bright" : ""}`} />
        {foxFx.ornaments.aura && <div className="fox-aura-ring" />}
        {Array.from({ length: foxFx.tailCount }, (_, i) => <div key={i} className={`fox-tail fox-tail-${i + 1}`} />)}
        <div className="fox-body" /><div className="fox-ear ear-a" /><div className="fox-ear ear-b" />
        <div className="fox-face"><span className="fox-eye eye-a" /><span className="fox-eye eye-b" /><span className="fox-nose" />
          {foxFx.ornaments.foreheadMark && <span className="fox-forehead-mark" />}
        </div>
        {foxFx.ornaments.bell && <div className="fox-bell" />}
        <Sparkles className="fox-sparkle sparkle-a" size={16} /><Sparkles className="fox-sparkle sparkle-b" size={12} />
        {foxFx.reaction && <div key={foxFx.eventId ?? foxFx.reaction} className="fox-hearts"><Heart size={15} /><Heart size={11} /><Heart size={13} /></div>}
      </div>
      <div className="fox-details"><div className="g-kicker">同行靈獸 · 第 {foxFx.level} 階</div><h2>{state.companion.name}</h2><p>一尾靈狐在山間與你結緣。日久相伴，牠也漸漸將你視作歸處。</p>
        <Meter label="親密情意" value={state.companion.affection} max={100} tone="red" />
        <div className="affection-caption"><Heart size={14} /> {foxFx.tierLabel}</div>
        <div className="fox-growth" data-testid="fox-growth">
          <div className="fox-level-pips" role="img" aria-label={`靈狐第 ${foxFx.level} 階，共 5 階`}>{[1, 2, 3, 4, 5].map(n => <span key={n} className={n <= foxFx.level ? "filled" : ""} />)}</div>
          <span>{foxFx.nextLevelAt === null ? "已臻最高階，靈光環身。" : `距第 ${foxFx.level + 1} 階尚需親密 ${foxFx.affectionToNext}（${state.companion.affection} / ${foxFx.nextLevelAt}）`}</span>
        </div>
        {foxFx.reactionText && <div className="fox-reaction-note" role="status" data-testid="fox-reaction">{foxFx.reactionText}</div>}
      </div>
    </div>
    <Panel title="以心相待" eyebrow="靈狐互動"><p className="g-prose">陪伴片刻、餵食靈果，或花費靈石送上小禮，牠都記在心裡。</p><div className="fox-actions">
       <button onClick={() => action({ type: "fox.pet" })} disabled={!foxFx.canInteract} data-testid="button-pet-fox" aria-label="輕撫靈狐"><HeartHandshake size={18} /><b>輕撫</b><span>{foxFx.interactionCooldownSec ? `稍候 ${foxFx.interactionCooldownSec} 秒` : "陪伴片刻 · 親密 +3"}</span></button>
       <button onClick={() => action({ type: "fox.feed" })} disabled={!fruitCount || !foxFx.canInteract} data-testid="button-feed-fox" aria-label="餵食靈果"><Leaf size={18} /><b>餵食</b><span>{fruitCount ? `靈果 ${fruitCount} 枚 · 親密 +10` : "沒有靈果，去遊歷尋找"}</span></button>
       <button onClick={() => action({ type: "fox.gift" })} disabled={state.stones < 15 || !foxFx.canInteract} data-testid="button-gift-fox" aria-label="贈送小禮"><Plus size={18} /><b>贈禮</b><span>{state.stones >= 15 ? "靈石 15 枚 · 親密 +12" : `靈石不足（${state.stones} / 15）`}</span></button>
    </div></Panel>
    <div className="g-note"><PawPrint size={15} /> 靈狐情意會隨每次互動累積，階級提升時尾巴與靈飾也會隨之變化。</div>
    <LogPanel items={logItems} />
  </div>;

  const renderSettings = () => <div className="g-page">
    <SectionHeader index="陸" title="典藏與留存" sub="一段修行，一冊山河。妥善珍藏你的道途。" />
    <Panel title="保存修行記錄" eyebrow="行囊之外">
      <p className="g-prose">進度會自動儲存在此瀏覽器，不需登入。你也可以匯出備份檔或從備份還原；備份檔請妥善保管。</p><div className="save-status" role="status" data-testid="save-status"><Check size={14} /> 本機自動儲存已啟用 · 最近記錄 {new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(state.lastSeenAt)}</div>
      <div className="backup-actions"><div className="backup-symbol"><Download size={19} /></div><div className="backup-copy"><b>匯出修行備份</b><span>下載目前的角色與修行記錄</span></div><ActionButton kind="quiet" onClick={onExport} data-testid="button-export"><Download size={15} /> 匯出</ActionButton></div>
      <div className="backup-actions"><div className="backup-symbol"><Upload size={19} /></div><div className="backup-copy"><b>匯入備份檔</b><span>從既有備份還原修行記錄</span></div><ActionButton kind="quiet" onClick={() => fileRef.current?.click()} data-testid="button-import"><Upload size={15} /> 選擇檔案</ActionButton><input ref={fileRef} type="file" accept=".json,application/json" className="g-hidden-file" onChange={handleImport} data-testid="input-import-file" /></div>
      <div className="caution-note"><LockKeyhole size={15} /><p><b>關於清除記錄</b><br />此版本不提供遊戲內清除按鈕。若需重新開始，請先匯出備份，再依瀏覽器儲存空間設定管理本機記錄；清除後可能無法復原。</p></div>
    </Panel>
    <Panel title="道途一覽" eyebrow="修行者"><div className="g-stats"><Stat label="道號" value={state.name} icon={<UserRound size={15} />} /><Stat label="修行之道" value={state.path} icon={<BookOpen size={15} />} /><Stat label="靈根" value={state.spiritRoot} icon={<Sparkles size={15} />} /><Stat label="所在境界" value={`${realmName(state.realmIndex)}境`} icon={<Mountain size={15} />} /></div></Panel>
    <div className="settings-version">大道長生 <span>·</span> 初版修行記錄 <span>·</span> 本機典藏</div>
  </div>;

  const content: Record<GameView, () => ReactNode> = {
    cultivation: renderCultivation, battle: renderBattle, inventory: renderInventory,
    adventure: renderAdventure, companion: renderCompanion, settings: renderSettings,
  };
  return <main className="game-ui game-shell">
    {displayNotice && <div className="g-notice g-notice-shell" role="status" data-testid="status-notice">{displayNotice}<button type="button" onClick={() => { setLocalNotice(null); onDismissNotice(); }} aria-label="關閉訊息"><X size={14} /></button></div>}
    <header className="g-topbar"><button className="g-brand" onClick={() => onNavigate("cultivation")} aria-label="回到修行" data-testid="button-home"><span className="brand-seal">道</span><span><b>大道長生</b><small>山河修行錄</small></span></button>
      <div className="topbar-resources"><span><Sparkles size={14} />{state.stones.toLocaleString()}</span><span><Leaf size={14} />{pillCount}</span><span className={`top-status ${state.training ? "active" : ""}`}><span className="status-dot" />{state.training ? "吐納中" : "靜候"}</span></div>
      <button className="save-quick" onClick={onExport} data-testid="button-quick-save"><Download size={15} /><span>備份</span></button>
    </header>
    <div className="g-shell-body">
      <aside className="g-sidebar"><div className="sidebar-cultivator"><div className="avatar-seal">{state.name.slice(0, 1) || "道"}</div><div><b>{state.name}</b><span>{realmName(state.realmIndex)}境 · {state.path}</span></div></div>
        <div className="sidebar-divider"><span>山中行止</span></div>
        <nav className="g-nav" aria-label="遊戲頁面">{views.map(({ id, label, icon: Icon }, i) => <button type="button" aria-current={view === id ? "page" : undefined} className={`g-nav-item ${view === id ? "current" : ""}`} key={id} onClick={() => onNavigate(id)} data-testid={`nav-${id}`}><span className="nav-index">{String(i + 1).padStart(2, "0")}</span><Icon size={17} /><span>{label}</span>{view === id && <ChevronRight size={14} className="nav-chevron" />}</button>)}</nav>
        <div className="sidebar-footer"><div className="footer-cloud">雲深處</div><span>心有所向，長生可期</span></div>
      </aside>
      <div className="g-content">{breakthroughSuccess && <div className="breakthrough-success" role="status" data-testid="status-breakthrough"><Sparkles size={16} />{cultFx.phase === "breakthrough-major" ? `大境界突破！已臻 ${realmName(state.realmIndex)}，天地異象！` : `突破成功，已臻 ${realmName(state.realmIndex)}！`}</div>}<div className="g-mobile-heading"><span className="g-kicker">{currentView.label} · 山河修行錄</span><div className="g-mobile-actions"><button onClick={() => setShowPaste(true)} data-testid="button-mobile-restore"><Upload size={14} />還原</button><button onClick={onExport} data-testid="button-mobile-save"><Download size={14} />備份</button></div></div>{content[view] ? content[view]() : renderCultivation()}</div>{backupDialog}
    </div>
    {restoreDialog}
    <nav className="g-mobile-nav" aria-label="遊戲頁面">{views.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-current={view === id ? "page" : undefined} onClick={() => onNavigate(id)} className={view === id ? "current" : ""} data-testid={`mobile-nav-${id}`}><Icon size={18} /><span>{label}</span></button>)}</nav>
     {offlineSummary && <div className="offline-overlay" role="presentation"><section className="offline-dialog" role="dialog" aria-modal="true" aria-labelledby="offline-title"><button className="offline-close" onClick={onDismissOffline} aria-label="關閉離線摘要" data-testid="button-dismiss-offline"><X size={18} /></button><div className="offline-icon"><CloudMoon size={23} /></div><span className="g-kicker">山中歲月 · 離線所得</span><h2 id="offline-title">你歸來了</h2><p>離開期間，修行仍在靜靜流轉。</p><div className="offline-time"><Clock3 size={15} />離開了 {formatDuration(offlineSummary.seconds)}</div><div className="offline-rewards"><div><span>修為增長</span><b>+{offlineSummary.cultivation.toLocaleString()}</b></div><div><span>靈石所得</span><b>+{offlineSummary.stones.toLocaleString()}</b></div></div><small className="offline-cap-note">離線修行最多計算 8 小時，只累積吐納修為，不含戰鬥與靈石。</small><ActionButton onClick={onDismissOffline} data-testid="button-claim-offline">收下機緣 <ChevronRight size={16} /></ActionButton></section></div>}
  </main>;
}

function LogPanel({ items }: { items: GameState["log"] }) {
  const rows = items;
  const labels: Record<string, string> = { system: "記事", battle: "戰鬥", loot: "所得", adventure: "奇遇", cultivation: "修行" };
  return <Panel title="山河手記" eyebrow="近來記事" className="log-panel"><div className="log-list">{rows.length ? rows.map(entry => <div className={`log-row log-${entry.kind}`} key={entry.id}><span className="log-type">{labels[entry.kind] ?? "記事"}</span><span>{entry.text}</span><time>{new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(entry.time)}</time></div>) : <div className="g-inline-empty">尚無記事，修行與旅途都將留下痕跡。</div>}</div></Panel>;
}

export default GameUI;
