import { parseBattleLog, type BattleEvent } from "./battlePresentation";
import type { CultivationPath, GameState } from "./types";

export type Pose = "idle" | "attack" | "cast" | "technique" | "hurt" | "victory";
export type Movement = "strike" | "skill" | "counter" | "finish";
export interface Clip {
  event: BattleEvent;
  movement: Movement;
  pose: Pose;
  /** Both times are local to this clip. Game time never depends on them. */
  duration: number;
  contact: number;
}

export const poseFrames: Record<Pose, number[]> = {
  idle:    [0, .16, .31, .43, .55, .66, .76, .88],
  // Longer wind-up, quick transition into frames 5–6, hold, recovery.
  attack:  [0, .07, .19, .34, .41, .48, .70, .85],
  cast:    [0, .07, .18, .29, .38, .48, .66, .82],
  // Blade and body extend on drawing 7. The caster opens both palms on 8.
  technique: [0, .063, .139, .215, .31, .401, .48, .57, .64, .72, .82, .922],
  hurt:    [0, .24, .53, .75],
  victory: [0, .35, .62, .83],
};

const spellKeys = [0, .055, .126, .202, .279, .351, .418, .48, .604, .712, .81, .922];
export function timelineFor(pose: Pose, school?: string) {
  return pose === "technique" && school === "spell" ? spellKeys : poseFrames[pose];
}

export function frameAt(pose: Pose, progress: number, school?: string) {
  const next = timelineFor(pose,school).findIndex(start => start > progress);
  return next === -1 ? poseFrames[pose].length : Math.max(1, next);
}

/** Return only events added since the last render. The log is newest-first;
 * when a save is replaced or a tab wakes after a long gap we skip the backlog. */
export function freshEvents(state: GameState, previous: string | undefined, now: number) {
  if (!previous) return [];
  const end = state.log.findIndex(entry => entry.id === previous);
  if (end <= 0) return [];
  return state.log.slice(0, end).reverse().filter(e => now >= e.time && now - e.time < 1250);
}

export function battleClips(state: GameState, entries: GameState["log"], techniqueReady = true): Clip[] {
  const names = state.skills.map(s => s.name);
  const events = entries.filter(e => e.kind === "battle")
    .map(e => parseBattleLog(e, names)).filter((e): e is BattleEvent => e !== null);
  const clips: Clip[] = [];
  for (const event of events) {
    if (event.kind === "spawn" || event.kind === "boss-spawn") {
      clips.length = 0;
      continue;
    }
    const skill = event.kind === "skill-strike";
    if (skill || event.kind === "player-strike") {
      const follow = events.some(e => e.time === event.time && e.kind === "enemy-strike");
      const duration = follow ? 445 : skill ? 740 : 590;
      clips.push({event, movement: skill ? "skill" : "strike",
        pose: skill && techniqueReady ? "technique" : state.path === "法修" ? "cast" : "attack",
        duration, contact: Math.round(.48 * duration)});
    } else if (event.kind === "enemy-strike") {
      clips.push({event, movement: "counter", pose: "hurt", duration: 460, contact: 151});
    } else if (event.kind === "victory" || event.kind === "boss-victory") {
      clips.push({event, movement: "finish", pose: "victory", duration: 880, contact: 0});
    }
  }
  return clips;
}

export interface TimedClip extends Clip {
  heldEnemyHp?: number;
  heldHeroHp?: number;
}

/** Retain the last visible health until the corresponding drawing connects.
 * The engine has already saved its result. Never add overkill back to zero
 * or use a later attack to reconstruct an earlier bar. */
export function withImpactValues(before: GameState, after: GameState, clips: Clip[]): TimedClip[] {
  let enemy = before.battle?.hp;
  let hero = before.hp;
  return clips.map(clip => {
    const result: TimedClip = {...clip};
    if (clip.movement === "strike" || clip.movement === "skill") {
      if (enemy !== undefined && enemy > (after.battle?.hp ?? 0)) {
        result.heldEnemyHp = enemy;
        enemy = Math.max(0, enemy - (clip.event.damage ?? 0));
      }
      if (clip.movement === "skill" && after.path === "體修" && hero < after.hp) {
        result.heldHeroHp = hero;
        hero = after.hp;
      }
    } else if (clip.movement === "counter" && hero > after.hp) {
      result.heldHeroHp = hero;
      hero = Math.max(0, hero - (clip.event.damage ?? 0));
    }
    return result;
  });
}

export function heldMeters(sequence: TimedClip[], landed?: string) {
  const pending = sequence[0]?.event.id === landed ? sequence.slice(1) : sequence;
  return {
    enemy: pending.find(c => c.heldEnemyHp !== undefined)?.heldEnemyHp,
    hero: pending.find(c => c.heldHeroHp !== undefined)?.heldHeroHp,
  };
}

const creatures = [
  ["灰狼", "white-mane-wolf"], ["毒蛛", "spider"], ["山猿", "ape"],
  ["妖蟒", "goldhorn-serpent"], ["熊", "armored-bear"],
] as const;

/** The name is shared by previews, adventure encounters, bosses and old saves. */
export function creatureFor(name: string) {
  return creatures.find(([token]) => name.includes(token))?.[1] ?? "blackgold-qilin";
}
export const combatStyles: Record<CultivationPath, "sword" | "spell" | "body"> = {
  劍修: "sword", 法修: "spell", 體修: "body",
};

export const itemIcons: Record<string, number> = {
  青竹劍: 0, 素紋道袍: 1, 凝氣丹: 2, 回春丹: 3,
  靈果: 4, 青鋒長劍: 5, 雲紋護腕: 6, 溫玉佩: 7,
  玄鐵重刃: 8, 靈石: 9, 劍修: 5, 法修: 10, 體修: 11,
};

export const tailStages = [1, 2, 3, 5, 9] as const;
export const regions = [
  { name: "青崖山門", art: "battle" },
  { name: "浮玉林海", art: "forest" },
  { name: "寒潭祕境", art: "spirit-spring" },
  { name: "斷碑古道", art: "stone-wall" },
  { name: "沉霧幽谷", art: "monster-encounter" },
] as const;

export function regionFor(stage: number) {
  return regions[Math.floor(Math.max(0, stage) / 5) % regions.length];
}
