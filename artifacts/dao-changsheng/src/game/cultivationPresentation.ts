import { getBreakthroughRequirement, getRealmName, getTrainingRate } from "./engine";
import type { GameItem, GameState } from "./types";

/**
 * P2/P3 pure presentation layer. Everything derives from real engine
 * state/log events; nothing here mutates state, probabilities, costs,
 * drops or the save schema.
 */
export const MAJOR_REALM_STARTS = [10, 13, 16, 19, 22, 25];

export type CultivationPhase =
  | "idle" | "training" | "ready"
  | "breakthrough-success" | "breakthrough-major" | "breakthrough-blocked";

export interface CultivationPresentation {
  phase: CultivationPhase;
  progressPct: number;
  trainingRate: number;
  canBreakthrough: boolean;
  nextRealmName: string;
  nextIsMajor: boolean;
  missingCultivation: number;
  missingStones: number;
  eventId: string | null;
}

export function deriveCultivationPresentation(state: GameState, now: number): CultivationPresentation {
  const req = getBreakthroughRequirement(state.realmIndex);
  const canBreakthrough = state.cultivation >= req.cultivation && state.stones >= req.stones;
  const latest = state.log[0];
  const recent = latest && now - latest.time < 6_000 ? latest : null;
  let phase: CultivationPhase = canBreakthrough ? "ready" : state.training ? "training" : "idle";
  if (recent?.text.startsWith("突破成功！")) {
    phase = MAJOR_REALM_STARTS.includes(state.realmIndex) ? "breakthrough-major" : "breakthrough-success";
  } else if (recent && (recent.text.includes("尚未達到突破條件") || recent.text.includes("已臻飛昇之境"))) {
    phase = "breakthrough-blocked";
  }
  return {
    phase,
    progressPct: req.cultivation > 0 ? Math.max(0, Math.min(100, state.cultivation / req.cultivation * 100)) : 100,
    trainingRate: getTrainingRate(state),
    canBreakthrough,
    nextRealmName: getRealmName(state.realmIndex + 1),
    nextIsMajor: MAJOR_REALM_STARTS.includes(state.realmIndex + 1),
    missingCultivation: Math.max(0, Math.ceil(req.cultivation - state.cultivation)),
    missingStones: Math.max(0, req.stones - state.stones),
    eventId: recent?.id ?? null,
  };
}

export interface EquipmentComparison { attack: number; defense: number; maxHp: number; total: number }

export function compareEquipment(item: GameItem, equipped: GameItem | undefined): EquipmentComparison {
  const attack = (item.attack ?? 0) - (equipped?.attack ?? 0);
  const defense = (item.defense ?? 0) - (equipped?.defense ?? 0);
  const maxHp = (item.maxHp ?? 0) - (equipped?.maxHp ?? 0);
  return { attack, defense, maxHp, total: attack + defense + maxHp };
}

export interface LootPresentation {
  recentDrop: { name: string; rarity: string; tier: number; item: GameItem | null; comparison: EquipmentComparison | null } | null;
  recentlyEquipped: string | null;
  eventId: string | null;
}

const RARITY_TIER: Record<string, number> = { "凡品": 0, "良品": 1, "珍品": 2, "靈品": 3 };

export function deriveLootPresentation(state: GameState, now: number): LootPresentation {
  let recentDrop: LootPresentation["recentDrop"] = null;
  let recentlyEquipped: string | null = null;
  let eventId: string | null = null;
  for (const entry of state.log) {
    if (now - entry.time >= 8_000) break;
    const drop = entry.text.match(/^尋得(.+?)法器「(.+?)」。$/);
    if (drop && !recentDrop) {
      const item = [...state.inventory].reverse().find(i => i.name === drop[2]) ?? null;
      const equipped = item ? state.inventory.find(i => i.equipped && i.kind === item.kind && i.id !== item.id) : undefined;
      recentDrop = { name: drop[2], rarity: drop[1], tier: RARITY_TIER[drop[1]] ?? 0, item, comparison: item ? compareEquipment(item, equipped) : null };
      eventId = entry.id;
    }
    const equip = entry.text.match(/^已裝備「(.+?)」。$/);
    if (equip && !recentlyEquipped) { recentlyEquipped = equip[1]; eventId ??= entry.id; }
  }
  return { recentDrop, recentlyEquipped, eventId };
}
