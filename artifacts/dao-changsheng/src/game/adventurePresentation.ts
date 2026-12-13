import type { GameState } from "./types";

/**
 * P4 pure presentation layer for 遊歷/奇遇. Everything derives from real
 * engine state (`state.adventure`) and real `adventure` log entries.
 * Nothing here mutates state, probabilities, rewards or the save schema.
 *
 * Engine reality check: the engine keeps only the latest event in
 * `state.adventure` plus the shared log (capped at 60 entries). There is
 * no dedicated encounter-history record, so history below is exactly the
 * adventure entries still present in the real log — never fabricated.
 */
export type AdventureCategory = "enemy" | "resource" | "special" | "none";

export interface AdventureEventInfo {
  title: string;
  category: Exclude<AdventureCategory, "none">;
  categoryLabel: string;
  seal: string;
  result: string;
  /** Reward text parsed from the real result string, e.g. "修為 +42". */
  rewardLabel: string | null;
}

export interface AdventureHistoryEntry extends AdventureEventInfo {
  id: string;
  time: number;
}

export interface AdventurePresentation {
  category: AdventureCategory;
  latest: AdventureEventInfo | null;
  /** True when the latest adventure log entry is fresh (<8s) → animate. */
  justHappened: boolean;
  eventId: string | null;
  history: AdventureHistoryEntry[];
  cooldownRemainingSec: number;
  /** 0–100, share of the engine's 30s explore cooldown already elapsed. */
  cooldownElapsedPct: number;
  blockedByBattle: boolean;
  canExplore: boolean;
}

const EVENT_META: Record<string, { category: AdventureEventInfo["category"]; categoryLabel: string; seal: string }> = {
  "妖獸突襲": { category: "enemy", categoryLabel: "遇敵", seal: "敵" },
  "靈泉悟道": { category: "resource", categoryLabel: "獲得資源", seal: "泉" },
  "石壁遺藏": { category: "resource", categoryLabel: "獲得資源", seal: "藏" },
  "林間靈果": { category: "special", categoryLabel: "特殊事件", seal: "果" },
};

export function parseAdventureReward(title: string, result: string): string | null {
  if (title === "靈泉悟道") {
    const m = result.match(/修為增加\s*(\d+)\s*點/);
    return m ? `修為 +${m[1]}` : null;
  }
  if (title === "石壁遺藏") {
    const m = result.match(/藏著\s*(\d+)\s*枚靈石/);
    return m ? `靈石 +${m[1]}` : null;
  }
  if (title === "林間靈果") return "靈果 +1";
  if (title === "妖獸突襲") return "進入戰鬥";
  return null;
}

export function describeAdventureEvent(title: string, result: string): AdventureEventInfo | null {
  const meta = EVENT_META[title];
  if (!meta) return null;
  return {
    title,
    category: meta.category,
    categoryLabel: meta.categoryLabel,
    seal: meta.seal,
    result,
    rewardLabel: parseAdventureReward(title, result),
  };
}

/** Parse a real adventure log line "標題：結果" into event info, or null. */
export function parseAdventureLog(text: string): AdventureEventInfo | null {
  const sep = text.indexOf("：");
  if (sep <= 0) return null;
  return describeAdventureEvent(text.slice(0, sep), text.slice(sep + 1));
}

export const EXPLORE_COOLDOWN_MS = 30_000;

export function deriveAdventurePresentation(state: GameState, now: number): AdventurePresentation {
  const latest = state.adventure.lastEvent
    ? describeAdventureEvent(state.adventure.lastEvent, state.adventure.lastResult)
    : null;
  const history: AdventureHistoryEntry[] = [];
  for (const entry of state.log) {
    if (entry.kind !== "adventure") continue;
    const info = parseAdventureLog(entry.text);
    if (info) history.push({ ...info, id: entry.id, time: entry.time });
    if (history.length >= 8) break;
  }
  const newest = history[0] ?? null;
  const cooldownRemainingMs = Math.max(0, state.adventure.cooldownUntil - now);
  const blockedByBattle = state.battle !== null;
  return {
    category: latest?.category ?? "none",
    latest,
    justHappened: newest !== null && now >= newest.time && now - newest.time < 8_000,
    eventId: newest?.id ?? null,
    history,
    cooldownRemainingSec: Math.ceil(cooldownRemainingMs / 1000),
    cooldownElapsedPct: Math.max(0, Math.min(100, (1 - cooldownRemainingMs / EXPLORE_COOLDOWN_MS) * 100)),
    blockedByBattle,
    canExplore: cooldownRemainingMs === 0 && !blockedByBattle,
  };
}
