/**
 * Routes are immutable once released. A saved record is the player's best
 * sequence of lane choices, never a client-supplied score, prize or multiplier.
 * Extend by appending a route with a new id, keeping released charts intact.
 */
export type Lane = 0 | 1 | 2;
export const lanes = [0,1,2] as const;
export const laneNames = ["上","中","下"] as const;

export interface Gate {
  at: number;
  star: Lane;
  /** Bit 0 = upper, bit 1 = middle, bit 2 = lower. */
  fire: number;
  /** Safe alternate path. Selecting jade repairs a heart but breaks a chain. */
  jade?: Lane;
}

export interface Course {
  id: string;
  name: string;
  scene: "dawn" | "lantern" | "dragon" | "whale";
  verse: string;
  end: string;
  speed: string;
  gates: Gate[];
  prize: number;
  sight: number;
}

export function hasFire(gate:Gate, lane:Lane) {
  return (gate.fire & (1 << lane)) !== 0;
}

// Each phrase lasts six beats. Digits mark the safe star lane. A dot leaves
// room to learn, 0/1/2 place one hazard, a cross closes both other lanes.
function phrase(at:number, step:number, stars:string, fire:string): Gate[] {
  return Array.from(stars, (digit, index) => {
    const star = Number(digit) as Lane;
    const f = fire[index];
    return {at:at+step*index, star, fire:f==="." ? 0 : f==="x" ? 7 ^ (1<<star) : 1<<Number(f)};
  });
}

// Each six-beat phrase ends with a choice between the star and a healing jade.
function current(at:number, step:number, stars:string, jade:Lane): Gate[] {
  const gates = phrase(at,step,stars,"xxxxxx");
  const last = gates[gates.length-1];
  last.jade = jade;
  last.fire &= ~(1 << jade);
  return gates;
}

export const courses: readonly Course[] = [
  {
    id:"qingya", name:"青崖曉霧", scene:"dawn", speed:"徐風", prize:4, sight:2860,
    verse:"阿璃踩著晨霧，指向雲上散落的星芒。",
    end:"霧散了。山的另一邊，萬家燈火正沿河亮起。",
    gates:[
      ...phrase(2200,1280,"110011","....22"),
      ...phrase(9880,1120,"221001","002210"),
      ...phrase(16600,1020,"122110","0x102x"),
    ]
  },
  {
    id:"qiandeng", name:"千燈古渡", scene:"lantern", speed:"流風", prize:6, sight:2500,
    verse:"河燈逆流而上。阿璃叼住一盞，燈裡藏著龍鱗。",
    end:"燈心化作一片銀鱗。雲層深處，傳來悠長的龍吟。",
    gates:[
      ...phrase(1950,1060,"100121",".21x02"),
      ...phrase(8310,930,"212100","10x2x1"),
      ...phrase(13890,860,"121012","20x12x"),
      ...phrase(19050,780,"210121","1xx20x"),
    ]
  },
  {
    id:"tianmen", name:"龍隱天門", scene:"dragon", speed:"疾風", prize:8, sight:2220,
    verse:"月輪下，白龍銜著最後一顆星。穿過天門，送它歸位。",
    end:"群星歸位。白龍昂首長吟，天門外傳來一聲遙遠的回響。",
    gates:[
      ...phrase(1850,910,"112100",".20x12"),
      ...phrase(7310,785,"121020","x0xx11"),
      ...phrase(12020,695,"012101","x0x2xx"),
      ...phrase(16190,840,"201202","1xx0xx"),
      ...phrase(21230,650,"101210","xx2xxx"),
    ]
  },
  {
    id:"kunmeng", name:"鯤夢星河", scene:"whale", speed:"星潮", prize:10, sight:2010,
    verse:"巨鯤入夢。青玉補心火，卻會中斷連收。",
    end:"星河翻湧，巨鯤扶搖直上。你與阿璃乘著晨風，回到初見的青崖。",
    gates:[
      ...current(2100,830,"120210",2),
      ...current(7080,775,"101202",1),
      ...current(11730,725,"212001",0),
      ...current(16080,655,"021201",2),
      ...current(20010,795,"121021",0),
      ...current(24780,640,"202101",2),
      ...current(28620,600,"012102",0),
    ]
  }
];

export interface Tally {
  path: string;
  lights: number;
  combo: number;
  longest: number;
  points: number;
  life: number;
  ward: boolean;
}
export const blankTally = (): Tally => ({
  path:"", lights:0, combo:0, longest:0, points:0, life:3, ward:false,
});

export type Outcome = "star" | "ward" | "blocked" | "hit" | "miss" | "heal" | "full";
export const wardCombo = 5;
export function decide(t:Tally, gate:Gate, lane:Lane): Outcome {
  t.path += lane;
  if (gate.star === lane) {
    t.lights++;
    t.combo++;
    t.longest = Math.max(t.longest,t.combo);
    t.points += 100 + Math.min(t.combo-1,10)*10;
    if (!t.ward && t.combo === wardCombo) {
      t.ward = true;
      return "ward";
    }
    return "star";
  }
  t.combo = 0;
  if (gate.jade === lane) {
    if (t.life === 3) return "full";
    t.life++;
    return "heal";
  }
  if (!hasFire(gate,lane)) return "miss";
  if (t.ward) { t.ward = false; return "blocked"; }
  t.life--;
  return "hit";
}

export function targets(course:Course) {
  const count = course.gates.length;
  return [Math.ceil(count/2), Math.ceil(count*.75), count];
}

export function rating(course:Course, t:Tally):number {
  if (t.life<=0 || t.path.length!==course.gates.length) return 0;
  return targets(course).filter(goal => t.lights>=goal).length;
}

export function review(course:Course, path:unknown) {
  if (typeof path !== "string" || path.length !== course.gates.length || /[^012]/.test(path)) return null;
  const run = blankTally();
  for (let i=0; i<path.length; i++) {
    decide(run,course.gates[i], Number(path[i]) as Lane);
    if (run.life===0) return null;
  }
  const medals = rating(course,run);
  return medals ? {...run,medals} : null;
}

export type StarBook = Partial<Record<string, string>>;
export function validBook(input:unknown): input is StarBook {
  if (typeof input!=="object" || !input || Array.isArray(input)) return false;
  const book = input as StarBook;
  const keys = Object.keys(book);
  if (keys.length > courses.length) return false;
  // Only consecutive, actually completed routes can appear in a save.
  return courses.slice(0,keys.length).every(c=>Object.hasOwn(book,c.id) && review(c,book[c.id]));
}
export function unlocked(book:StarBook | undefined, index:number) {
  return Number.isInteger(index) && index>=0 && index<courses.length &&
    (index===0 || !!review(courses[index-1],book?.[courses[index-1].id]));
}
export function totalMedals(book?:StarBook) {
  return courses.reduce((sum,c)=>sum+(review(c,book?.[c.id])?.medals ?? 0),0);
}

/** First clear pays two shares. Each extra medal is worth one share. */
export function credit(book:StarBook | undefined, index:number, path:string) {
  if (!unlocked(book,index)) return null;
  const course = courses[index];
  const run = review(course,path);
  if (!run) return null;
  const prior = review(course,book?.[course.id]);
  const extra = run.medals - (prior?.medals ?? 0);
  const best = extra>0 || (extra===0 && run.points>(prior?.points ?? 0));
  const stones = Math.max(0,extra + (prior ? 0 : 1))*course.prize;
  return {run, best, stones, cultivation:stones*3,
    book:best ? {...book,[course.id]:path} : book};
}
