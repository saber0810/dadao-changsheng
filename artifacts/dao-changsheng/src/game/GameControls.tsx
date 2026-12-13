import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, Copy, ScrollText, Volume2, VolumeX, X } from "lucide-react";
import { type useSound } from "./feedback";
import { getBreakthroughRequirement, getRealmName, MAX_REALM_INDEX } from "./engine";
import type { GameState } from "./types";

export const number = (n: number) => Math.floor(n).toLocaleString("zh-TW");
export const pct = (v: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, 100 * v / max)) : 0);
export function duration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return h ? `${h} 小時 ${m} 分` : m ? `${m} 分 ${seconds % 60} 秒` : `${seconds} 秒`;
}

export function Meter({label, value, max, tone = "", compact = false}: {
  label: string; value: number; max: number; tone?: string; compact?: boolean;
}) {
  const raw = Math.max(0, Math.floor(value));
  return <div className={`meter ${tone} ${compact ? "mini" : ""}`}>
    <div className="meter-top"><span>{label}</span><b>{number(value)} <em>/ {number(max)}</em></b></div>
    <div className="track" role="progressbar" aria-label={label} aria-valuemin={0}
      aria-valuenow={Math.min(raw, max)} aria-valuemax={max} aria-valuetext={`${raw} / ${max}`}>
      <span style={{width: `${pct(value, max)}%`}} />
    </div>
  </div>;
}

export function SoundButton({sound}: {sound: ReturnType<typeof useSound>}) {
  const label = sound.unavailable ? "此裝置無法播放音效" : sound.enabled ? "關閉音效" : "開啟音效";
  return <button type="button" className="icon-button sound" aria-label={label} title={label}
    disabled={sound.unavailable} aria-pressed={sound.enabled} onClick={sound.toggle} data-testid="button-sound">
    {sound.enabled ? <Volume2 /> : <VolumeX />}
  </button>;
}

export function Modal({title, eyebrow, children, close, name, closeId}: {
  title: string; eyebrow?: string; children: ReactNode; close: () => void; name: string; closeId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const element = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return <dialog ref={ref} className={`game-modal paper theme-${name}`} aria-labelledby={heading} data-testid={`dialog-${name}`}
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="modal-inner">
      <button type="button" className="modal-close icon-button" onClick={close}
        data-testid={closeId} aria-label={`關閉${title}`}><X size={20}/></button>
      {eyebrow && <small className="eyebrow">{eyebrow}</small>}
      <h2 className="modal-title" id={heading}>{title}</h2>
      {children}
    </div>
  </dialog>;
}

export function BackupText({data, close}: {data: string; close: () => void}) {
  const [result, setResult] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data);
      setResult("已複製。請貼到備忘錄或其他安全的地方。");
    } catch {
      input.current?.focus();
      input.current?.select();
      setResult("請在文字框內長按，選擇「拷貝」。");
    }
  };
  return <Modal title="複製備份文字" eyebrow="典藏" close={close} name="backup-text" closeId="button-close-backup">
    <p>保留以下完整文字，即可在另一台裝置還原進度。</p>
    <textarea readOnly ref={input} value={data} rows={7} aria-label="備份文字"
      onFocus={e => e.currentTarget.select()} data-testid="textarea-backup-text"/>
    {result && <p role="status">{result}</p>}
    <button className="primary" onClick={copy} data-testid="button-copy-backup"><Copy size={17}/>複製備份</button>
  </Modal>;
}

const categories = {system:"記事",battle:"歷練",loot:"收穫",adventure:"奇遇",cultivation:"修行"};
export function Logbook({items, limit = 60}: {items: GameState["log"]; limit?: number}) {
  return <ol className="logbook">
    {items.slice(0, limit).map(entry => <li key={entry.id}>
      <b data-kind={entry.kind}>{categories[entry.kind]}</b>
      <span>{entry.text}</span>
    </li>)}
    {!items.length && <li>尚無記錄。</li>}
  </ol>;
}

export function JournalButton({open}: {open: () => void}) {
  return <button type="button" className="icon-button" aria-label="修行手札" title="修行手札"
    data-testid="button-journal" onClick={open}><ScrollText/></button>;
}

export function Journey({state}: {state: GameState}) {
  const rows = [0, 1, 10, 13, 16, 19, 22, MAX_REALM_INDEX];
  const rank = state.realmIndex;
  return <>
    <div className="profile-text"><b>{state.name}</b><span>{state.path} · {state.spiritRoot} · {getRealmName(rank)}</span></div>
    <div className="stat-row"><span>攻擊 <b>{state.attack}</b></span><span>防禦 <b>{state.defense}</b></span>
      <span>氣血 <b>{number(state.hp)}/{state.maxHp}</b></span></div>
    <ol className="journey">{rows.map((start, i) => {
      const active = rank >= start && rank < (rows[i+1] ?? Infinity);
      const title = ["凡人", "練氣", "築基", "金丹", "元嬰", "化神", "渡劫", "飛昇"][i];
      const cost = getBreakthroughRequirement(start - 1);
      return <li key={start} className={active ? "current" : rank > start ? "past" : ""}>
        <span>{rank >= start ? <Check size={15}/> : i + 1}</span>
        <strong>{title}</strong><small>{active ? "當前境界" : rank > start ? "已修成" :
          `修為 ${number(cost.cultivation)}${cost.stones ? " · 靈石 " + number(cost.stones) : ""}`}</small>
      </li>;
    })}</ol>
    <p className="hint">各境列出從前一層踏入此境的消耗。突破後氣血全滿。</p>
  </>;
}
