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

const PATHS: Record<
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

const GEAR: Array<Omit<GameItem, "id" | "quantity">> = [
  {
    name: "青鋒長劍",
    kind: "weapon",
    rarity: "良品",
    description: "劍鋒映著一線秋水。",
    attack: 7,
  },
  {
    name: "雲紋護腕",
    kind: "armor",
    rarity: "良品",
    description: "以靈蠶絲織成，輕便而堅韌。",
    defense: 4,
  },
  {
    name: "溫玉佩",
    kind: "accessory",
    rarity: "珍品",
    description: "佩之可安神定息。",
    maxHp: 24,
    defense: 2,
  },
  {
    name: "玄鐵重刃",
    kind: "weapon",
    rarity: "珍品",
    description: "沉如山嶽，揮動時有風雷之聲。",
    attack: 13,
  },
];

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
  item: Omit<GameItem, "id" | "quantity">,
  quantity = 1,
): GameItem {
  return { ...item, id: id("item"), quantity };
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
      createItem(
        {
          name: "青竹劍",
          kind: "weapon",
          rarity: "凡品",
          description: "初入山門時領得的練習木劍。",
          attack: 4,
          equipped: true,
        },
      ),
      createItem(
        {
          name: "素紋道袍",
          kind: "armor",
          rarity: "凡品",
          description: "素雅道袍，能略擋風寒。",
          defense: 2,
          equipped: true,
        },
      ),
      createItem(
        {
          name: "凝氣丹",
          kind: "pill",
          rarity: "凡品",
          description: "服下後即刻獲得 45 點修為。",
        },
        3,
      ),
      createItem(
        {
          name: "回春丹",
          kind: "pill",
          rarity: "良品",
          description: "回復 55% 最大氣血。",
        },
        2,
      ),
      createItem(
        {
          name: "靈果",
          kind: "material",
          rarity: "良品",
          description: "狐狸喜愛的清甜野果，可提升靈狐好感。",
        },
        2,
      ),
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

function enemyForStage(state: GameState, adventure = false): EnemyState {
  const nextStage = state.stage + 1;
  const boss = nextStage % 5 === 0;
  const index = Math.floor(state.stage / 2) % ENEMY_NAMES.length;
  const [name, title] = ENEMY_NAMES[index];
  const scale = 1 + Math.max(0, state.stage) * 0.13;
  const multiplier = boss ? 2.1 : adventure ? 0.72 : 1;
  const maxHp = Math.round((72 + state.stage * 15 + Math.floor(state.stage / 5) * 24) * scale * multiplier);
  return {
    name: boss ? `${name}王` : adventure ? `迷途${name}` : name,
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

function lootForVictory(state: GameState, now: number): void {
  const stones = 6 + Math.floor(Math.random() * 6) + Math.floor(state.stage / 4);
  const cultivation = 12 + state.stage * 3;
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
  if (state.training) state.cultivation += getTrainingRate(state);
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

export function advanceGame(state: GameState, elapsedMs: number, now = Date.now()): GameState {
  const next = structuredClone(state);
  const elapsed = Math.min(8 * 60 * 60, Math.max(0, elapsedMs / 1000));
  const wholeSeconds = Math.floor(elapsed);
  for (let second = 0; second < wholeSeconds; second += 1) {
    tickSecond(next, now - (wholeSeconds - second - 1) * 1000);
  }
  const fraction = elapsed - wholeSeconds;
  if (fraction > 0 && next.training) {
    next.cultivation += getTrainingRate(next) * fraction;
  }
  next.lastSeenAt = now;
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
        const amount = 35 + Math.floor(Math.random() * 26);
        next.cultivation += amount;
        next.adventure.lastEvent = "靈泉悟道";
        next.adventure.lastResult = `你在山澗尋得一汪靈泉，靜坐片刻，修為增加 ${amount} 點。`;
      } else if (event === 1) {
        const amount = 12 + Math.floor(Math.random() * 13);
        next.stones += amount;
        next.adventure.lastEvent = "石壁遺藏";
        next.adventure.lastResult = `石壁後藏著 ${amount} 枚靈石，已收入囊中。`;
      } else if (event === 2) {
        const fruit = next.inventory.find((candidate) => candidate.name === "靈果");
        if (fruit) fruit.quantity += 1;
        else next.inventory.push(
          createItem({
            name: "靈果",
            kind: "material",
            rarity: "良品",
            description: "狐狸喜愛的清甜野果，可提升靈狐好感。",
          }),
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

export function grantOfflineRewards(state: GameState, now = Date.now()): {
  state: GameState;
  summary: { seconds: number; cultivation: number; stones: number } | null;
} {
  const elapsed = Math.min(8 * 60 * 60, Math.max(0, (now - state.lastSeenAt) / 1000));
  const seconds = Math.floor(elapsed);
  if (seconds < 60 || !state.training) {
    return { state: { ...state, lastSeenAt: now }, summary: null };
  }
  const cultivation = Math.floor(getTrainingRate(state) * seconds);
  const next = structuredClone(state);
  next.cultivation += cultivation;
  next.lastSeenAt = now;
  addLog(next, `閉關 ${Math.floor(seconds / 60)} 分鐘，離線獲得 ${cultivation} 點修為。`, "cultivation", now);
  return {
    state: next,
    summary: { seconds, cultivation, stones: 0 },
  };
}

export function isValidSave(value: unknown): value is GameState {
  if (!value || typeof value !== "object") return false;
  const data = value as GameState;
  const finite = (number: unknown) => typeof number === "number" && Number.isFinite(number);
  const itemKinds = ["weapon", "armor", "accessory", "pill", "material"];
  const rarities = ["凡品", "良品", "珍品", "靈品"];
  return (
    data.version === 1 &&
    typeof data.name === "string" &&
    ["劍修", "法修", "體修"].includes(data.path) &&
    typeof data.spiritRoot === "string" &&
    finite(data.lastSeenAt) &&
    finite(data.createdAt) &&
    finite(data.realmIndex) &&
    data.realmIndex >= 0 &&
    finite(data.cultivation) &&
    data.cultivation >= 0 &&
    finite(data.stones) &&
    data.stones >= 0 &&
    finite(data.stage) &&
    data.stage >= 0 &&
    finite(data.hp) &&
    finite(data.maxHp) &&
    finite(data.attack) &&
    finite(data.defense) &&
    typeof data.training === "boolean" &&
    typeof data.autoBattle === "boolean" &&
    (data.battle === null ||
      (typeof data.battle === "object" &&
        typeof data.battle.name === "string" &&
        typeof data.battle.title === "string" &&
        finite(data.battle.hp) &&
        finite(data.battle.maxHp) &&
        finite(data.battle.attack) &&
        finite(data.battle.defense) &&
        typeof data.battle.isBoss === "boolean")) &&
    finite(data.battleClock) &&
    finite(data.nextBattleIn) &&
    Array.isArray(data.inventory) &&
    data.inventory.every(
      (item) =>
        typeof item?.id === "string" &&
        typeof item.name === "string" &&
        itemKinds.includes(item.kind) &&
        rarities.includes(item.rarity) &&
        typeof item.description === "string" &&
        finite(item.quantity) &&
        item.quantity >= 0 &&
        (item.attack === undefined || finite(item.attack)) &&
        (item.defense === undefined || finite(item.defense)) &&
        (item.maxHp === undefined || finite(item.maxHp)),
    ) &&
    Array.isArray(data.skills) &&
    data.skills.every(
      (skill) =>
        typeof skill?.id === "string" &&
        typeof skill.name === "string" &&
        typeof skill.description === "string" &&
        finite(skill.cooldown) &&
        finite(skill.cooldownRemaining) &&
        finite(skill.multiplier),
    ) &&
    Array.isArray(data.log) &&
    data.log.every(
      (entry) =>
        typeof entry?.id === "string" &&
        finite(entry.time) &&
        typeof entry.text === "string" &&
        ["system", "battle", "loot", "adventure", "cultivation"].includes(entry.kind),
    ) &&
    data.companion !== null &&
    typeof data.companion === "object" &&
    typeof data.companion.name === "string" &&
    finite(data.companion.affection) &&
    finite(data.companion.level) &&
    finite(data.companion.lastInteractionAt) &&
    data.adventure !== null &&
    typeof data.adventure === "object" &&
    typeof data.adventure.lastEvent === "string" &&
    typeof data.adventure.lastResult === "string" &&
    finite(data.adventure.cooldownUntil)
  );
}

export function deserializeSave(contents: string): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error("備份檔不是有效的 JSON。");
  }
  if (!isValidSave(parsed)) {
    throw new Error("備份格式不相容或內容不完整，原有進度未變更。");
  }
  const state = structuredClone(parsed);
  state.log = state.log.slice(0, 60);
  state.inventory = state.inventory.filter(
    (item) =>
      item &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.quantity === "number",
  );
  return state;
}
