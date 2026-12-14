import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { creatureFor, itemIcons, timelineFor, type Pose } from "./motion";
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

const techniqueSheet = (school: School) => ink(school + "-skill");

/** Decode once upon entering combat. A slow or unavailable special atlas can
 * fall back to the basic pose for a full cast, never switching mid-motion. */
export function usePreparedPoses(school: School, still: boolean) {
  const [ready, setReady] = useState<School | null>(null);
  useEffect(() => {
    if (still) return;
    let active = true;
    const special = techniqueSheet(school);
    const images = [ink("stances"), sheet(school), special].map(url => {
      const image = new Image();
      image.decoding = "async";
      image.src = url;
      void image.decode?.().then(() => {
        if (active && url === special) setReady(school);
      }).catch(() => { /* Keep basic poses available if a sheet failed. */ });
      return image;
    });
    return () => { active = false; images.length = 0; };
  }, [school, still]);
  return ready === school;
}

const frames: Record<Pose, number[]> = {
  idle: [0, 0, 1, 2, 3, 2, 1, 0], attack: [0,1,2,3,4,5,6,7], cast: [0,1,2,3,4,5,6,7],
  technique: [0,1,2,3,4,5,6,7,8,9,10,11],
  hurt: [4,4,5,0], victory: [6,7,6,0],
};

/** Timing is authored against contact, independent of simulation and React.
 * The browser samples the atlas at the display's presentation clock. */
export function HeroSprite({ school = "sword", pose = "idle", duration = 3350, delay = 0, still = false, eventId }: {
  school?: School; pose?: Pose; duration?: number; delay?: number; still?: boolean; eventId?: string;
}) {
  const node = useRef<HTMLSpanElement>(null);
  const technique = !still && pose === "technique";
  const form = !still && (pose === "attack" || pose === "cast");
  const url = technique ? techniqueSheet(school) : form ? sheet(school) : ink("stances");
  useLayoutEffect(() => {
    const el = node.current;
    if (still || !el?.animate) return;
    const keys = timelineFor(pose,school).map((offset, i) => {
      const index = frames[pose][i];
      // The tip in the neighbouring cell slightly crosses the original trim.
      const clipPath = school === "sword" && form && index === 5 ?
        "polygon(0 0,100% 0,100% 100%,0 100%,0 38%,10% 38%,10% 24%,0 24%)" : "none";
      return {offset, easing:"step-end", clipPath,
        backgroundPosition:(index%4)*100/3+"% "+Math.floor(index/4)*(technique ? 50 : 100)+"%"};
    });
    const track = el.animate([...keys, {...keys[keys.length-1], offset:1}], {
      duration, delay, iterations:pose==="idle" ? Infinity : 1, fill:"forwards",
    });
    return () => track.cancel();
  }, [pose, school, duration, delay, still, form, technique, eventId]);
  return <span ref={node} role="img" aria-label="修行者" className="hero-frame" data-pose={pose}
    style={{backgroundImage: "url(" + url + ")", backgroundSize:technique ? "400% 300%" : undefined}}/>;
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
