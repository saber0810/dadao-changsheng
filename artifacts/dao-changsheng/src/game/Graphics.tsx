import { createContext, useContext, useMemo, useRef, useState } from "react";
import { backingSize, frameGate, frameModes, qualityGovernor, readMode, type FrameMode } from "./cadence";

function get(key: string) {
  try { return localStorage.getItem("dao-pref-" + key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem("dao-pref-" + key, value); } catch { /* Keep session preferences. */ }
}

export function useGraphics() {
  const [mode, choose] = useState(() => readMode(get("fps")));
  const [show, enable] = useState(() => get("meter") === "yes");
  const counter = useRef<HTMLSpanElement>(null);
  return useMemo(() => ({
    mode, show, counter,
    select: (next: FrameMode) => { choose(next); save("fps", next); },
    toggle: () => { enable(!show); save("meter", show ? "no" : "yes"); },
  }), [mode, show]);
}

export const Graphics = createContext<ReturnType<typeof useGraphics> | null>(null);

export function RenderControls({still}: {still:boolean}) {
  const graphics = useContext(Graphics)!;
  const {mode, show, select, toggle} = graphics;
  return <div className="performance">
    <div className="speed-label">動效幀率 <small>{still ? "已減少動態" : "依裝置效能調整"}</small></div>
    <div className="speed-choice" role="group" aria-label="動效幀率上限">
      {(["saver","smooth","native"] as const).map(k=>
        <button type="button" key={k} aria-pressed={mode===k} data-testid={"speed-"+k}
          onClick={() => select(k)}>{frameModes[k].label}<small>上限 {frameModes[k].hz}</small></button>)}
    </div>
    <button className="switch" type="button" role="switch" data-testid="toggle-fps"
      aria-checked={show} onClick={toggle}>
      <span>顯示動效幀率</span><em>{show ? "開啟" : "關閉"}</em><i/></button>
    <p>數字表示每秒實際繪製的次數。靜止時隱藏，戰鬥速度維持不變。</p>
  </div>;
}

export function FrameGauge() {
  const graphics = useContext(Graphics)!;
  return <span ref={graphics.counter} className="frame-gauge" aria-hidden="true" hidden/>;
}

type FrameDraw = (time: number, width: number, height: number) => void;

/** One production drawing clock per visible surface. No React state in the
 * animation loop. Count submitted frames (excluding skipped browser callbacks). */
export function runFrames(canvas: HTMLCanvasElement, graphics: ReturnType<typeof useGraphics>,
  draw: FrameDraw, resize: (w:number,h:number) => void, staticFrame = false) {
  const {mode, show, counter} = graphics;
  const due = frameGate(mode);
  const quality = qualityGovernor(mode);
  let width = 0, height = 0, ratio = 1;
  let animation = 0, sample = 0, frames = 0;
  const updateSize = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const pixels = backingSize(w,h,window.devicePixelRatio,mode,ratio);
    if (width===w && height===h && pixels.width===canvas.width && pixels.height===canvas.height) return;
    width = w;
    height = h;
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    resize(w,h);
    if (staticFrame) draw(performance.now(),width,height);
  };
  const count = (now: number) => {
    if (sample === 0) { sample = now; return; }
    frames++;
    if (now - sample < 950) return;
    if (counter.current) {
      counter.current.textContent = Math.round(frames*1000/(now-sample))+" FPS";
      counter.current.hidden = false;
    }
    sample = now;
    frames = 0;
  };
  const frame = (now: number) => {
    if (document.hidden) return;
    if (due(now)) {
      const next = quality(now);
      if (next) { ratio = next; updateSize(); }
      draw(now,width,height);
      if (show) count(now);
    }
    animation = requestAnimationFrame(frame);
  };
  const visibility = () => {
    cancelAnimationFrame(animation);
    frames = sample = 0;
    if (counter.current) counter.current.hidden = true;
    if (!document.hidden && !staticFrame) animation = requestAnimationFrame(frame);
  };
  const observer = new ResizeObserver(updateSize);
  observer.observe(canvas);
  updateSize();
  document.addEventListener("visibilitychange",visibility);
  visibility();
  return () => {
    cancelAnimationFrame(animation);
    document.removeEventListener("visibilitychange",visibility);
    observer.disconnect();
    if (counter.current) counter.current.hidden = true;
  };
}
