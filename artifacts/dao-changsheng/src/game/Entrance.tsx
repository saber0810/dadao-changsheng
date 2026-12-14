import { useId, useRef, useState } from "react";
import { Check, ChevronLeft, Dices, FileUp, ScrollText } from "lucide-react";
import { ink, ItemIcon } from "./ArtAssets";
import { PATHS } from "./engine";
import { Modal, SoundButton } from "./GameControls";
import { InkEffects } from "./InkEffects";
import type { useSound } from "./feedback";
import type { CultivationPath, GameUIProps } from "./types";

const paths = Object.keys(PATHS) as CultivationPath[];
const profiles = {
  劍修: ["攻守均衡", "八秒一劍，進退自如。"],
  法修: ["術法強攻", "吐納較快，氣血較少。"],
  體修: ["守勢回復", "氣血深厚，出拳亦能療傷。"],
};
const names = ["沈聽瀾", "葉知秋", "白行雲", "江映雪", "顧青崖", "謝歸鴻", "溫長風", "雲疏影", "陸觀潮", "蘇照野"];

interface EntranceProps {
  sound: ReturnType<typeof useSound>;
  still: boolean;
  restore: () => void;
  onCreate: GameUIProps["onCreate"];
  resume?: () => void;
}
export function Entrance({sound, still, restore, onCreate, resume}: EntranceProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [path, setPath] = useState<CultivationPath>("劍修");
  const nameId = useId();
  const stat = PATHS[path];
  const pick = () => {
    const draw = crypto.getRandomValues(new Uint32Array(1))[0] % names.length;
    setName(names[draw] === name ? names[(draw + 1) % names.length] : names[draw]);
    sound.play("tap");
  };
  return <div className={`gate ${creating ? "creating" : ""}`}>
    <picture className="gate-picture">
      <source media="(max-aspect-ratio: 1/1)" srcSet={ink("portrait")} />
      <img src={ink("wide")} alt="" draggable={false} fetchPriority="high"/>
    </picture>
    {!still && <InkEffects weather="maples"/>}
    <div className="gate-tools"><SoundButton sound={sound}/></div>
    {!creating ? <section className="gate-home">
      <div className="gate-brand">
        <h1><img alt="大道長生" src={ink("ink-title")} draggable={false}/>
          <span aria-hidden="true" className="red-seal">長<br/>生</span></h1>
        <p className="chapter"><i/>星渡雲海<i/></p>
      </div>
      <div className="gate-actions">
        <button className="jade-plaque" data-testid="button-enter" type="button"
          onClick={() => { sound.play("open"); if (resume) resume(); else setCreating(true); }}>
          {resume ? "繼續修行" : "踏入山門"}
        </button>
        {!resume && <button type="button" className="restore-link" onClick={restore} data-testid="button-import-start">
          <ScrollText size={16}/> 還原進度
        </button>}
      </div>
    </section> : <form className="create-sheet paper" onSubmit={e => {
      e.preventDefault();
      if (name.trim()) { sound.play("open"); onCreate(name.trim(), path); }
    }}>
      <div className="form-title">
        <button className="icon-button" type="button" aria-label="返回山門" onClick={() => setCreating(false)}>
          <ChevronLeft size={22}/>
        </button>
        <h1>初入仙途</h1><span aria-hidden="true" className="red-seal">入<br/>山</span>
      </div>
      <div className="name-line">
        <label htmlFor={nameId}>道號</label>
        <input type="text" id={nameId} placeholder="取個名字" value={name} maxLength={12} required
          autoComplete="off" onChange={e => setName(e.target.value)} data-testid="input-cultivator-name" />
        <button type="button" className="icon-button" onClick={pick} title="隨機取名" aria-label="隨機取名"
          data-testid="button-roll-name"><Dices /></button>
      </div>
      <div className="path-options" role="group" aria-label="選擇道途">
        {paths.map(p => <button key={p} type="button" aria-pressed={path === p} data-testid={`path-${p}`}
          onClick={() => { setPath(p); sound.play("tap"); }}>
          <ItemIcon name={p}/><b>{p}</b><small>{profiles[p][0]}</small>
          {path === p && <Check size={16}/>}
        </button>)}
      </div>
      <div className="path-lore" key={path} aria-live="polite">
        <span><b>{stat.skill.name}</b><em>冷卻 {stat.skill.cooldown} 秒</em></span>
        <p>{stat.skill.description}</p>
        <small>{profiles[path][1]}</small>
      </div>
      <button type="submit" className="primary" disabled={!name.trim()} data-testid="button-begin-cultivation">開始修行</button>
    </form>}
    {!creating && <small className="gate-version">版本 0.3.0</small>}
  </div>;
}

export function Restore({onImport, notice, close, first}: {
  onImport: GameUIProps["onImportFile"]; notice?: string | null; close: () => void; first: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [issue, setIssue] = useState("");
  const [paste, setPaste] = useState(false);
  const [pending, setPending] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const submit = (contents: string) => {
    setAttempted(true);
    setIssue("");
    if (onImport(contents)) close();
  };
  return <Modal title="還原修行進度" eyebrow="典藏" close={close} name="restore">
    <p>{first ? "可選擇備份檔，或貼上先前保存的完整文字。" :
      "還原會取代目前進度。建議先匯出一份最新備份。"}</p>
    <div className="restore-choices">
      <button type="button" className="outline" onClick={() => input.current?.click()} disabled={pending} data-testid="button-file-picker">
        <FileUp size={18}/>選擇檔案</button>
      <input hidden ref={input} type="file" accept=".json,application/json,text/plain" data-testid={first ? "input-import-start" : "input-import-file"}
        onChange={async e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          setPending(true);
          try {
            const contents = await file.text();
            if (input.current) submit(contents);
          } catch { setIssue("無法讀取備份檔，請重新選擇。"); }
          finally { setPending(false); }
        }} />
      <button type="button" className="outline" onClick={() => setPaste(true)} aria-expanded={paste} data-testid="button-paste-toggle">
        <ScrollText size={18}/>貼上文字</button>
    </div>
    {paste && <>
      <textarea rows={6} value={text} aria-label="貼上備份文字" data-testid="textarea-paste-import"
        onChange={e => setText(e.target.value)} placeholder="在此貼上完整的 JSON 備份文字" />
      <button type="button" className="primary" onClick={() => submit(text)}
        disabled={pending || !text.trim()} data-testid="button-paste-import">確認還原</button>
    </>}
    {(issue || (attempted && notice)) && <p className="problem" role="alert">{issue || notice}</p>}
  </Modal>;
}
