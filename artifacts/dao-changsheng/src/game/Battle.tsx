import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { BookOpen, ChevronRight, Shield, Sword } from "lucide-react";
import { HeroSprite, ItemIcon, ink, monsterUrl, usePreparedPoses } from "./ArtAssets";
import { deriveBattlePresentation } from "./battlePresentation";
import { combatStyles, creatureFor, regionFor } from "./motion";
import { enemyForStage } from "./engine";
import { useBattleMotion } from "./feedback";
import { Meter, number } from "./GameControls";
import { InkEffects } from "./InkEffects";
import { Backdrop, type WorldProps } from "./World";
import type { GameState } from "./types";

const atlases: Record<string, string> = {
  "white-mane-wolf": "wolf", spider: "spider", ape: "ape",
  "goldhorn-serpent": "serpent", "armored-bear": "bear",
};

export function Bestiary({state}: {state: GameState}) {
  return <>
    <p>每兩階換一種妖獸，每五階有妖王守關。歷練越深，對手越強。</p>
    <ol className="bestiary">
      {[0,2,4,6,8].map(stage => {
        const entry = enemyForStage({stage});
        const seen = state.stage >= stage;
        return <li key={stage} className={seen ? "" : "undiscovered"}>
          <img alt="" src={monsterUrl(entry.name)} loading="lazy" />
          <div><b>{seen ? entry.name : "未知妖獸"}</b>
            <span>{stage + 1} 階初見 · {state.stage > stage ? "已擊退" : seen ? "可挑戰" : "尚未遭遇"}</span></div>
        </li>;
      })}
    </ol>
  </>;
}

export function Battle({ctx, openBook}: {ctx: WorldProps; openBook: () => void}) {
  const {state, now, still, act, play, go} = ctx;
  const fx = deriveBattlePresentation(state, now);
  const style = combatStyles[state.path];
  const techniqueReady = usePreparedPoses(style, still);
  const {clip, meters} = useBattleMotion(state, still, techniqueReady, hit => {
    play(hit.movement === "skill" ? (style === "spell" ? "spell" : "strike") : hit.movement);
  });
  const won = !!fx.victoryEnemyName;
  const ending = won && (!clip || clip.movement === "finish");
  const region = regionFor(won ? Math.max(0, state.stage - 1) : state.stage);
  const preview = enemyForStage(state);
  const lastEnemy = useRef(state.battle);
  const cast = useRef<HTMLDivElement>(null);
  const previousMove = useRef(clip?.movement);
  useLayoutEffect(() => {
    // Different moves restart via CSS. Repeat hits can share a move name,
    // so rewind the actor tracks without discarding textures or the canvas.
    if (clip && previousMove.current === clip.movement) {
      for (const node of cast.current?.querySelectorAll(".combatant, .beast-frame") ?? []) {
        for (const animation of node.getAnimations()) animation.currentTime = 0;
      }
    }
    previousMove.current = clip?.movement;
  }, [clip]);
  useLayoutEffect(() => { if (state.battle) lastEnemy.current = state.battle; }, [state.battle]);
  const enemy = state.battle ?? preview;
  const name = fx.victoryEnemyName || enemy.name;
  const boss = won ? fx.isBossVictory : enemy.isBoss;
  const stage = won ? state.stage : state.stage + 1;
  const retaliating = clip?.movement === "counter";
  const heal = state.inventory.find(i => i.name === "回春丹" && i.quantity > 0);
  const duration = clip?.duration ?? 0;
  const contact = clip?.contact ?? 0;
  const tag = won ? "victory-arena" : state.battle ? "battle-arena" : "next-enemy-panel";
  const key = clip?.event.id || "ready";
  const data = atlases[creatureFor(name)];
  const reward = fx.reward;
  const retreat = fx.phase === "retreat";
  const isManual = state.battle && !state.autoBattle;
  const resolving = won && meters.enemy !== undefined;

  return <>
    <section className={`stage battle-arena ${boss ? "boss" : ""}`} data-testid={tag}
      aria-label={`第 ${stage} 階 · ${name}`} data-phase={fx.phase} data-style={style}>
      <Backdrop art={region.art}/>
      <div className="battle-location"><span>{region.name}</span><i/>第 {stage} 階{boss && <b>妖王</b>}</div>
      <div className="duel-meters">
        <Meter label={state.name} value={Math.ceil(meters.hero ?? state.hp)} max={state.maxHp} tone="hero-life" compact/>
        <span className="duel-seal">戰</span>
        {won && !lastEnemy.current ? <span className="defeated">{name} · 落敗</span> :
          <Meter label={name} value={meters.enemy ?? (won ? 0 : enemy.hp)} max={won ? lastEnemy.current!.maxHp : enemy.maxHp} tone="rose" compact/>}
      </div>
      <div className="combat-cast" data-move={clip?.movement ?? "ready"} data-charge={fx.chargeWarning || undefined}
        data-spawn={fx.phase === "spawn" || undefined} data-won={ending || undefined} ref={cast}
        style={{"--length": duration + "ms", "--contact": contact + "ms"} as CSSProperties}>
        <div className="home-actor">
          <div className="combatant">
            <HeroSprite eventId={clip?.event.id} school={style} pose={clip?.pose} still={still} duration={clip ? duration - (retaliating ? contact : 0) : undefined}
              delay={retaliating ? contact : 0}/>
          </div>
        </div>
        <div className={`away-actor ${data || "legacy"}`}>
          <div className="combatant">
            {data ? <span className="beast-frame" role="img" aria-label={name}
              style={{backgroundImage:`url("${ink(data + "-poses")}")`}}/> :
              <img className="old-beast" alt={name} src={monsterUrl(name)}/>}
          </div>
        </div>
        {!still && <InkEffects weather="arena" clip={clip} charge={fx.chargeWarning} style={style}/>}
        {clip?.event.damage !== undefined && <b key={key} className={`damage ${retaliating ? "taken" : ""}`}
          data-testid={retaliating ? "player-damage" : "enemy-damage"}>−{clip.event.damage}</b>}
        {clip?.event.skillName && <div key={"banner-"+key} className="cast-banner" data-testid="skill-cast">{clip.event.skillName}</div>}
      </div>
      {fx.chargeWarning && <span className="warning" role="status" data-testid="charge-warning">蓄勢 · 即將反擊</span>}
      {retreat && <div className="proclamation retreat-banner" data-testid="retreat-banner">
        <small>氣血已回復</small><b>暫退調息</b><span>試煉進度保留</span>
      </div>}
      {ending && <div className="proclamation win" data-testid="win-seal">
        <small>第 {state.stage} 階</small><b>{boss ? "妖王伏誅" : "勝"}</b>
      </div>}
      <div className="stage-caption">
        {resolving ? name : won ? `${name}已落敗` : <><Sword size={15}/>{enemy.attack}<Shield size={15}/>{enemy.defense}<i/>{enemy.title}</>}
      </div>
    </section>
    <section className="folio battle-folio"><div className="folio-core">
      <div className="folio-head">
        <div><small className="eyebrow">{resolving ? "迎戰中" : won ? "歷練收穫" : state.battle ? state.autoBattle ? "自動迎戰中" : "已暫停迎戰" : "山門歷練"}</small>
          <h1>{won && !resolving ? `通過第 ${stage} 階` : name}</h1></div>
        <button className="text-link" onClick={openBook}><BookOpen size={16}/>圖鑑</button>
      </div>
      {resolving ? <p className="story">{clip?.event.skillName ?? "最後一擊"}</p> : won && reward ? <div className="rewards" role="status" data-testid="reward-panel">
        <span>修為 <b>+{number(reward.cultivation)}</b></span><span><ItemIcon name="靈石"/>靈石 <b>+{number(reward.stones)}</b></span>
        {reward.itemName && <button className="drop-link" onClick={() => go("inventory", [...state.inventory].reverse().find(item => item.name === reward.itemName)?.id)} data-testid="drop-banner">
          <ItemIcon name={reward.itemName}/>{reward.itemRarity} · {reward.itemName}<ChevronRight size={16}/>
        </button>}
      </div> : state.battle ?
        <div className="skill-bar">{state.skills.map((skill, i) => {
          const remaining = Math.ceil(skill.cooldownRemaining);
          return <button key={i} className="skill" disabled={remaining > 0} data-testid={`button-skill-${skill.id}`}
            onClick={() => act({type:"battle.skill",skillId:skill.id})}>
            <ItemIcon name={state.path}/><span><b>{skill.name}</b>
              <small>{skill.multiplier} 倍攻擊{style === "body" ? " · 回血" : ""} · {skill.cooldown} 秒</small></span>
            <em>{remaining ? `${remaining} 秒` : "施放"}</em>
            {remaining > 0 && <i style={{width: `${100 * (1 - remaining / skill.cooldown)}%`}}/>}
          </button>;
        })}</div> :
        <p className="story">{boss ? "妖王守關，先備好回春丹再出戰。" : "每兩秒自動出招，妖獸每三秒反擊。手動施展絕招可加快取勝。"}</p>}
      {state.battle || state.autoBattle ?
        <div className="dual-actions battle-actions">
          <button className="outline use-medicine" data-testid="button-quick-heal" disabled={!heal || state.hp >= state.maxHp}
            onClick={() => heal && act({type:"inventory.use",itemId:heal.id})}>
            <ItemIcon name="回春丹"/>回春丹 × {heal?.quantity ?? 0}</button>
          <button className={state.autoBattle ? "outline" : "primary"} onClick={() => act({type:"battle.toggle"})}
            data-testid="button-toggle-autobattle">{state.autoBattle ? "暫停迎戰" : "繼續迎戰"}</button>
        </div> :
        <button className="primary" data-testid="button-start-battle" disabled={resolving} onClick={() => act({type:"battle.start"})}>
          {won ? "挑戰下一階" : "開始迎戰"}</button>}
      <p className="footnote" data-testid={fx.nextEnemyIn ? "next-enemy" : undefined}>
        {resolving ? null : fx.nextEnemyIn ? `${fx.nextEnemyIn} 秒後迎戰 · ${preview.name}` :
         isManual ? "普攻與反擊已暫停，仍可手動施展絕招。" :
         state.battle ? state.log.find(log => log.kind === "battle")?.text :
         won ? "收穫已放入行囊。" : "自動連戰可隨時暫停，進度會保留。"}
      </p>
    </div></section>
  </>;
}
