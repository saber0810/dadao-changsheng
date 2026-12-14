/** Time in milliseconds. A cap controls presentation only, never the game clock. */
export const frameModes = {
  smooth: {hz:60, pixels:1_250_000, label:"流暢"},
  native: {hz:120, pixels:1_650_000, label:"高幀"},
  saver: {hz:30, pixels:620_000, label:"省電"},
} as const;
export type FrameMode = keyof typeof frameModes;

export function readMode(value: string | null): FrameMode {
  return value === "native" || value === "saver" ? value : "smooth";
}

/** Preserve the fractional remainder on 90/120/144 Hz panels. Scheduling from the
 * last displayed frame instead would turn 60 on a 90 Hz panel into 45. */
export function frameGate(mode: FrameMode) {
  const step = 1000 / frameModes[mode].hz;
  let due = -Infinity;
  return (now: number) => {
    if (now + .6 < due) return false;
    due = now - due > step * 2 ? now + step :
      due + step * (1 + Math.max(0, Math.floor((now + .6 - due) / step)));
    return true;
  };
}

export function backingSize(w: number, h: number, density: number, mode: FrameMode, scale = 1) {
  const {pixels} = frameModes[mode];
  const d = Math.min(2, density || 1, Math.sqrt(pixels / Math.max(1, w * h))) * scale;
  return {
    width: Math.max(1, Math.floor(w * d)),
    height: Math.max(1, Math.floor(h * d)),
  };
}

/** Reduce fill cost only after sustained overload, not on a single late frame.
 * The lower pixel ratio lasts for this scene and does not throttle simulation. */
export function qualityGovernor(mode: FrameMode) {
  let last = 0, sample = 0, late = 0, level = 0;
  const target = mode === "saver" ? 30 : 60;
  return (now: number) => {
    if (last && now - last < 160) {
      if (now - last > 1500 / target + 1) late++;
      sample++;
    }
    last = now;
    if (sample < 72 || level === 2) return;
    const slow = late >= 18;
    late = sample = 0;
    return slow ? (++level === 1 ? .8 : .65) : undefined;
  };
}
