import type { GameState } from "./types";

/**
 * P1 battle presentation layer.
 *
 * Purely presentational: every phase is derived from real engine state
 * (battleClock scheduling) and real battle/loot log entries. Nothing here
 * feeds back into damage, drops, timing, or the save schema, so old saves
 * need no migration and balance is untouched.
 */

export type BattlePhase =
  | "idle"
  | "spawn"
  | "enemy-charge"
  | "enemy-strike"
  | "player-strike"
  | "skill"
  | "victory"
  | "boss-victory"
  | "retreat"
  | "next-enemy";

export type BattleEventKind =
  | "spawn"
  | "boss-spawn"
  | "player-strike"
  | "skill-strike"
  | "enemy-strike"
  | "victory"
  | "boss-victory"
  | "retreat"
  | "loot"
  | "item-loot";

export interface BattleEvent {
  id: string;
  time: number;
  kind: BattleEventKind;
  enemyName?: string;
  damage?: number;
  skillName?: string;
  cultivation?: number;
  stones?: number;
  itemName?: string;
  itemRarity?: string;
  stage?: number;
}

export interface BattleReward {
  cultivation: number;
  stones: number;
  itemName: string | null;
  itemRarity: string | null;
}

export interface BattlePresentation {
  phase: BattlePhase;
  /** Enemy counterattack is scheduled on the next engine tick. */
  chargeWarning: boolean;
  chargeIsBoss: boolean;
  /** Most recent real battle event inside its presentation window. */
  latestEvent: BattleEvent | null;
  /** Damage number to float over the enemy (player/skill strike). */
  enemyDamage: number | null;
  /** Damage number to float over the player (enemy counterattack). */
  playerDamage: number | null;
  skillName: string | null;
  victoryEnemyName: string | null;
  isBossVictory: boolean;
  reward: BattleReward | null;
  /** Seconds until the next auto-battle enemy spawns, when transitioning. */
  nextEnemyIn: number | null;
  nextStage: number;
  nextIsBoss: boolean;
}

type LogEntry = GameState["log"][number];

const STRIKE_WINDOW_MS = 1_100;
const SPAWN_WINDOW_MS = 1_200;
const VICTORY_WINDOW_MS = 4_500;
const RETREAT_WINDOW_MS = 4_500;

/** Parse one real engine log entry into a presentation event, if it is one. */
export function parseBattleLog(entry: LogEntry, skillNames: readonly string[]): BattleEvent | null {
  const text = entry.text;
  const base = { id: entry.id, time: entry.time };
  let m: RegExpMatchArray | null;

  if ((m = text.match(/^妖王現身：(.+)！$/))) {
    return { ...base, kind: "boss-spawn", enemyName: m[1] };
  }
  if ((m = text.match(/^遭遇敵人：(.+)！$/))) {
    return { ...base, kind: "spawn", enemyName: m[1] };
  }
  if ((m = text.match(/^妖王(.+)已伏誅！第 (\d+) 階試煉完成。$/))) {
    return { ...base, kind: "boss-victory", enemyName: m[1], stage: Number(m[2]) };
  }
  if ((m = text.match(/^(.+)落敗，戰鬥勝利。$/))) {
    return { ...base, kind: "victory", enemyName: m[1] };
  }
  if ((m = text.match(/^(.+)暫時佔上風。你退回安全處/))) {
    return { ...base, kind: "retreat", enemyName: m[1] };
  }
  if ((m = text.match(/^(.+)反擊，造成 (\d+) 點傷害。$/))) {
    return { ...base, kind: "enemy-strike", enemyName: m[1], damage: Number(m[2]) };
  }
  if ((m = text.match(/^(.+)命中(.+)，造成 (\d+) 點傷害。$/))) {
    const label = m[1];
    const isSkill = skillNames.includes(label);
    return {
      ...base,
      kind: isSkill ? "skill-strike" : "player-strike",
      enemyName: m[2],
      damage: Number(m[3]),
      skillName: isSkill ? label : undefined,
    };
  }
  if ((m = text.match(/^獲得 (\d+) 點修為與 (\d+) 枚靈石。$/))) {
    return { ...base, kind: "loot", cultivation: Number(m[1]), stones: Number(m[2]) };
  }
  if ((m = text.match(/^尋得(.+?)法器「(.+)」。$/))) {
    return { ...base, kind: "item-loot", itemRarity: m[1], itemName: m[2] };
  }
  return null;
}

function rewardForVictory(events: BattleEvent[], victory: BattleEvent): BattleReward | null {
  // Loot is logged in the same engine tick as the victory, so its entries
  // carry the same timestamp (newest-first order puts them above it).
  const sameTick = events.filter(
    (e) => (e.kind === "loot" || e.kind === "item-loot") && e.time === victory.time,
  );
  if (sameTick.length === 0) return null;
  const loot = sameTick.find((e) => e.kind === "loot");
  const item = sameTick.find((e) => e.kind === "item-loot");
  return {
    cultivation: loot?.cultivation ?? 0,
    stones: loot?.stones ?? 0,
    itemName: item?.itemName ?? null,
    itemRarity: item?.itemRarity ?? null,
  };
}

export function deriveBattlePresentation(state: GameState, now: number): BattlePresentation {
  const skillNames = state.skills.map((s) => s.name);
  const events = state.log
    .map((entry) => parseBattleLog(entry, skillNames))
    .filter((e): e is BattleEvent => e !== null);
  const recent = (kind: BattleEventKind[], windowMs: number) =>
    events.find((e) => kind.includes(e.kind) && now - e.time >= 0 && now - e.time < windowMs) ?? null;

  // Engine schedule: battleClock increments each second; the enemy
  // counterattacks when it lands on a multiple of 3. battleClock % 3 === 2
  // therefore means the counterattack is genuinely due next tick.
  const chargeWarning = Boolean(
    state.battle && state.autoBattle && state.battleClock % 3 === 2,
  );

  const victory = !state.battle ? recent(["victory", "boss-victory"], VICTORY_WINDOW_MS) : null;
  const retreat = recent(["retreat"], RETREAT_WINDOW_MS);
  const enemyStrike = state.battle ? recent(["enemy-strike"], STRIKE_WINDOW_MS) : null;
  const skillStrike = state.battle ? recent(["skill-strike"], STRIKE_WINDOW_MS) : null;
  const playerStrike = state.battle ? recent(["player-strike"], STRIKE_WINDOW_MS) : null;
  const spawn = state.battle ? recent(["spawn", "boss-spawn"], SPAWN_WINDOW_MS) : null;

  const nextEnemyIn =
    !state.battle && state.autoBattle && state.nextBattleIn > 0 ? state.nextBattleIn : null;

  let phase: BattlePhase = "idle";
  let latestEvent: BattleEvent | null = null;
  if (victory) {
    phase = victory.kind === "boss-victory" ? "boss-victory" : "victory";
    latestEvent = victory;
  } else if (retreat && !state.autoBattle) {
    phase = "retreat";
    latestEvent = retreat;
  } else if (enemyStrike) {
    phase = "enemy-strike";
    latestEvent = enemyStrike;
  } else if (skillStrike) {
    phase = "skill";
    latestEvent = skillStrike;
  } else if (playerStrike) {
    phase = "player-strike";
    latestEvent = playerStrike;
  } else if (spawn) {
    phase = "spawn";
    latestEvent = spawn;
  } else if (chargeWarning) {
    phase = "enemy-charge";
  } else if (nextEnemyIn !== null) {
    phase = "next-enemy";
  }

  const strikeOnEnemy = skillStrike ?? playerStrike;
  return {
    phase,
    chargeWarning,
    chargeIsBoss: Boolean(state.battle?.isBoss),
    latestEvent,
    enemyDamage: strikeOnEnemy?.damage ?? null,
    playerDamage: enemyStrike?.damage ?? null,
    skillName: skillStrike?.skillName ?? null,
    victoryEnemyName: victory?.enemyName ?? null,
    isBossVictory: victory?.kind === "boss-victory",
    reward: victory ? rewardForVictory(events, victory) : null,
    nextEnemyIn,
    nextStage: state.stage + 1,
    nextIsBoss: (state.stage + 1) % 5 === 0,
  };
}
