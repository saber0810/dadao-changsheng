import { useEffect, useState } from "react";
import type { SVGProps } from "react";

type ArtProps = SVGProps<SVGSVGElement> & { className?: string };
type HeroAction = "idle" | "attack" | "cast" | "hurt" | "victory";
type SceneKind = "cultivation" | "breakthrough" | "battle" | "spirit-spring" | "stone-wall" | "monster-encounter" | "forest";

/**
 * Original in-repo vector art system. All illustrations are authored as scalable,
 * layered SVG so they never depend on missing remote image paths or external hosts.
 * Motion is presentation-only and respects prefers-reduced-motion.
 */
export function HeroSprite({ action = "idle", className }: { action?: string; className?: string }) {
  const [frame, setFrame] = useState(0);
  const safeAction = (["idle", "attack", "cast", "hurt", "victory"].includes(action) ? action : "idle") as HeroAction;
  useEffect(() => {
    setFrame(0);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const count = safeAction === "victory" ? 4 : 3;
    const delay = safeAction === "idle" ? 780 : 155;
    const timer = window.setInterval(() => setFrame(v => (v + 1) % count), delay);
    return () => window.clearInterval(timer);
  }, [safeAction]);
  return (
    <svg className={`art-hero art-hero-${safeAction} ${className ?? ""}`} data-frame={frame} viewBox="0 0 360 520" role="img" aria-label="月白青墨法衣的修行者" preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="hero-robe" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f5f0df"/><stop offset=".46" stopColor="#b8c9bd"/><stop offset="1" stopColor="#334c4a"/></linearGradient>
        <linearGradient id="hero-shadow" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#607e75"/><stop offset="1" stopColor="#172e35"/></linearGradient>
        <linearGradient id="hero-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f3df9d"/><stop offset=".5" stopColor="#a77a36"/><stop offset="1" stopColor="#e8cb83"/></linearGradient>
        <radialGradient id="hero-aura"><stop stopColor="#d8e9d8" stopOpacity=".7"/><stop offset="1" stopColor="#d8e9d8" stopOpacity="0"/></radialGradient>
        <filter id="hero-soft"><feGaussianBlur stdDeviation="7"/></filter>
      </defs>
      <ellipse cx="182" cy="467" rx="118" ry="23" fill="#203b38" opacity=".15" filter="url(#hero-soft)"/>
      <ellipse cx="180" cy="246" rx="145" ry="180" fill="url(#hero-aura)" opacity=".65"/>
      <g className="hero-ribbons" fill="none" strokeLinecap="round">
        <path d="M188 80C75 45 75 145 20 170c55-5 90-28 115-57" stroke="#8daea4" strokeWidth="9" opacity=".85"/>
        <path d="M194 88C286 58 285 142 338 155c-47 8-81-5-111-37" stroke="#d7d8c8" strokeWidth="7" opacity=".9"/>
        <path d="M151 196C63 226 72 326 18 355c61-8 102-54 127-106" stroke="#9cb9ad" strokeWidth="5" opacity=".8"/>
      </g>
      <g className="hero-body">
        <path d="M142 178c-31 18-53 59-67 112l-32 123c43 28 91 36 142 30 53 8 103-4 145-32l-40-132c-11-48-33-84-66-102Z" fill="url(#hero-shadow)" stroke="#253d3c" strokeWidth="5"/>
        <path d="M147 185 95 401l72 49 16-188 36 189 75-52-64-215-39-22Z" fill="url(#hero-robe)" stroke="#647f74" strokeWidth="3"/>
        <path d="m167 203 17 62 17-62 29 13-25 88 17 145-39 25-15-150-16 150-42-24 27-145-24-90Z" fill="#f3efdf" stroke="#aab9a8" strokeWidth="2"/>
        <path d="M104 253c-36 15-58 52-67 102 23 15 49 15 76 0l29-81m117-21c37 14 59 48 74 97-24 20-51 20-79 1l-28-80" fill="#c6d5c8" stroke="#526d63" strokeWidth="4"/>
        <path d="m80 347 42 21-19 45-43-21Zm202-3-41 24 19 44 42-24Z" fill="#334e4a" stroke="#a78a55" strokeWidth="3"/>
        <path d="M118 205q62 44 124 0M106 231q74 48 149 0" fill="none" stroke="url(#hero-gold)" strokeWidth="3"/>
        <path d="M154 220 180 245 207 220" fill="none" stroke="#a8864e" strokeWidth="4"/>
        <path d="M178 244v132" stroke="#b08a4b" strokeWidth="3"/>
        <path d="M173 278h14m-14 18h14m-14 18h14" stroke="#a9874e" strokeWidth="2"/>
        <path d="M105 386 88 474l42 13 44-66m82-35 23 83-43 12-44-66" fill="#243a3a" stroke="#a58b5a" strokeWidth="4"/>
        <path d="m87 470 43 12-6 18-51 1Zm151 11 44-12 12 18-52 9Z" fill="#182b30" stroke="#a88a54" strokeWidth="3"/>
      </g>
      <g className="hero-head">
        <path d="M146 117c-4-39 18-68 49-68 36 0 55 28 48 70l-12 47-67 1Z" fill="#e8d7c1" stroke="#574b43" strokeWidth="3"/>
        <path d="M137 116c-13-52 12-91 58-91 40 0 63 30 51 87-12-22-28-37-54-39-16 23-34 39-55 43Z" fill="#202c2d"/>
        <path d="M149 74c-28-24-22-49-8-64m31 51c-8-30 4-47 22-57m21 57c23-23 23-43 13-59" fill="none" stroke="#263536" strokeWidth="10" strokeLinecap="round"/>
        <path d="M174 126q20 11 40-1" fill="none" stroke="#8c6758" strokeWidth="2.5" strokeLinecap="round"/>
        <path d="M165 108h10m35 0h10" stroke="#443d37" strokeWidth="3" strokeLinecap="round"/>
        <path d="M181 139q9 5 18 0" fill="none" stroke="#a36f60" strokeWidth="2"/>
        <path d="M190 44v-23m-16 19 16-12 16 12" fill="none" stroke="url(#hero-gold)" strokeWidth="4"/>
        <path d="M166 45q24-22 49 0" fill="none" stroke="#d6bc7e" strokeWidth="3"/>
        <circle cx="190" cy="35" r="6" fill="#83a99d" stroke="#e7d49b" strokeWidth="2"/>
      </g>
      <g className="hero-weapon" fill="none" strokeLinecap="round">
        <path d="M272 286 325 94" stroke="#8a7049" strokeWidth="8"/>
        <path d="m325 94 13-39 3 43-14 31-7-10Z" fill="#d9e9e3" stroke="#8ca89c" strokeWidth="3"/>
        <path d="m265 302 18-2" stroke="#c5a66c" strokeWidth="9"/>
        <path d="M310 125 286 214" stroke="#f2e6bd" strokeWidth="2" opacity=".9"/>
      </g>
      <g fill="#c5a35d"><circle cx="74" cy="185" r="3"/><circle cx="292" cy="192" r="2.5"/><circle cx="48" cy="300" r="2"/><circle cx="315" cy="350" r="3"/></g>
    </svg>
  );
}

export function FoxSprite({ level = 1, reaction }: { level?: number; reaction?: string | null }) {
  const tails = Math.max(1, Math.min(9, level >= 5 ? 9 : level * 2 - 1));
  return (
    <svg className={`art-fox fox-stage-${Math.min(5, level)} fox-react-${reaction ?? "idle"}`} viewBox="0 0 420 300" role="img" aria-label={`靈狐阿璃，第${level}階`} preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id="fox-fur" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fffdf3"/><stop offset=".6" stopColor="#d9e3d9"/><stop offset="1" stopColor="#9eafa7"/></linearGradient><linearGradient id="fox-tail" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f8f4e8"/><stop offset=".7" stopColor="#b5c9c0"/><stop offset="1" stopColor="#b58c54"/></linearGradient></defs>
      <ellipse cx="210" cy="263" rx="145" ry="18" fill="#203a35" opacity=".12"/>
      <g className="fox-tails" fill="url(#fox-tail)" stroke="#8da69a" strokeWidth="3">
        {Array.from({length:tails},(_,i)=>{const a=(-110+(220/Math.max(1,tails-1))*i)*Math.PI/180;const x=205+Math.cos(a)*90;const y=158+Math.sin(a)*78;return <path key={i} d={`M205 205 Q${x-40} ${y-55} ${x} ${y-70} Q${x+42} ${y-40} 220 218Z`} />;})}
      </g>
      <g className="fox-body">
        <path d="M150 213q-24-50 11-88 36-40 91-15 42 19 38 72-3 45-47 60-54 17-93-29Z" fill="url(#fox-fur)" stroke="#7f998d" strokeWidth="4"/>
        <path d="M164 144 145 70l61 42m42-2 56-43-13 82" fill="#f4f1e7" stroke="#849c91" strokeWidth="5" strokeLinejoin="round"/>
        <path d="m155 81 24 39-24-7Zm129-1-22 40 21-9Z" fill="#bd8178"/>
        <path d="M178 157q31-28 63 0 18 24-1 48-31 27-63 0-17-22 1-48Z" fill="#f8f4e9"/>
        <path d="M184 157h8m38 0h8" stroke="#46544e" strokeWidth="6" strokeLinecap="round"/>
        <path d="m205 177 8 6 8-6-8-8Z" fill="#9b625c"/>
        <path d="M205 190q8 8 16 0" fill="none" stroke="#a56e65" strokeWidth="2"/>
        <path d="M191 117q19-15 38 0" fill="none" stroke="#c6a76c" strokeWidth="4"/>
        <circle cx="213" cy="119" r="8" fill="#8db9b0" stroke="#e8d9a6" strokeWidth="3"/>
        <path d="M180 226q28 14 57 0" fill="none" stroke="#a58c5e" strokeWidth="3"/>
      </g>
      {level>=2&&<circle cx="213" cy="75" r="29" fill="none" stroke="#b99b61" strokeWidth="3" strokeDasharray="3 7"/>}
      {level>=3&&<path d="m196 139 17-13 17 13-17 13Z" fill="#b88f51" opacity=".9"/>}
      {level>=4&&<g fill="#c7a85f"><circle cx="116" cy="112" r="4"/><circle cx="305" cy="119" r="4"/><circle cx="103" cy="187" r="3"/></g>}
      {level>=5&&<g fill="none" stroke="#a9cfc4" strokeWidth="4" opacity=".9"><path d="M80 220q-42-72 12-122 32-28 62-5m114-1q55-18 79 28 23 44-7 85"/><circle cx="213" cy="56" r="39" strokeDasharray="4 8"/></g>}
      <g fill="#c4a15e"><circle cx="135" cy="215" r="3"/><circle cx="294" cy="205" r="2.5"/></g>
    </svg>
  );
}

export function MonsterSprite({ stage = 1, isBoss = false }: { stage?: number; isBoss?: boolean }) {
  const boss = isBoss || stage % 5 === 0;
  return (
    <svg className={`art-monster ${boss ? "monster-boss" : ""}`} viewBox="0 0 360 280" role="img" aria-label={boss ? "黑金山域妖王" : "山野妖獸"} preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id="beast-hide" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#66766c"/><stop offset=".5" stopColor="#273d3a"/><stop offset="1" stopColor="#111f25"/></linearGradient><linearGradient id="beast-fire"><stop stopColor="#f0d38c"/><stop offset="1" stopColor="#9c3f2d"/></linearGradient></defs>
      <ellipse cx="180" cy="250" rx="125" ry="15" fill="#111f22" opacity=".2"/>
      <g className="beast-smoke" fill="#52675d" opacity=".3"><path d="M28 183q-36-55 18-86-10 41 22 52Zm272-31q53-44 28-91 48 64-5 112Z"/></g>
      <g fill="url(#beast-hide)" stroke="#172d2e" strokeWidth="6" strokeLinejoin="round">
        <path d="M63 191q-18-71 45-111 59-39 130-8 61 26 65 93l-27 49-53 27-104-2-45-28Z"/>
        <path d="m90 115-31-66 73 42m113-8 61-50-13 85" fill="#819084"/>
        <path d="m102 196-24 55 42 2 33-52m95-2 34 50 39-8-39-68" fill="#2c423d"/>
        <path d="M139 148q41 31 83-1" fill="none" stroke="#d6c9aa" strokeWidth="9"/>
      </g>
      <g fill="url(#beast-fire)" stroke="#8b4a35" strokeWidth="3"><path d="m100 86-26-38 40 17Zm152-11 34-41-9 56Z"/><path d="M52 148q-29-26-17-57 8 29 36 30m244 3q35-19 29-54 15 51-17 73Z" opacity=".8"/></g>
      <path d="M127 143h18m68 0h18" stroke="#f5d990" strokeWidth="8" strokeLinecap="round"/>
      <path d="M166 174q18 13 36 0" fill="none" stroke="#d8c8a8" strokeWidth="5"/>
      <path d="m167 183-9 20m34-20 10 20" stroke="#e2d6bc" strokeWidth="4"/>
      {boss&&<g fill="none" stroke="#d7b46b" strokeWidth="4"><circle cx="180" cy="135" r="104" strokeDasharray="3 10"/><path d="M180 18v26m-13-13h26"/></g>}
      <g fill="#b99555"><circle cx="55" cy="214" r="3"/><circle cx="306" cy="208" r="3"/></g>
    </svg>
  );
}

export function SceneArt({ kind = "forest" }: { kind?: SceneKind }) {
  const night = kind === "battle" || kind === "monster-encounter";
  const sacred = kind === "breakthrough" || kind === "spirit-spring";
  return (
    <svg className={`art-scene scene-${kind}`} viewBox="0 0 1200 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor={night?"#1b3039":"#dce5d8"}/><stop offset=".62" stopColor={night?"#536d6a":"#c5d4c6"}/><stop offset="1" stopColor="#e8e1cf"/></linearGradient><linearGradient id="scene-mountain" x1="0" y1="0" x2="0" y2="1"><stop stopColor={night?"#526d69":"#829b8a"}/><stop offset="1" stopColor={night?"#172e34":"#415f52"}/></linearGradient><radialGradient id="scene-moon"><stop stopColor={sacred?"#fff2c5":"#f5edcf"} stopOpacity=".95"/><stop offset="1" stopColor="#f5edcf" stopOpacity="0"/></radialGradient></defs>
      <rect width="1200" height="620" fill="url(#scene-sky)"/>
      <circle cx="850" cy="155" r="170" fill="url(#scene-moon)"/><circle cx="850" cy="155" r="64" fill="#f0e8cc" opacity=".65"/>
      <g fill="#f6f3e7" opacity=".55"><path d="M0 300q120-60 245-8t255-12 255 18 250-22 195 8v95H0Z"/><path d="M0 370q180-44 330-3t290-7 290 15 290-12v92H0Z" opacity=".6"/></g>
      <g fill="url(#scene-mountain)" opacity=".72"><path d="m0 420 160-210 104 116 173-230 177 235 142-164 172 226 125-139 147 166v200H0Z"/><path d="m0 480 180-155 105 81 150-134 164 148 145-98 178 135 130-75 148 104v134H0Z" opacity=".9"/></g>
      <g fill="#253e39" opacity=".78"><path d="M0 520q90-90 175-15 80-105 167-2 90-80 165 15 95-100 190-9 90-78 175 10 100-98 190 0 75-54 168 12v89H0Z"/></g>
      <g stroke="#e5e6d7" strokeWidth="3" fill="none" opacity=".55"><path d="M165 270q40-65 76-3m180-67q38-68 75-4m245 58q30-48 58-4m155 54q38-61 72-3"/></g>
      {kind==="battle"&&<g fill="none" stroke="#c5a56a" strokeWidth="3" opacity=".75"><circle cx="600" cy="500" r="115"/><circle cx="600" cy="500" r="85" strokeDasharray="5 12"/><path d="M600 360v280M460 500h280M500 400l200 200m0-200L500 600"/></g>}
      {kind==="breakthrough"&&<path d="M600 620 550 210l50-105 50 105Z" fill="#e6cf8b" opacity=".16"/ >}
      {kind==="spirit-spring"&&<ellipse cx="600" cy="530" rx="260" ry="54" fill="#9fd4c9" opacity=".35"/>}
      {kind==="stone-wall"&&<g stroke="#c4b99f" strokeWidth="9" opacity=".5"><path d="M800 290h250v260H800Zm0 80h250m-130-80v260"/></g>}
      {kind==="forest"&&<g fill="#203a32"><path d="M80 500q-15-130 30-210 40 70 25 210Zm55-100q-60-40-75-95 55 13 75 95Zm-10 55q70-55 94-110-5 75-94 110Zm980 45q-15-145 28-225 42 77 28 225Zm-2-100q-57-48-66-108 52 21 66 108Zm-5 54q70-51 95-108-6 75-95 108Z"/></g>}
      {kind==="monster-encounter"&&<g fill="#8d4c3c" opacity=".2"><path d="M450 620q-55-190 60-245 85 70 38 245Zm230 0q-25-170 70-220 65 80 28 220Z"/></g>}
      {sacred&&<g fill="#e8d29b" opacity=".7"><circle cx="600" cy="280" r="5"/><circle cx="545" cy="350" r="3"/><circle cx="660" cy="390" r="4"/><circle cx="730" cy="290" r="3"/></g>}
    </svg>
  );
}

export function SkillEffect({ kind = "sword" }: { kind?: "sword" | "spell" | "impact" | "breakthrough" }) {
  return <svg className={`art-skill-fx fx-${kind}`} viewBox="0 0 360 220" aria-hidden="true">
    <defs><linearGradient id="fx-jade"><stop stopColor="#e9f5df" stopOpacity="0"/><stop offset=".5" stopColor="#b9e5d6"/><stop offset="1" stopColor="#e9f5df" stopOpacity="0"/></linearGradient></defs>
    {kind==="sword"&&<g fill="none" strokeLinecap="round"><path d="M18 184Q160 35 342 22" stroke="url(#fx-jade)" strokeWidth="24"/><path d="M28 194Q170 45 345 28" stroke="#f1e6bf" strokeWidth="4"/><path d="M80 180 52 205m112-96-8 35m102-83 18-25" stroke="#d9c18a" strokeWidth="3"/></g>}
    {kind==="spell"&&<g fill="none" stroke="#9dd4ca" strokeWidth="4"><circle cx="180" cy="110" r="72" strokeDasharray="5 8"/><circle cx="180" cy="110" r="46"/><path d="M180 12v196M82 110h196M112 42l136 136m0-136L112 178"/></g>}
    {kind==="impact"&&<g fill="none" stroke="#e8d7b1" strokeWidth="5"><path d="m180 12 12 65 58-35-35 58 74 10-74 12 35 58-58-35-12 65-12-65-58 35 35-58-74-12 74-10-35-58 58 35Z"/><circle cx="180" cy="110" r="20"/></g>}
    {kind==="breakthrough"&&<g fill="none" stroke="#e9d39b" strokeWidth="5"><ellipse cx="180" cy="190" rx="125" ry="20"/><ellipse cx="180" cy="190" rx="84" ry="12"/><path d="M180 185V18m-40 65 40-65 40 65m-63 31 23-30 23 30"/></g>}
  </svg>;
}

export const heroActionForPhase = (phase: string) =>
  phase === "skill" ? "cast" : phase === "player-strike" ? "attack" : phase === "enemy-strike" ? "hurt" : phase.includes("victory") ? "victory" : "idle";
