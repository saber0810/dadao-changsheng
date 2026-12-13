import { useEffect, useState } from "react";
// P7 original generated art (Runway/FLUX/Krea), transparent webp, whole-frame switching, contain, no distortion.
const base = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
const ART = new Proxy({}, { get: (_t, key: string) => `${base}art/${key}` }) as Record<string,string>;
export const sceneUrl = (name: string) => ART[`scenes/${name}-mid.webp`];
export const foxUrl = (level: number, reaction?: string | null) =>
  ART[level >= 5 && reaction ? `fox/stage-5-${reaction === "gift" ? "leap" : reaction === "feed" ? "howl" : "sleep"}.webp` : `fox/stage-${Math.min(5, Math.max(1, level))}.webp`];
const MONSTERS = ["white-mane-wolf","black-eagle","blackgold-lion","goldhorn-serpent","blackgold-qilin","blackgold-panther","armored-bear","black-dragon"];
export const monsterUrl = (stage: number, isBoss?: boolean) => ART[`monsters/${isBoss ? "blackgold-qilin" : MONSTERS[Math.abs(stage) % MONSTERS.length]}.webp`];
export function HeroSprite({ action = "idle", className }: { action?: string; className?: string }) {
  const frames = action === "hurt" || action === "victory" ? 4 : 8;
  const [f, setF] = useState(1);
  useEffect(() => {
    setF(1);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ms = action === "idle" ? 420 : 180;
    const id = setInterval(() => setF(v => (v % frames) + 1), ms);
    return () => clearInterval(id);
  }, [action, frames]);
  return <img className={className} src={ART[`hero/${action}/frame-0${f}.webp`]} alt="水墨修行者" draggable={false} />;
}
export const heroActionForPhase = (phase: string) =>
  phase === "skill" ? "cast" : phase === "player-strike" ? "attack" : phase === "enemy-strike" ? "hurt" : phase.includes("victory") ? "victory" : "idle";
