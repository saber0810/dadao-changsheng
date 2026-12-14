export type CultivationPath = "劍修" | "法修" | "體修";

export type GameView =
  | "cultivation"
  | "battle"
  | "inventory"
  | "adventure"
  | "companion"
  | "settings";

export interface GameItem {
  id: string;
  name: string;
  kind: "weapon" | "armor" | "accessory" | "pill" | "material";
  rarity: "凡品" | "良品" | "珍品" | "靈品";
  description: string;
  quantity: number;
  attack?: number;
  defense?: number;
  maxHp?: number;
  equipped?: boolean;
}

export interface GameSkill {
  id: string;
  name: string;
  description: string;
  cooldown: number;
  cooldownRemaining: number;
  multiplier: number;
}

export interface EnemyState {
  name: string;
  title: string;
  maxHp: number;
  hp: number;
  attack: number;
  defense: number;
  isBoss: boolean;
}

export interface GameState {
  version: 1;
  createdAt: number;
  lastSeenAt: number;
  /** Monotonic watermark of the last settled offline period (optional: absent in old saves). */
  lastOfflineClaimAt?: number;
  /** Count of detected clock rollbacks / anomalies (optional: absent in old saves). */
  clockAnomalyCount?: number;
  /** True while a rollback episode is ongoing; count increments once per episode. */
  clockAnomalyActive?: boolean;
  /** Uncredited sub-second remainder in [0, 1000) ms, fractional allowed, carried between settlements. */
  subSecondRemainderMs?: number;
  name: string;
  path: CultivationPath;
  spiritRoot: string;
  realmIndex: number;
  cultivation: number;
  stones: number;
  stage: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  training: boolean;
  autoBattle: boolean;
  battle: EnemyState | null;
  battleClock: number;
  nextBattleIn: number;
  skills: GameSkill[];
  inventory: GameItem[];
  companion: {
    name: string;
    affection: number;
    level: number;
    lastInteractionAt: number;
  };
  /** Route ids map to the best completed lane sequence. Absent in pre-0.3 saves. */
  starBook?: import("./starChart").StarBook;
  adventure: {
    lastEvent: string;
    lastResult: string;
    cooldownUntil: number;
  };
  log: Array<{
    id: string;
    time: number;
    text: string;
    kind: "system" | "battle" | "loot" | "adventure" | "cultivation";
  }>;
}

export type GameAction =
  | { type: "training.toggle" }
  | { type: "breakthrough" }
  | { type: "battle.toggle" }
  | { type: "battle.start" }
  | { type: "battle.skill"; skillId: string }
  | { type: "inventory.equip"; itemId: string }
  | { type: "inventory.use"; itemId: string }
  | { type: "adventure.explore" }
  | { type: "star.finish"; course: number; path: string }
  | { type: "fox.pet" }
  | { type: "fox.feed" }
  | { type: "fox.gift" };

export interface GameUIProps {
  state: GameState | null;
  view: GameView;
  offlineSummary: { seconds: number; cultivation: number; stones: number } | null;
  onCreate: (name: string, path: CultivationPath) => void;
  onNavigate: (view: GameView) => void;
  onAction: (action: GameAction) => {cultivation: number; stones: number} | void;
  onExport: (asText?: boolean) => void;
  onImportFile: (contents: string) => boolean;
  backupText: string | null;
  onCloseBackup: () => void;
  onDismissOffline: () => void;
  onDismissNotice: () => void;
  notice?: string | null;
  localSaveFailed?: boolean;
}
