import { useEffect, useState, type CSSProperties } from "react";
import { creatureFor, frameAt, itemIcons, poseFrames, type Pose } from "./motion";
import type { FoxReaction } from "./companionPresentation";

const base = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
export const ink = (key: string) => `${base}ink/${key}.webp`;
const art = (key: string) => `${base}art/${key}.webp`;
export const sceneUrl = (name: string) => name === "retreat" ? ink(name) : art(`scenes/${name}-mid`);
export function monsterUrl(name: string) {
  const id = creatureFor(name);
  return id === "ape" || id === "spider" ? ink(id) : art(`monsters/${id}`);
}
export type School = "sword" | "body" | "spell";
const sheet = (style: School) => ink(style === "spell" ? "mage-forms" : style + "-forms");

export function preloadPoses(school: School) {
  const images = [ink("stances"), sheet(school)].map(url => {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    return image;
  });
  return () => { images.length = 0; };
}

export function HeroSprite({ school = "sword", pose = "idle", duration = 3350, delay = 0, still = false }: {
  school?: School; pose?: Pose; duration?: number; delay?: number; still?: boolean;
}) {
  const [frame, setFrame] = useState(delay ? 0 : 1);
  useEffect(() => {
    if (still) return;
    const frames = poseFrames[pose];
    const start = performance.now() + delay;
    let timer: number;
    function advance() {
      const elapsed = performance.now() - start;
      if (elapsed < 0) {
        timer = window.setTimeout(advance, -elapsed);
        return;
      }
      const fraction = elapsed / duration;
      const t = pose === "idle" ? fraction % 1 : Math.min(1, fraction);
      const index = frameAt(pose, t);
      setFrame(index);
      if (pose !== "idle" && index === frames.length) return;
      timer = window.setTimeout(advance, Math.max(8, ((frames[index] ?? 1) - t) * duration));
    }
    advance();
    return () => window.clearTimeout(timer);
  }, [pose, duration, delay, still]);
  const active = !still && frame > 0;
  const form = active && (pose === "attack" || pose === "cast");
  const index = !active ? 0 : form ? frame - 1 :
    pose === "idle" ? [0, 0, 1, 2, 3, 1, 0, 0][frame-1] :
    pose === "hurt" ? [4, 4, 5, 0][frame-1] : [6, 7, 6, 0][frame-1];
  const url = form ? sheet(school) : ink("stances");
  return <span role="img" aria-label="修行者" className="hero-frame" data-pose={pose} data-frame={frame}
    style={{backgroundImage: "url(" + url + ")", backgroundPosition: (index % 4) * 100 / 3 + "% " + Math.floor(index / 4) * 100 + "%"}}/>;
}

export const foxUrl = (level: number, reaction?: FoxReaction) =>
  art(level >= 5 && reaction ? `fox/stage-5-${reaction === "gift" ? "leap" : reaction === "feed" ? "howl" : "sleep"}`
    : `fox/stage-${Math.min(5, Math.max(1, level))}`);

export function FoxSprite({level, reaction, still}: {level: number; reaction?: FoxReaction; still: boolean}) {
  const [responding, setResponding] = useState(!!reaction);
  useEffect(() => {
    if (!reaction || still) return;
    const timeout = window.setTimeout(() => setResponding(false), 1320);
    return () => window.clearTimeout(timeout);
  }, [reaction, still]);
  const active = !still && responding ? reaction : null;
  return <span className={`fox-actor level-${level} ${active ? "fox-" + active : ""}`}>
    {level === 1
      ? <span className="cub-frames" role="img" aria-label="幼狐阿璃" />
      : <img alt="靈狐阿璃" draggable={false} src={foxUrl(level, active)} />}
  </span>;
}

export function ItemIcon({name, className = ""}: {name: string; className?: string}) {
  const position = itemIcons[name] ?? 7;
  return <span className={`relic ${className}`} aria-hidden="true" style={{
    backgroundPosition: `${(position % 4) * 100 / 3}% ${Math.floor(position / 4) * 50}%`,
  }} />;
}

export function Mark({index}: { index: number }) {
  const maskPosition = `${(index % 3) * 50}% ${Math.floor(index / 3) * 100}%`;
  return <span className="ink-mark" aria-hidden="true" style={{ maskPosition, WebkitMaskPosition: maskPosition } as CSSProperties} />;
}
