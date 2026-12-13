import { tailStages } from "./motion";
import type { GameState } from "./types";

/**
 * P5 pure presentation layer for 靈狐/靈獸. Petting/feeding/gifting are
 * real existing engine actions (fox.pet / fox.feed / fox.gift) with real
 * affection effects; this layer only derives display from
 * `state.companion` and real interaction log lines. It adds no economy,
 * probability or save-schema change.
 *
 * Engine facts used: affection 0–100; level = min(5, 1+floor(affection/25))
 * recomputed on interaction; interaction cooldown 8s.
 */
export type FoxReaction = "pet" | "feed" | "gift" | null;

export interface CompanionPresentation {
  level: number;
  affection: number;
  /** Affection tier label from real affection value. */
  tierLabel: string;
  /** Tail artwork grows through 1, 2, 3, 5 and 9. Saved ranks still run from 1 to 5. */
  tailCount: number;
  /** Stage ornaments unlocked by real level. */
  ornaments: { halo: boolean; bell: boolean; foreheadMark: boolean; aura: boolean };
  /** Affection needed for next level, null at max level. */
  nextLevelAt: number | null;
  affectionToNext: number | null;
  /** 0–100 progress within the current level band. */
  levelProgressPct: number;
  reaction: FoxReaction;
  reactionText: string | null;
  eventId: string | null;
  interactionCooldownSec: number;
  canInteract: boolean;
}

const REACTION_TEXTS: Array<{ reaction: Exclude<FoxReaction, null>; text: string }> = [
  { reaction: "pet", text: "你輕撫阿璃的耳尖，牠愉快地蹭了蹭你的手。" },
  { reaction: "feed", text: "阿璃吃下靈果，尾巴歡快地搖了起來。" },
  { reaction: "gift", text: "你送上靈玉小鈴，阿璃親暱地跟在身旁。" },
];

export function affectionTierLabel(affection: number): string {
  if (affection >= 100) return "生死相依";
  if (affection >= 70) return "心意相通";
  if (affection >= 35) return "已熟悉彼此";
  return "尚待培養情誼";
}

export function deriveCompanionPresentation(state: GameState, now: number): CompanionPresentation {
  const { affection, level, lastInteractionAt } = state.companion;
  const clampedLevel = Math.max(1, Math.min(5, level));
  const nextLevelAt = clampedLevel >= 5 ? null : clampedLevel * 25;
  const bandStart = (clampedLevel - 1) * 25;
  const levelProgressPct = nextLevelAt === null
    ? 100
    : Math.max(0, Math.min(100, (affection - bandStart) / 25 * 100));

  let reaction: FoxReaction = null;
  let reactionText: string | null = null;
  let eventId: string | null = null;
  for (const entry of state.log) {
    if (entry.time > now || entry.time < lastInteractionAt || now - entry.time >= 8_000) continue;
    const match = REACTION_TEXTS.find(r => r.text === entry.text);
    if (match) {
      reaction = match.reaction;
      reactionText = entry.text;
      eventId = entry.id;
      break;
    }
  }

  const cooldownMs = Math.max(0, 8_000 - (now - lastInteractionAt));
  return {
    level: clampedLevel,
    affection,
    tierLabel: affectionTierLabel(affection),
    tailCount: tailStages[clampedLevel - 1],
    ornaments: {
      halo: clampedLevel >= 2,
      bell: clampedLevel >= 3,
      foreheadMark: clampedLevel >= 4,
      aura: clampedLevel >= 5,
    },
    nextLevelAt,
    affectionToNext: nextLevelAt === null ? null : Math.max(0, nextLevelAt - affection),
    levelProgressPct,
    reaction,
    reactionText,
    eventId,
    interactionCooldownSec: Math.ceil(cooldownMs / 1000),
    canInteract: cooldownMs === 0,
  };
}
