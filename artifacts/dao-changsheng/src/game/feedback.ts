import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { battleClips, freshEvents, heldMeters, withImpactValues, type Clip, type TimedClip } from "./motion";
import type { GameState } from "./types";

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(listener: () => void) {
  motionQuery.addEventListener("change", listener);
  document.addEventListener("visibilitychange", listener);
  return () => {
    motionQuery.removeEventListener("change", listener);
    document.removeEventListener("visibilitychange", listener);
  };
}

function preference(key: string) {
  try { return localStorage.getItem("dao-pref-" + key) === "yes"; } catch { return false; }
}
function remember(key: string, value: boolean) {
  try { localStorage.setItem("dao-pref-" + key, value ? "yes" : "no"); } catch { /* In-memory controls remain usable. */ }
}

export function useMotion() {
  const [quiet, setQuiet] = useState(() => preference("still"));
  const system = useSyncExternalStore(subscribe, () => motionQuery.matches);
  const hidden = useSyncExternalStore(subscribe, () => document.hidden);
  return {still: system || quiet || hidden, system, quiet, toggle: () => {
    setQuiet(!quiet);
    remember("still", !quiet);
  }};
}

/** A short performance queue, independent from simulation time and save state.
 * At a shared engine tick the hero connects first, then the beast counters. */
export function useBattleMotion(state: GameState, still: boolean, techniqueReady: boolean,
  onImpact: (clip: Clip) => void) {
  const [sequence, setSequence] = useState<TimedClip[]>([]);
  const [landed, setLanded] = useState<string>();
  const previous = useRef(state);
  const impact = useRef(onImpact);
  const clip = sequence[0] ?? null;
  useLayoutEffect(() => { impact.current = onImpact; });
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = state;
    const entries = freshEvents(state, before.log[0]?.id, Date.now());
    const reset = still || before.createdAt !== state.createdAt ||
      entries.some(e => /^(妖王現身|遭遇敵人)：/.test(e.text));
    const clips = still ? [] : battleClips(state, entries, techniqueReady);
    if (reset) {
      setSequence(clips);
      setLanded(undefined);
    } else if (clips.length) {
      const added = withImpactValues(before, state, clips);
      // Preserve the active animation, discard stale backlogs after a long gap.
      setSequence(list => list.length ? [list[0], ...[...list.slice(1), ...added].slice(-4)] : added);
    }
  }, [state, still, techniqueReady]);
  useLayoutEffect(() => {
    if (!clip || still) return;
    const hit = window.setTimeout(() => {
      setLanded(clip.event.id);
      impact.current(clip);
    }, clip.contact);
    const end = window.setTimeout(() => setSequence(q => q.slice(1)), clip.duration);
    return () => {
      window.clearTimeout(hit);
      window.clearTimeout(end);
    };
  }, [clip, still]);
  return { clip, meters: heldMeters(sequence, landed) };
}

export type Cue = "tap" | "open" | "pet" | "equip" | "strike" | "spell" | "counter" | "finish" | "ascend" | "explore" | "spark" | "guard" | "burn";

/** Original pentatonic plucked notes. Free all voices after their decay.
 * AudioContext is created only after a player gesture and stays optional. */
function instrument(context: AudioContext) {
  const bus = context.createGain();
  bus.gain.value = .46;
  const delay = context.createDelay(.5);
  const echo = context.createGain();
  const damper = context.createBiquadFilter();
  delay.delayTime.value = .212;
  echo.gain.value = .21;
  damper.frequency.value = 1900;
  bus.connect(context.destination);
  bus.connect(delay).connect(damper).connect(echo).connect(delay);
  echo.connect(context.destination);
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * .4), context.sampleRate);
  const samples = noise.getChannelData(0);
  // A deterministic noise table keeps sound generation out of the game's RNG.
  let seed = 712367;
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 16807) % 2147483647;
    samples[i] = seed / 1073741824 - 1;
  }
  function note(hz: number, when: number, length: number, amplitude: number, bend = 1) {
    const t = context.currentTime + when;
    for (const [ratio, weight, decay] of [[1, 1, 1], [2.004, .29, .61], [3.01, .12, .37], [5.02, .045, .26]]) {
      const osc = context.createOscillator();
      const gain = context.createGain();
      const end = t + length * decay;
      osc.frequency.setValueAtTime(hz * ratio * bend, t);
      osc.frequency.exponentialRampToValueAtTime(hz * ratio, t + .085);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(amplitude * weight, t + .009);
      gain.gain.exponentialRampToValueAtTime(.00005, end);
      osc.connect(gain).connect(bus);
      osc.start(t);
      osc.stop(end + .02);
    }
  }
  function rush(low: number, high: number, length: number) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = .75;
    const gain = context.createGain();
    const t = context.currentTime;
    filter.frequency.setValueAtTime(low, t);
    filter.frequency.exponentialRampToValueAtTime(high, t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(.32, t + length * .24);
    gain.gain.exponentialRampToValueAtTime(.0001, t + length);
    source.connect(filter).connect(gain).connect(bus);
    source.start(t);
    source.stop(t + length);
  }
  return (cue: Cue) => {
    if (cue === "strike" || cue === "counter" || cue === "spell") {
      rush(cue === "counter" ? 560 : 2600, 180, .24);
      note(cue === "counter" ? 72 : 98, 0, .34, .32, 2.65);
      if (cue === "spell") note(880, .07, 1.1, .105, .75);
      return;
    }
    if (cue === "spark" || cue === "guard" || cue === "burn") {
      if (cue === "burn") { rush(840,140,.15); note(147,0,.22,.12,.7); }
      else {
        note(880,0,.28,.09);
        note(cue==="guard" ? 1760 : 1174.66,.055,.42,.064);
        if (cue==="guard") note(1318.51,.14,.61,.09);
      }
      return;
    }
    const melody = {
      tap: [587.33], open: [293.66, 440, 659.26, 880], pet: [880, 1174.66],
      equip: [440, 659.26], finish: [293.66, 369.99, 440, 739.99],
      ascend: [146.83, 293.66, 440, 493.88, 659.26, 880, 1174.66],
      explore: [440, 369.99, 493.88],
    }[cue];
    melody.forEach((hz, index) => note(hz, index * .095, cue === "tap" ? .28 : 1.75, cue === "tap" ? .09 : .135));
  };
}

export function useSound() {
  const [enabled, setEnabled] = useState(() => preference("sound"));
  const [unavailable, setUnavailable] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const voice = useRef<ReturnType<typeof instrument> | null>(null);
  const unlock = useCallback(() => {
    if (document.hidden) return;
    try {
      if (!audio.current) {
        audio.current = new AudioContext();
        voice.current = instrument(audio.current);
      }
      if (audio.current.state === "suspended") void audio.current.resume().catch(() => {});
    } catch { setUnavailable(true); }
  }, []);
  const play = useCallback((cue: Cue) => {
    if (!enabled || document.hidden) return;
    voice.current?.(cue);
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    const visible = () => {
      if (document.hidden) void audio.current?.suspend().catch(() => {});
      else void audio.current?.resume().catch(() => {});
    };
    document.addEventListener("visibilitychange", visible);
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
      const context = audio.current;
      if (context && context.state !== "closed") void context.close().catch(() => {});
      audio.current = null;
      voice.current = null;
    };
  }, [enabled, unlock]);
  return {enabled: enabled && !unavailable, unavailable, play, toggle: () => {
    if (!enabled) { unlock(); voice.current?.("open"); }
    setEnabled(!enabled);
    remember("sound", !enabled);
  }};
}
