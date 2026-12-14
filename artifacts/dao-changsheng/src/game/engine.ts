import { courses, credit, validBook } from "./starChart";
import type {
  CultivationPath,
  EnemyState,
  GameAction,
  GameItem,
  GameSkill,
  GameState,
} from "./types";

const ROOTS = [
  { name: "天靈根", weight: 10, rate: 1.7 },
  { name: "雙靈根", weight: 32, rate: 1.3 },
  { name: "三靈根", weight: 58, rate: 1 },
] as const;

export const PATHS: Record<
  CultivationPath,
  { hp: number; attack: number; defense: number; training: number; skill: GameSkill }
> = {
  劍修: {
    hp: 100,
    attack: 20,
    defense: 7,
    training: 1,
    skill: {
      id: "sword",
      name: "劍氣縱橫",
      description: "凝氣為刃，造成 2.2 倍攻擊傷害。",
      cooldown: 8,
      cooldownRemaining: 0,
      multiplier: 2.2,
    },
  },
  法修: {
    hp: 90,
    attack: 22,
    defense: 4,
    training: 1.12,
    skill: {
      id: "spell",
      name: "五行靈爆",
      description: "引動五行靈力，造成 2.5 倍攻擊傷害。",
      cooldown: 10,
      cooldownRemaining: 0,
      multiplier: 2.5,
    },
  },
  體修: {
    hp: 120,
    attack: 16,
    defense: 12,
    training: 0.92,
    skill: {
      id: "body",
      name: "崩山拳",
      description: "以肉身撼山，造成 1.8 倍攻擊傷害並回復少量氣血。",
      cooldown: 7,
      cooldownRemaining: 0,
      multiplier: 1.8,
    },
  },
};

/**
 * Trusted item catalog: every item the game can ever produce, with its exact
 * kind/rarity/stats. Save validation checks inventory against this catalog
 * instead of trusting per-item numbers under a loose cap, so editing a
 * weapon's attack to 1,000 (or grafting attack onto an accessory) is
 * rejected rather than adopted by syncStats.
 */
export const ITEM_CATALOG: Record<
  string,
  Omit<GameItem, "id" | "quantity" | "equipped"> & { stackable: boolean }
> = {
  青竹劍: {
    name: "青竹劍", kind: "weapon", rarity: "凡品",
    description: "初入山門時領得的練習木劍。", attack: 4, stackable: false,
  },
  素紋道袍: {
    name: "素紋道袍", kind: "armor", rarity: "凡品",
    description: "素雅道袍，能略擋風寒。", defense: 2, stackable: false,
  },
  凝氣丹: {
    name: "凝氣丹", kind: "pill", rarity: "凡品",
    description: "服下後即刻獲得 45 點修為。", stackable: true,
  },
  回春丹: {
    name: "回春丹", kind: "pill", rarity: "良品",
    description: "回復 55% 最大氣血。", stackable: true,
  },
  靈果: {
    name: "靈果", kind: "material", rarity: "良品",
    description: "狐狸喜愛的清甜野果，可提升靈狐好感。", stackable: true,
  },
  青鋒長劍: {
    name: "青鋒長劍", kind: "weapon", rarity: "良品",
    description: "劍鋒映著一線秋水。", attack: 7, stackable: false,
  },
  雲紋護腕: {
    name: "雲紋護腕", kind: "armor", rarity: "良品",
    description: "以靈蠶絲織成，輕便而堅韌。", defense: 4, stackable: false,
  },
  溫玉佩: {
    name: "溫玉佩", kind: "accessory", rarity: "珍品",
    description: "佩之可安神定息。", maxHp: 24, defense: 2, stackable: false,
  },
  玄鐵重刃: {
    name: "玄鐵重刃", kind: "weapon", rarity: "珍品",
    description: "沉如山嶽，揮動時有風雷之聲。", attack: 13, stackable: false,
  },
};

const GEAR = ["青鋒長劍", "雲紋護腕", "溫玉佩", "玄鐵重刃"].map(
  (name) => ITEM_CATALOG[name],
);

const ENEMY_NAMES = [
  ["山野灰狼", "林間遊獸"],
  ["幽谷毒蛛", "伏地妖物"],
  ["赤羽山猿", "逐風妖猿"],
  ["迷霧妖蟒", "守谷異獸"],
  ["裂岩熊王", "山君之首"],
] as const;

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function addLog(
  state: GameState,
  text: string,
  kind: GameState["log"][number]["kind"],
  time = Date.now(),
): void {
  state.log.unshift({ id: id("log"), time, text, kind });
  state.log = state.log.slice(0, 60);
}

export function getRealmName(realmIndex: number): string {
  if (realmIndex <= 0) return "凡人";
  if (realmIndex <= 9) return `練氣${["一", "二", "三", "四", "五", "六", "七", "八", "九"][realmIndex - 1]}層`;
  const tier = (realmIndex - 10) % 3;
  const phase = ["初期", "中期", "後期"][tier];
  if (realmIndex <= 12) return `築基${phase}`;
  if (realmIndex <= 15) return `金丹${phase}`;
  if (realmIndex <= 18) return `元嬰${phase}`;
  if (realmIndex <= 21) return `化神${phase}`;
  if (realmIndex <= 24) return `渡劫${phase}`;
  return "飛昇";
}

export function getBreakthroughRequirement(realmIndex: number): {
  cultivation: number;
  stones: number;
} {
  const target = realmIndex + 1;
  let cultivation: number;
  if (target === 1) cultivation = 20;
  else if (target <= 9) cultivation = 60 + (target - 2) * 35;
  else if (target === 10) cultivation = 380;
  else if (target <= 12) cultivation = 500 + (target - 10) * 200;
  else cultivation = Math.floor(900 + (target - 12) ** 1.45 * 180);

  let stones = 0;
  if (target === 10) stones = 100;
  else if (target === 13) stones = 500;
  else if (target === 16) stones = 1500;
  else if (target > 16 && target % 3 === 1) stones = 3000 + (target - 16) * 450;
  return { cultivation, stones };
}

function rootRate(root: string): number {
  return ROOTS.find((item) => item.name === root)?.rate ?? 1;
}

export function getTrainingRate(state: GameState): number {
  return 1.2 * rootRate(state.spiritRoot) * PATHS[state.path].training;
}

function syncStats(state: GameState, refill = false): void {
  const path = PATHS[state.path];
  const previousMax = state.maxHp || path.hp;
  const ratio = previousMax > 0 ? state.hp / previousMax : 1;
  const equipped = state.inventory.filter((item) => item.equipped);
  const realmSteps = Math.max(0, state.realmIndex);
  state.maxHp =
    path.hp +
    realmSteps * 7 +
    equipped.reduce((sum, item) => sum + (item.maxHp ?? 0), 0);
  state.attack =
    path.attack +
    realmSteps * 2 +
    equipped.reduce((sum, item) => sum + (item.attack ?? 0), 0);
  state.defense =
    path.defense +
    Math.floor(realmSteps / 2) +
    equipped.reduce((sum, item) => sum + (item.defense ?? 0), 0);
  state.hp = refill ? state.maxHp : Math.max(0, Math.min(state.maxHp, ratio * state.maxHp));
}

function chooseRoot(): string {
  const roll = Math.random() * 100;
  let total = 0;
  for (const root of ROOTS) {
    total += root.weight;
    if (roll < total) return root.name;
  }
  return "三靈根";
}

function createItem(
  item: Omit<GameItem, "id" | "quantity"> & { stackable?: boolean },
  quantity = 1,
): GameItem {
  const { stackable: _stackable, ...rest } = item;
  return { ...rest, id: id("item"), quantity };
}

export function createNewGame(name: string, path: CultivationPath, now = Date.now()): GameState {
  const chosenPath = PATHS[path] ? path : "劍修";
  const state: GameState = {
    version: 1,
    createdAt: now,
    lastSeenAt: now,
    name: name.trim().slice(0, 18) || "無名道友",
    path: chosenPath,
    spiritRoot: chooseRoot(),
    realmIndex: 0,
    cultivation: 0,
    stones: 80,
    stage: 0,
    hp: 100,
    maxHp: 100,
    attack: 10,
    defense: 3,
    training: true,
    autoBattle: false,
    battle: null,
    battleClock: 0,
    nextBattleIn: 0,
    skills: [{ ...PATHS[chosenPath].skill }],
    inventory: [
      createItem({ ...ITEM_CATALOG["青竹劍"], equipped: true }),
      createItem({ ...ITEM_CATALOG["素紋道袍"], equipped: true }),
      createItem(ITEM_CATALOG["凝氣丹"], 3),
      createItem(ITEM_CATALOG["回春丹"], 2),
      createItem(ITEM_CATALOG["靈果"], 2),
    ],
    companion: { name: "阿璃", affection: 12, level: 1, lastInteractionAt: 0 },
    adventure: { lastEvent: "山門小徑", lastResult: "晨霧未散，山風送來一縷清氣。", cooldownUntil: 0 },
    log: [],
  };
  syncStats(state, true);
  addLog(state, `${state.name}踏入修行之途，覺醒${state.spiritRoot}。`, "system", now);
  addLog(state, "山門贈予初學丹藥與護身道袍，修行已自動開始。", "cultivation", now);
  return state;
}

export function enemyForStage(state: Pick<GameState, "stage">, adventure = false): EnemyState {
  const nextStage = state.stage + 1;
  const boss = nextStage % 5 === 0;
  const index = Math.floor(state.stage / 2) % ENEMY_NAMES.length;
  const [name, title] = ENEMY_NAMES[index];
  const scale = 1 + Math.max(0, state.stage) * 0.13;
  const multiplier = boss ? 2.1 : adventure ? 0.72 : 1;
  const maxHp = Math.round((72 + state.stage * 15 + Math.floor(state.stage / 5) * 24) * scale * multiplier);
  return {
    name: boss ? (name.endsWith("王") ? name : `${name}王`) : adventure ? `迷途${name}` : name,
    title: boss ? `第 ${nextStage} 階守關妖王` : title,
    maxHp,
    hp: maxHp,
    attack: Math.round((8 + state.stage * 1.5) * scale * multiplier),
    defense: Math.floor(state.stage * 0.5 + (boss ? state.stage * 0.5 : 0)),
    isBoss: boss,
  };
}

function spawnEnemy(state: GameState, adventure = false, now = Date.now()): void {
  state.battle = enemyForStage(state, adventure);
  state.battleClock = 0;
  addLog(
    state,
    `${state.battle.isBoss ? "妖王現身" : "遭遇敵人"}：${state.battle.name}！`,
    "battle",
    now,
  );
}

/** Use the same ceilings for earning and reloading. A full purse must never
 * turn a legitimate win or an offline session into an unreadable save. */
function roomFor(state: GameState, key: "stones" | "cultivation", wanted: number) {
  const cap = key === "stones" ? SAVE_LIMITS.maxStones : SAVE_LIMITS.maxCultivation;
  return Math.max(0, Math.min(wanted, Math.floor(cap - state[key])));
}

function lootForVictory(state: GameState, now: number): void {
  const stones = roomFor(state, "stones", 6 + Math.floor(Math.random() * 6) + Math.floor(state.stage / 4));
  const cultivation = roomFor(state, "cultivation", 12 + state.stage * 3);
  state.stones += stones;
  state.cultivation += cultivation;
  addLog(state, `獲得 ${cultivation} 點修為與 ${stones} 枚靈石。`, "loot", now);

  if (Math.random() < (state.battle?.isBoss ? 0.8 : 0.3)) {
    const base = GEAR[Math.floor(Math.random() * GEAR.length)];
    const found = createItem(base);
    state.inventory.push(found);
    addLog(state, `尋得${found.rarity}法器「${found.name}」。`, "loot", now);
  }
}

function defeatEnemy(state: GameState, now: number): void {
  const defeated = state.battle;
  if (!defeated) return;
  addLog(
    state,
    defeated.isBoss
      ? `妖王${defeated.name}已伏誅！第 ${state.stage + 1} 階試煉完成。`
      : `${defeated.name}落敗，戰鬥勝利。`,
    "battle",
    now,
  );
  lootForVictory(state, now);
  state.stage += 1;
  state.battle = null;
  state.battleClock = 0;
  state.nextBattleIn = state.autoBattle ? 2 : 0;
}

function takeHit(state: GameState, amount: number, now: number): void {
  state.hp = Math.max(0, state.hp - amount);
  if (state.hp > 0) return;
  const enemy = state.battle;
  if (enemy) {
    enemy.hp = Math.ceil(enemy.maxHp * 0.72);
    addLog(state, `${enemy.name}暫時佔上風。你退回安全處，氣血回復，試煉未失敗。`, "battle", now);
  }
  state.hp = Math.ceil(state.maxHp * 0.65);
  state.autoBattle = false;
  state.nextBattleIn = 0;
}

function strike(state: GameState, multiplier: number, label: string, now: number): void {
  const enemy = state.battle;
  if (!enemy) return;
  const variance = 0.9 + Math.random() * 0.2;
  const damage = Math.max(1, Math.round((state.attack * multiplier - enemy.defense) * variance));
  enemy.hp = Math.max(0, enemy.hp - damage);
  addLog(state, `${label}命中${enemy.name}，造成 ${damage} 點傷害。`, "battle", now);
  if (enemy.hp <= 0) defeatEnemy(state, now);
}

function tickSecond(state: GameState, now: number): void {
  if (state.training) state.cultivation = Math.min(SAVE_LIMITS.maxCultivation, state.cultivation + getTrainingRate(state));
  else state.hp = Math.min(state.maxHp, state.hp + 1.2);

  state.skills = state.skills.map((skill) => ({
    ...skill,
    cooldownRemaining: Math.max(0, skill.cooldownRemaining - 1),
  }));

  if (state.nextBattleIn > 0 && state.autoBattle && !state.battle) {
    state.nextBattleIn -= 1;
    if (state.nextBattleIn <= 0) spawnEnemy(state, false, now);
  }
  if (!state.battle || !state.autoBattle) return;

  state.battleClock += 1;
  if (state.battleClock % 2 === 0 && state.battle) {
    strike(state, 1, state.path === "劍修" ? "飛劍" : state.path === "法修" ? "靈光" : "重拳", now);
  }
  if (state.battleClock % 3 === 0 && state.battle && state.autoBattle) {
    const enemy = state.battle;
    const damage = Math.max(1, enemy.attack - state.defense);
    takeHit(state, damage, now);
    if (state.hp > 0) addLog(state, `${enemy.name}反擊，造成 ${damage} 點傷害。`, "battle", now);
  }
}

export const MAX_REALM_INDEX = 25;
export const OFFLINE_CAP_SECONDS = 8 * 60 * 60;
/** Clock skew tolerated before a backwards clock is treated as an anomaly. */
export const CLOCK_SKEW_MS = 5 * 60 * 1000;
/**
 * Foreground ticking vs offline settlement are separate paths:
 * - advanceGame is foreground only. Callers pass a monotonic delta
 *   (performance.now), never a wall-clock difference, and credited time is
 *   capped per call, so jumping the system clock forward while the game is
 *   open cannot mint cultivation. Longer absences (hidden tab, sleep) must
 *   go through grantOfflineRewards, which is wall-clock based and capped
 *   at 8 hours per settlement.
 * - Neither path can fully prevent cheating in a local-save architecture:
 *   repeated genuine-looking absences (or gradual clock advances between
 *   sessions) are indistinguishable from real time passing. The watermark
 *   only guarantees the same period is never credited twice.
 */
export const MAX_FOREGROUND_TICK_SECONDS = 5;

/** Record a rollback once per continuous episode, not once per tick. */
function noteClockAnomaly(next: GameState): boolean {
  if (next.clockAnomalyActive) return false;
  next.clockAnomalyActive = true;
  next.clockAnomalyCount = (next.clockAnomalyCount ?? 0) + 1;
  return true;
}

/**
 * Normalize a carried sub-second remainder to a finite value in [0, 1000).
 * performance.now() deltas are fractional, so the remainder is fractional
 * too; anything non-finite or out of range (hand-edited state) becomes 0
 * rather than poisoning later settlements.
 */
function normalizeRemainderMs(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 1000
    ? value
    : 0;
}

export function advanceGame(state: GameState, elapsedMs: number, now = Date.now()): GameState {
  const next = structuredClone(state);
  // Monotonic watermark: lastSeenAt never moves backwards, so setting the
  // system clock back and forward again cannot re-settle the same period.
  if (now < state.lastSeenAt - CLOCK_SKEW_MS) {
    noteClockAnomaly(next);
    return next;
  }
  next.clockAnomalyActive = false;
  const safeElapsedMs = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  const creditedMs =
    Math.min(MAX_FOREGROUND_TICK_SECONDS * 1000, Math.max(0, safeElapsedMs)) +
    normalizeRemainderMs(next.subSecondRemainderMs);
  const wholeSeconds = Math.floor(creditedMs / 1000);
  // Carry the sub-second remainder instead of discarding it each tick.
  // creditedMs < 6000 and wholeSeconds = floor(creditedMs / 1000), so the
  // remainder always lands in [0, 1000).
  next.subSecondRemainderMs = creditedMs - wholeSeconds * 1000;
  for (let second = 0; second < wholeSeconds; second += 1) {
    tickSecond(next, now - (wholeSeconds - second - 1) * 1000);
  }
  next.lastSeenAt = Math.max(state.lastSeenAt, now);
  return next;
}

export function applyAction(state: GameState, action: GameAction, now = Date.now()): GameState {
  const next = structuredClone(state);
  switch (action.type) {
    case "training.toggle":
      next.training = !next.training;
      addLog(next, next.training ? "重新進入吐納狀態。" : "暫停吐納，稍作休息。", "cultivation", now);
      break;
    case "breakthrough": {
      if (next.realmIndex >= MAX_REALM_INDEX) {
        addLog(next, "已臻飛昇之境，前路待新篇章開啟。", "system", now);
        break;
      }
      const requirement = getBreakthroughRequirement(next.realmIndex);
      if (next.cultivation < requirement.cultivation || next.stones < requirement.stones) {
        addLog(next, "靈力或靈石尚未達到突破條件。", "system", now);
        break;
      }
      next.cultivation -= requirement.cultivation;
      next.stones -= requirement.stones;
      next.realmIndex += 1;
      syncStats(next, true);
      addLog(next, `突破成功！修為提升至${getRealmName(next.realmIndex)}，氣血與戰力已恢復。`, "cultivation", now);
      break;
    }
    case "battle.toggle":
      next.autoBattle = !next.autoBattle;
      if (next.autoBattle && !next.battle) {
        spawnEnemy(next, false, now);
      } else if (!next.autoBattle) {
        addLog(next, "已停止自動迎戰；目前試煉進度保留。", "battle", now);
      }
      break;
    case "battle.start":
      if (!next.battle) spawnEnemy(next, false, now);
      next.autoBattle = true;
      addLog(next, "自動迎戰已開始。", "battle", now);
      break;
    case "battle.skill": {
      const skill = next.skills.find((candidate) => candidate.id === action.skillId);
      if (!skill || !next.battle || skill.cooldownRemaining > 0) break;
      strike(next, skill.multiplier, skill.name, now);
      skill.cooldownRemaining = skill.cooldown;
      if (next.path === "體修") next.hp = Math.min(next.maxHp, next.hp + Math.ceil(next.maxHp * 0.08));
      break;
    }
    case "inventory.equip": {
      const item = next.inventory.find((candidate) => candidate.id === action.itemId);
      if (!item || !["weapon", "armor", "accessory"].includes(item.kind)) break;
      next.inventory = next.inventory.map((candidate) => ({
        ...candidate,
        equipped: candidate.kind === item.kind ? candidate.id === item.id : candidate.equipped,
      }));
      syncStats(next);
      addLog(next, `已裝備「${item.name}」。`, "system", now);
      break;
    }
    case "inventory.use": {
      const item = next.inventory.find((candidate) => candidate.id === action.itemId);
      if (!item || item.quantity <= 0 || item.kind !== "pill") break;
      if (item.name === "凝氣丹") {
        if (roomFor(next, "cultivation", 45) < 45) {
          addLog(next, "修為將達上限，凝氣丹仍保留在行囊。", "cultivation", now);
          break;
        }
        next.cultivation += 45;
        addLog(next, "服下凝氣丹，獲得 45 點修為。", "cultivation", now);
      } else if (item.name === "回春丹") {
        next.hp = Math.min(next.maxHp, next.hp + Math.ceil(next.maxHp * 0.55));
        addLog(next, "服下回春丹，氣血回復。", "system", now);
      } else {
        addLog(next, `服下${item.name}。`, "system", now);
      }
      item.quantity -= 1;
      next.inventory = next.inventory.filter((candidate) => candidate.quantity > 0);
      break;
    }
    case "star.finish": {
      const award = credit(next.starBook,action.course,action.path);
      if (!award?.best) break;
      const crossing = courses[action.course];
      const coins = roomFor(next, "stones", award.stones);
      const qi = roomFor(next, "cultivation", award.cultivation);
      next.starBook = award.book;
      next.stones += coins;
      next.cultivation += qi;
      const gains = award.stones ? `，獲得 ${qi} 修為、${coins} 靈石` : "";
      addLog(next, `御劍星渡 · ${crossing.name}達成 ${award.run.medals} 星，${award.run.points} 分${gains}。`, "system", now);
      break;
    }
    case "adventure.explore": {
      if (now < next.adventure.cooldownUntil) {
        addLog(next, "山路尚未平息，片刻後再出發。", "adventure", now);
        break;
      }
      if (next.battle) {
        addLog(next, "先完成眼前的戰鬥，再踏上新的旅程。", "adventure", now);
        break;
      }
      next.adventure.cooldownUntil = now + 30_000;
      const event = Math.floor(Math.random() * 4);
      if (event === 0) {
        const amount = roomFor(next, "cultivation", 35 + Math.floor(Math.random() * 26));
        next.cultivation += amount;
        next.adventure.lastEvent = "靈泉悟道";
        next.adventure.lastResult = `你在山澗尋得一汪靈泉，靜坐片刻，修為增加 ${amount} 點。`;
      } else if (event === 1) {
        const amount = roomFor(next, "stones", 12 + Math.floor(Math.random() * 13));
        next.stones += amount;
        next.adventure.lastEvent = "石壁遺藏";
        next.adventure.lastResult = `石壁後藏著 ${amount} 枚靈石，已收入囊中。`;
      } else if (event === 2) {
        const fruit = next.inventory.find((candidate) => candidate.name === "靈果");
        if (fruit) fruit.quantity += 1;
        else next.inventory.push(
          createItem(ITEM_CATALOG["靈果"]),
        );
        next.adventure.lastEvent = "林間靈果";
        next.adventure.lastResult = "你在枝頭採下一枚靈果，阿璃一定會喜歡。";
      } else {
        next.adventure.lastEvent = "妖獸突襲";
        next.adventure.lastResult = "草叢驟然一動，迷途妖獸攔住去路！";
        next.autoBattle = true;
        spawnEnemy(next, true, now);
      }
      addLog(next, `${next.adventure.lastEvent}：${next.adventure.lastResult}`, "adventure", now);
      break;
    }
    case "fox.pet":
    case "fox.feed":
    case "fox.gift": {
      if (now - next.companion.lastInteractionAt < 8_000) {
        addLog(next, "阿璃正享受著這份親近，稍後再互動吧。", "system", now);
        break;
      }
      if (action.type === "fox.pet") {
        next.companion.affection = Math.min(100, next.companion.affection + 3);
        addLog(next, "你輕撫阿璃的耳尖，牠愉快地蹭了蹭你的手。", "system", now);
      } else if (action.type === "fox.feed") {
        const fruit = next.inventory.find((candidate) => candidate.name === "靈果");
        if (!fruit || fruit.quantity <= 0) {
          addLog(next, "手邊沒有靈果；可以先去山間探險尋找。", "system", now);
          break;
        }
        fruit.quantity -= 1;
        next.inventory = next.inventory.filter((candidate) => candidate.quantity > 0);
        next.companion.affection = Math.min(100, next.companion.affection + 10);
        addLog(next, "阿璃吃下靈果，尾巴歡快地搖了起來。", "system", now);
      } else {
        if (next.stones < 15) {
          addLog(next, "靈石不足，準備 15 枚靈石才能送阿璃小禮物。", "system", now);
          break;
        }
        next.stones -= 15;
        next.companion.affection = Math.min(100, next.companion.affection + 12);
        addLog(next, "你送上靈玉小鈴，阿璃親暱地跟在身旁。", "system", now);
      }
      next.companion.lastInteractionAt = now;
      next.companion.level = Math.min(5, 1 + Math.floor(next.companion.affection / 25));
      break;
    }
  }
  return next;
}

/**
 * Settle offline cultivation.
 *
 * Anti-abuse design (local single-player save — this raises the bar, it
 * cannot make cheating impossible; a player who edits their own JSON can
 * still grant themselves anything within the validated caps):
 * - Settlement is anchored to a monotonic watermark
 *   (max(lastSeenAt, lastOfflineClaimAt)) that never moves backwards, so
 *   winding the clock back and forward cannot re-claim the same period.
 * - A clock reading earlier than the watermark (beyond a small skew
 *   allowance) grants nothing and is counted as an anomaly; the watermark
 *   is kept, so a later honest reading resumes from where it left off.
 * - Rewards are capped at 8 hours however far the clock jumps.
 * - Short absences (<60s) are no longer discarded: cultivation accrues
 *   proportionally, only the summary popup is suppressed, and the
 *   sub-second remainder is carried into the next settlement.
 * - Known limitation: gradually advancing the clock between sessions
 *   (e.g. +4 minutes at a time) is indistinguishable from genuine short
 *   absences, so total credited time can match total wall-clock advance.
 *   It can never exceed it or double-count a period, but a local save
 *   cannot prove real time passed; that needs server time / cloud saves.
 */
export function grantOfflineRewards(state: GameState, now = Date.now()): {
  state: GameState;
  summary: { seconds: number; cultivation: number; stones: number } | null;
} {
  const anchor = Math.max(state.lastSeenAt, state.lastOfflineClaimAt ?? 0);
  if (now < anchor - CLOCK_SKEW_MS) {
    const next = structuredClone(state);
    if (noteClockAnomaly(next)) {
      addLog(next, "偵測到系統時間異常，離線收益暫停結算，進度未受影響。", "system", anchor);
    }
    return { state: next, summary: null };
  }
  const next = structuredClone(state);
  next.clockAnomalyActive = false;
  // Include the carried sub-second remainder so repeated short absences
  // accumulate instead of each discarding its fractional second. Time
  // spent not training banks nothing.
  const elapsedMs =
    Math.max(0, now - anchor) +
    (state.training ? normalizeRemainderMs(state.subSecondRemainderMs) : 0);
  const seconds = Math.min(OFFLINE_CAP_SECONDS, Math.floor(elapsedMs / 1000));
  // Below the cap, seconds = floor(elapsedMs / 1000), so the remainder is
  // in [0, 1000) (fractional when the carried remainder was fractional).
  // At/over the cap the remainder is dropped, never banked past 8 hours.
  next.subSecondRemainderMs =
    state.training && elapsedMs < OFFLINE_CAP_SECONDS * 1000
      ? elapsedMs - seconds * 1000
      : 0;
  next.lastSeenAt = Math.max(anchor, now);
  next.lastOfflineClaimAt = Math.max(anchor, now);
  if (seconds < 1 || !state.training) {
    return { state: next, summary: null };
  }
  const cultivation = Math.min(getTrainingRate(state) * seconds, Math.max(0, SAVE_LIMITS.maxCultivation-state.cultivation));
  next.cultivation += cultivation;
  if (seconds < 60) {
    return { state: next, summary: null };
  }
  addLog(
    next,
    `閉關 ${Math.floor(seconds / 60)} 分鐘，離線獲得 ${Math.floor(cultivation)} 點修為。`,
    "cultivation",
    now,
  );
  return {
    state: next,
    summary: { seconds, cultivation: Math.floor(cultivation), stones: 0 },
  };
}

/**
 * Save validation limits. Caps are generous multiples of anything reachable
 * through normal play (breakthrough costs top out in the low tens of
 * thousands; the strongest gear in the game adds 24 maxHp), so legitimate
 * saves pass while hand-edited god-mode values are rejected.
 */
export const SAVE_LIMITS = {
  maxRealmIndex: MAX_REALM_INDEX,
  maxCultivation: 10_000_000,
  maxStones: 10_000_000,
  maxStage: 10_000,
  maxItemStat: 1_000,
  maxQuantity: 9_999,
  maxInventory: 500,
  maxSkills: 10,
  maxSkillMultiplier: 10,
  maxSkillCooldown: 120,
  maxEnemyStat: 10_000_000,
  maxLogEntries: 500,
  maxNameLength: 64,
  maxTextLength: 500,
} as const;

export interface SaveValidation {
  ok: boolean;
  errors: string[];
  /** Present only when ok: a normalized copy (derived stats recomputed). */
  state?: GameState;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const isIntIn = (v: unknown, min: number, max: number): v is number =>
  isFiniteNumber(v) && Number.isInteger(v) && v >= min && v <= max;
const isNumIn = (v: unknown, min: number, max: number): v is number =>
  isFiniteNumber(v) && v >= min && v <= max;
const isStringIn = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length <= max;

/**
 * Validate an untrusted save (imported JSON / localStorage) and return a
 * normalized copy. Derived stats (maxHp/attack/defense, companion level)
 * are recomputed from path + realm + equipped gear rather than trusted,
 * which both repairs old saves and removes a whole class of edits.
 * Anything structurally wrong or out of bounds is rejected with reasons;
 * callers must not overwrite the current save when ok is false.
 */
export function validateSave(value: unknown, now = Date.now()): SaveValidation {
  const errors: string[] = [];
  const fail = (msg: string) => errors.push(msg);
  if (!isRecord(value)) return { ok: false, errors: ["存檔不是物件"] };
  const d = value;
  const L = SAVE_LIMITS;

  if (d.version !== 1) fail("存檔版本不支援");
  if (!isStringIn(d.name, L.maxNameLength) || d.name.trim().length === 0) fail("角色名稱不合法");
  if (!["劍修", "法修", "體修"].includes(d.path as string)) fail("修行流派不合法");
  if (!ROOTS.some((r) => r.name === d.spiritRoot)) fail("靈根不合法");
  if (!isIntIn(d.realmIndex, 0, L.maxRealmIndex)) fail("境界超出合理範圍");
  if (!isNumIn(d.cultivation, 0, L.maxCultivation)) fail("修為超出合理範圍");
  if (!isIntIn(d.stones, 0, L.maxStones)) fail("靈石超出合理範圍");
  if (!isIntIn(d.stage, 0, L.maxStage)) fail("歷練階數超出合理範圍");
  if (!isNumIn(d.hp, 0, L.maxEnemyStat)) fail("氣血不合法");
  if (!isNumIn(d.maxHp, 1, L.maxEnemyStat)) fail("最大氣血不合法");
  if (isFiniteNumber(d.hp) && isFiniteNumber(d.maxHp) && d.hp > d.maxHp) fail("氣血高於最大值");
  if (!isNumIn(d.attack, 0, L.maxEnemyStat)) fail("攻擊不合法");
  if (!isNumIn(d.defense, 0, L.maxEnemyStat)) fail("防禦不合法");
  if (typeof d.training !== "boolean" || typeof d.autoBattle !== "boolean") fail("狀態旗標不合法");
  if (!isIntIn(d.battleClock, 0, 86_400)) fail("戰鬥計時不合法");
  if (!isIntIn(d.nextBattleIn, 0, 86_400)) fail("戰鬥間隔不合法");

  // Timestamps: must be plausible; a lastSeenAt far in the future would
  // otherwise bank offline time. Small skew is tolerated and clamped by
  // the monotonic watermark in grantOfflineRewards/advanceGame.
  if (!isFiniteNumber(d.createdAt) || d.createdAt < 0 || d.createdAt > now + CLOCK_SKEW_MS)
    fail("建立時間不合法");
  if (!isFiniteNumber(d.lastSeenAt) || d.lastSeenAt < 0 || d.lastSeenAt > now + 24 * 60 * 60 * 1000)
    fail("最後遊玩時間不合法");
  if (d.lastOfflineClaimAt !== undefined &&
      (!isFiniteNumber(d.lastOfflineClaimAt) || d.lastOfflineClaimAt < 0 ||
       d.lastOfflineClaimAt > now + 24 * 60 * 60 * 1000))
    fail("離線結算時間不合法");
  if (d.clockAnomalyCount !== undefined && !isIntIn(d.clockAnomalyCount, 0, 1_000_000))
    fail("時間異常紀錄不合法");
  if (d.clockAnomalyActive !== undefined && typeof d.clockAnomalyActive !== "boolean")
    fail("時間異常狀態不合法");
  // Fractional milliseconds are legitimate: foreground ticking is driven
  // by performance.now(), whose deltas are fractional, so a save the game
  // itself exported normally carries a fractional remainder. Accept any
  // finite value in [0, 1000); reject negatives, >= 1000, and non-numbers.
  if (
    d.subSecondRemainderMs !== undefined &&
    !(isFiniteNumber(d.subSecondRemainderMs) && d.subSecondRemainderMs >= 0 && d.subSecondRemainderMs < 1000)
  )
    fail("時間餘額不合法");

  if (d.battle !== null) {
    if (!isRecord(d.battle)) fail("戰鬥狀態不合法");
    else {
      const b = d.battle;
      if (!isStringIn(b.name, 100) || !isStringIn(b.title, 100)) fail("妖獸名稱不合法");
      if (!isNumIn(b.maxHp, 1, L.maxEnemyStat)) fail("妖獸最大氣血不合法");
      if (!isNumIn(b.hp, 0, L.maxEnemyStat)) fail("妖獸氣血不合法");
      if (isFiniteNumber(b.hp) && isFiniteNumber(b.maxHp) && b.hp > b.maxHp)
        fail("妖獸氣血高於最大值");
      if (!isNumIn(b.attack, 0, L.maxEnemyStat)) fail("妖獸攻擊不合法");
      if (!isNumIn(b.defense, 0, L.maxEnemyStat)) fail("妖獸防禦不合法");
      if (typeof b.isBoss !== "boolean") fail("妖王旗標不合法");
    }
  }

  if (!Array.isArray(d.inventory) || d.inventory.length > L.maxInventory) {
    fail("行囊不合法或數量過多");
  } else {
    const ids = new Set<string>();
    const equippedByKind = new Map<string, number>();
    for (const item of d.inventory) {
      if (!isRecord(item)) { fail("物品格式不合法"); break; }
      if (!isStringIn(item.id, 100) || item.id.length === 0) fail("物品 id 不合法");
      else if (ids.has(item.id)) fail("物品 id 重複");
      else ids.add(item.id);
      if (!isStringIn(item.name, 100) || !isStringIn(item.description, L.maxTextLength))
        fail("物品名稱或描述不合法");
      if (!isIntIn(item.quantity, 0, L.maxQuantity)) fail("物品數量超出合理範圍");
      // Trusted-catalog check: name/kind/rarity/stats must exactly match a
      // real item definition. A cap alone would let attack=1000 through.
      const def = isStringIn(item.name, 100) ? ITEM_CATALOG[item.name] : undefined;
      if (!def) fail("物品不在可信任目錄中");
      else {
        if (item.kind !== def.kind) fail("物品種類與目錄定義不一致");
        if (item.rarity !== def.rarity) fail("物品品階與目錄定義不一致");
        for (const stat of ["attack", "defense", "maxHp"] as const) {
          if (item[stat] !== def[stat]) fail(`物品屬性 ${stat} 與目錄定義不一致`);
        }
        if (!def.stackable && isIntIn(item.quantity, 0, L.maxQuantity) && item.quantity > 1)
          fail("不可堆疊物品數量不合法");
      }
      if (item.equipped !== undefined && typeof item.equipped !== "boolean")
        fail("裝備狀態不合法");
      if (item.equipped === true) {
        if (!["weapon", "armor", "accessory"].includes(item.kind as string))
          fail("不可裝備的物品被標記為已裝備");
        const count = (equippedByKind.get(item.kind as string) ?? 0) + 1;
        equippedByKind.set(item.kind as string, count);
        if (count > 1) fail("同種類裝備同時裝備多件，狀態不一致");
      }
    }
  }

  if (!Array.isArray(d.skills) || d.skills.length === 0 || d.skills.length > L.maxSkills) {
    fail("技能清單不合法");
  } else {
    for (const skill of d.skills) {
      if (!isRecord(skill)) { fail("技能格式不合法"); break; }
      if (!isStringIn(skill.id, 100) || !isStringIn(skill.name, 100) ||
          !isStringIn(skill.description, L.maxTextLength)) fail("技能名稱或描述不合法");
      if (!isNumIn(skill.cooldown, 1, L.maxSkillCooldown)) fail("技能冷卻超出合理範圍");
      if (!isNumIn(skill.cooldownRemaining, 0, L.maxSkillCooldown))
        fail("技能冷卻剩餘不合法");
      if (isFiniteNumber(skill.cooldown) && isFiniteNumber(skill.cooldownRemaining) &&
          skill.cooldownRemaining > skill.cooldown) fail("技能冷卻剩餘高於冷卻時間");
      if (!isNumIn(skill.multiplier, 0.1, L.maxSkillMultiplier))
        fail("技能倍率超出合理範圍");
      const skillDef = (["劍修", "法修", "體修"].includes(d.path as string)
        ? PATHS[d.path as CultivationPath].skill
        : undefined);
      if (!skillDef || skill.id !== skillDef.id || skill.name !== skillDef.name ||
          skill.cooldown !== skillDef.cooldown || skill.multiplier !== skillDef.multiplier)
        fail("技能與流派定義不一致");
    }
  }

  if (!Array.isArray(d.log) || d.log.length > L.maxLogEntries) {
    fail("紀錄不合法或數量過多");
  } else {
    for (const entry of d.log) {
      if (!isRecord(entry) || !isStringIn(entry.id, 100) ||
          !isFiniteNumber(entry.time) || entry.time < 0 ||
          !isStringIn(entry.text, L.maxTextLength) ||
          !["system", "battle", "loot", "adventure", "cultivation"].includes(entry.kind as string)) {
        fail("紀錄格式不合法");
        break;
      }
    }
  }

  if (!isRecord(d.companion)) fail("靈狐狀態不合法");
  else {
    if (!isStringIn(d.companion.name, 100)) fail("靈狐名稱不合法");
    if (!isNumIn(d.companion.affection, 0, 100)) fail("靈狐好感度超出 0–100");
    if (!isIntIn(d.companion.level, 1, 5)) fail("靈狐等級不合法");
    if (!isFiniteNumber(d.companion.lastInteractionAt) || d.companion.lastInteractionAt < 0)
      fail("靈狐互動時間不合法");
  }

  if (d.starBook !== undefined && !validBook(d.starBook)) fail("星渡紀錄不合法");
  if (!isRecord(d.adventure)) fail("奇遇狀態不合法");
  else {
    if (!isStringIn(d.adventure.lastEvent, 200) || !isStringIn(d.adventure.lastResult, L.maxTextLength))
      fail("奇遇內容不合法");
    if (!isFiniteNumber(d.adventure.cooldownUntil) || d.adventure.cooldownUntil < 0 ||
        d.adventure.cooldownUntil > now + 24 * 60 * 60 * 1000)
      fail("奇遇冷卻時間不合法");
  }

  if (errors.length > 0) return { ok: false, errors: [...new Set(errors)] };

  const state = structuredClone(d) as unknown as GameState;
  state.name = state.name.trim().slice(0, 18);
  state.log = state.log.slice(0, 60);
  state.inventory = state.inventory.filter((item) => item.quantity > 0 || item.equipped);
  for (const item of state.inventory) item.description = ITEM_CATALOG[item.name].description;
  // Recompute derived stats; hp keeps its previous ratio of maxHp.
  syncStats(state);
  state.companion.level = Math.min(5, 1 + Math.floor(state.companion.affection / 25));
  return { ok: true, errors: [], state };
}

export function isValidSave(value: unknown): value is GameState {
  return validateSave(value).ok;
}

export function deserializeSave(contents: string, now = Date.now()): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error("備份檔不是有效的 JSON。");
  }
  const result = validateSave(parsed, now);
  if (!result.ok || !result.state) {
    throw new Error(
      `備份格式不相容或內容不合法（${result.errors.join("、")}），原有進度未變更。`,
    );
  }
  return result.state;
}
