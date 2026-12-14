import { blankTally, decide, type Course, type Lane, type Outcome, type Tally } from "./starChart";

export interface Crossing {
  course: Course;
  tally: Tally;
  elapsed: number;
  from: number;
  target: Lane;
  changedAt: number;
  last: Outcome | null;
}
export function startRun(course: Course): Crossing {
  return {course, tally:blankTally(),elapsed:0, from:1, target:1, changedAt:0, last:null};
}
export function complete(r: Crossing) {
  return r.tally.life<=0 || r.tally.path.length>=r.course.gates.length;
}

/** The same interpolation is sampled both for hit testing at the exact
 * crossing time and for rendering between crossings. Positions are in lanes. */
export function altitude(r:Crossing, at = r.elapsed) {
  const x = Math.max(0,Math.min(1,(at-r.changedAt)/180));
  return r.from+(r.target-r.from)*(x*x*(3-2*x));
}

export function steer(r: Crossing, next: Lane) {
  if (r.target===next || complete(r)) return;
  r.from = altitude(r);
  r.target = next;
  r.changedAt = r.elapsed;
}

/** Absolute gameplay milliseconds excluding pause. A slow draw cannot
 * tunnel through a gate. The caller advances to the input time before steering. */
export function advanceTo(r: Crossing, to:number) {
  if (!Number.isFinite(to) || to<r.elapsed || complete(r)) return;
  while (!complete(r)) {
    const gate = r.course.gates[r.tally.path.length];
    if (gate.at > to) break;
    const lane = Math.round(altitude(r,gate.at)) as Lane;
    r.last = decide(r.tally,gate,lane);
    r.elapsed = gate.at;
  }
  if (!complete(r)) r.elapsed = to;
}

/** In quiet/step mode input advances exactly one column, without a timer. */
export function stepChoice(r: Crossing, lane: Lane) {
  if (complete(r)) return;
  r.from = r.target = lane;
  r.changedAt = r.elapsed;
  advanceTo(r,r.course.gates[r.tally.path.length].at);
}

export function laneFromHeight(y:number):Lane {
  return y<.39 ? 0 : y<.61 ? 1 : 2;
}
