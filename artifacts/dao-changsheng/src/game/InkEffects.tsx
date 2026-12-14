import { useContext, useLayoutEffect, useRef } from "react";
import { Graphics, runFrames } from "./Graphics";
import type { Clip, combatStyles } from "./motion";

type Context = CanvasRenderingContext2D;
type Style = typeof combatStyles[keyof typeof combatStyles];
type Weather = "maples" | "mist" | "gather" | "ascend" | "pet" | "treasure" | "arena";
const tau = 2 * Math.PI;
const cap = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => 1 - (1 - cap(v)) ** 3;
const seed = (n: number) => ((n * 71.3741) % 1 + 1) % 1;
const gold = "#f9cb67";
const jade = "#49ffea";

// Gradients are rasterized once per colour. Painting the same glowing grains
// on every frame used to allocate dozens of radial gradients per repaint.
const halos = new Map<string, HTMLCanvasElement>();
function light(c: Context, x: number, y: number, r: number, color: string) {
  if (r < .4) return;
  let sprite = halos.get(color);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = 128;
    const ink = sprite.getContext("2d");
    if (!ink) return;
    const gradient = ink.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "#fffce4");
    gradient.addColorStop(.14, color + "df");
    gradient.addColorStop(.44, color + "5a");
    gradient.addColorStop(1, color + "00");
    ink.fillStyle = gradient;
    ink.fillRect(0, 0, 128, 128);
    halos.set(color, sprite);
  }
  c.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
}

const spine = new Float32Array(2 * 33);
const edge = new Float32Array(2 * 33);
const profile = Array.from({length:33}, (_, i) => Math.sin(Math.PI*i/32) ** .7 * (.3 + .7*i/32));

/** Tapered, articulated trails. The tip leads the body instead of scaling a flat graphic. */
function trail(c: Context, point: (t: number) => [number, number], width: number, color: string, start = 0, end = 1) {
  if (start >= end) return;
  c.beginPath();
  for (let i = 0; i <= 32; i++) {
    const [x,y] = point(start + i / 32 * (end - start));
    spine[i*2] = x;
    spine[i*2+1] = y;
  }
  for (let i = 0; i <= 32; i++) {
    const j = i*2;
    const a = Math.max(0,j-2), b = Math.min(64,j+2);
    const dx = spine[b] - spine[a];
    const dy = spine[b+1] - spine[a+1];
    const d = width * profile[i] / (Math.sqrt(dx*dx + dy*dy) || 1);
    c.lineTo(spine[j] - dy*d, spine[j+1] + dx*d);
    edge[j] = spine[j] + dy*d;
    edge[j+1] = spine[j+1] - dx*d;
  }
  for (let j = 64; j >= 0; j-=2) c.lineTo(edge[j],edge[j+1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function burst(c: Context, x: number, y: number, size: number, time: number, color: string, count: number) {
  if (time < 0 || time > 1) return;
  c.save();
  c.translate(x, y);
  c.globalCompositeOperation = "lighter";
  const k = ease(time);
  light(c, 0, 0, size * .52 * (1 - k), color);
  for (let i = 0; i < count; i++) {
    const a = tau * seed(i + 17.3);
    const v = (.26 + .85 * seed(i * 9.71 + 3)) * size;
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v * .82;
    const d = k * .75 + time * .25;
    c.globalAlpha = (1 - time ** 1.6) * (.46 + .54 * seed(4 * i));
    c.lineWidth = Math.max(1, (2 - time) * (1 + seed(7 * i)));
    c.strokeStyle = i % 3 === 1 ? "#fff8db" : color;
    c.beginPath();
    c.moveTo(dx * d, dy * d + time * time * size * .25);
    const tail = Math.max(0, d - .17 * (1 - time) ** 2);
    c.lineTo(dx * tail, dy * tail + time * time * size * .25);
    c.stroke();
  }
  c.restore();
}

function blow(c: Context, w: number, h: number, elapsed: number, clip: Clip, style: Style) {
  const incoming = clip.movement === "counter";
  const heavy = clip.movement === "skill";
  const finish = clip.movement === "finish";
  const scale = Math.min(h * .86, w);
  const x = w * (incoming ? .275 : .715);
  const y = h * .626;
  const hit = (elapsed - clip.contact) / (clip.duration - clip.contact);
  const t = cap(elapsed / Math.max(1, clip.contact));
  // A brief ring and brush flecks frame contact. They fade before recovery.
  if (hit >= 0 && hit < .63) {
    const k = ease(hit / .63);
    c.save();
    c.translate(x,y);
    c.rotate(incoming ? .4 : -.42);
    c.globalAlpha = (1-k)*.83;
    for (let j=0; j<2; j++) {
      c.lineWidth = Math.max(1,(1-k) * (j ? 3 : 7));
      c.strokeStyle = j ? "#ffe7a6" : incoming ? "#832f26" : "#183d42";
      const r = (.068 + k * (heavy ? .24 : .14)) * scale;
      c.beginPath();
      c.ellipse(0,0,r*(.55+j*.12),r,0,.11+j,5.87+j);
      c.stroke();
    }
    c.restore();
  }
  const color = incoming ? "#ff8764" : style === "body" ? "#ffab47" : style === "spell" ? jade : gold;
  if (finish) {
    burst(c, x, y, scale * .48, hit, gold, 42);
    return;
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = cap(1 - Math.max(0, hit) * 1.75);
  if (incoming) {
    for (let i = -1; i < 2; i++) {
      trail(c, u => [x + (.33 - u * .46 + i * .033) * scale, y + (u * .38 - .21 + i * .025) * scale],
        scale * .007, "#ffae7b", cap(hit * 2), cap(t * 1.75 - 1.07 + hit * .72));
    }
  } else if (style === "spell") {
    const orb = cap((t - .48) / .52);
    const origin = w * .34;
    const r = scale * (heavy ? .109 : .071);
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3 + t * 3.1;
      const px = origin + (x - origin) * orb;
      const py = y - Math.sin(orb * Math.PI) * .08 * scale;
      light(c, px + Math.cos(a) * r * (1 - orb) * .55, py + Math.sin(a) * r * (1 - orb) * .55,
        r * t * .73, [jade, "#83ccff", gold][i]);
      trail(c, u => [origin + u * (x - origin), y + Math.sin(Math.PI * u) * (Math.sin(a + u * 5) - 1) * r],
        r * .078, i === 0 ? gold : jade, cap(hit * 2), orb);
    }
  } else if (style === "body") {
    light(c, w * .38 + w * .31 * t ** 4, y, scale * .125 * t, color);
    for (let i = 0; i < 3; i++) {
      const ring = cap(hit * 2.4 - i * .29);
      if (ring <= 0 || ring >= 1) continue;
      c.strokeStyle = i === 0 ? "#fff3bb" : color;
      c.lineWidth = (1 - ring) * scale * .018;
      c.beginPath();
      c.ellipse(x + ring * scale * .08, y, ring * scale * .11, ring * scale * (heavy ? .33 : .23), -.35, 0, tau);
      c.stroke();
    }
  } else {
    for (let i = 0; i < (heavy ? 3 : 1); i++) {
      const begin = cap(hit * 1.65 - .1 * i);
      const end = cap(2 * (t - .55) + hit * 1.6 - i * .23);
      const spline = (u: number): [number, number] => [
        w * (.45 + u * .421),
        y + scale * ((i === 1 ? -1 : 1) * (.455 * u - .25 + .071 * Math.sin(u * Math.PI)) - i * .018)
      ];
      trail(c, spline, scale * .032, i === 1 ? "#53e7ff66" : "#ffac4477", begin, end);
      trail(c, spline, scale * .012, "#fff6ce", begin, end);
      if (end > begin) light(c, ...spline(end), scale * .06, gold);
    }
  }
  c.restore();
  burst(c, x, y, scale * (heavy ? .37 : .23), hit, color, heavy ? 36 : 18);
}

function landscape(c: Context, w: number, h: number, seconds: number, weather: Weather) {
  const scale = Math.min(w, h);
  const rise = weather === "ascend";
  if (weather === "maples" || weather === "mist") {
    const count = weather === "maples" ? 10 : 5;
    for (let i = 0; i < count; i++) {
      const t = seconds * (.047 + seed(i + 7) * .052) + 7.5 * seed(i + 31);
      const u = t % 1;
      const x = w * ((.92 + seed(i * 9)) % 1 - .3 * u + .1 * Math.sin(t * 12));
      const y = h * (u * 1.22 - .1);
      const size = Math.min(14, scale * (.008 + .013 * seed(i * 6.1)));
      c.save();
      c.translate(x, y);
      c.rotate(t * 8 + Math.sin(t * 15));
      c.scale(size * Math.cos(t * 11), size);
      c.fillStyle = i % 2 ? "#a73522b2" : "#da5e34be";
      c.beginPath();
      c.moveTo(-1, 0);
      c.quadraticCurveTo(-.3, -.77, 1, 0);
      c.quadraticCurveTo(-.2, .57, -1, 0);
      c.fill();
      c.restore();
    }
  }
  c.globalCompositeOperation = "lighter";
  const gather = weather === "gather";
  const center = rise ? .5 : .545;
  if (gather || rise) {
    const cycle = seconds * 1.04;
    const radius = scale * (.31 + .026 * Math.cos(cycle));
    for (let j = 0; j < 3; j++) {
      const a = cycle * (j % 2 ? -1.23 : 1) + j * 2.3;
      const point = (u: number): [number, number] => [
        w * center + radius * Math.cos(u * 2.95 + a) * (1 - .14 * u),
        h * (rise ? .7 : .64) + radius * (.21 * Math.sin(u * 2.95 + a) - u * .33 + .04 * j)
      ];
      c.globalAlpha = .65;
      trail(c, point, scale * .0037, j === 1 && !rise ? jade : "#ffe196");
      light(c, ...point(.92), scale * .026, j === 1 ? jade : gold);
    }
    c.globalAlpha = .44 + .23 * Math.sin(2 * cycle);
    light(c, w * center, h * (rise ? .54 : .584), scale * .102, rise ? gold : jade);
  }
  for (let i = 0; i < (rise ? 50 : 24); i++) {
    const t = (seed(i * 7 + 15) + seconds * (.072 + .091 * seed(i * 3.2))) % 1;
    const radius = scale * (.16 + .33 * seed(i * 1.62)) * (1 - .89 * t);
    const x = gather ? w * center + Math.cos(t * 7 + i * 5.7) * radius
      : w * seed(11.6 * i) + scale * .05 * Math.sin(t * 4 + i);
    const y = gather ? h * (.72 - t * .21) + .3 * radius * Math.sin(i + t * 7) : h * (1 - t);
    c.globalAlpha = Math.sin(t * Math.PI) * .97;
    light(c, x, y, 2 + seed(i * 9) * 4.5, i % 4 === 0 ? jade : gold);
  }
  c.globalAlpha = 1;
  if (rise || weather === "treasure" || weather === "pet") {
    burst(c, w * .5, h * (rise ? .54 : .62), scale * (rise ? .62 : .32), seconds / 1.25, rise ? gold : "#ffd0a2", rise ? 50 : 25);
  }
}

function arena(c:Context, w:number, h:number, t:number, charge:boolean) {
  const size = Math.min(w,h);
  c.save();
  for (let i=1; i<=18; i++) {
    const s = (t * (.07 + .08*seed(i*2.4)) + seed(i*.76))%1;
    const x = w*((seed(i*1.71) + s*.18 + Math.sin(i+t*.45)*.034)%1);
    const y = h*(.93-s*.51);
    c.globalAlpha = Math.sin(s*Math.PI)*.85;
    light(c,x,y,1.3+seed(i*7)*4.7,i%4===0?jade:gold);
  }
  if (charge) {
    const x = w*.74, y = h*.67;
    c.globalCompositeOperation = "lighter";
    for (let i=0;i<12;i++) {
      const u = (seed(i)+t*1.48)%1;
      const a = i*2.4 + u*.72;
      const d = (.045 + (1-u)*.22)*size;
      c.globalAlpha = Math.sin(Math.PI*u);
      light(c,x+Math.cos(a)*d,y+Math.sin(a)*d*.82,3+u*8,"#ff7339");
    }
  }
  c.restore();
}

export function InkEffects({weather, clip, charge=false, style = "sword"}: {
  weather?: Weather; clip?: Clip | null; charge?: boolean; style?: Style;
}) {
  const element = useRef<HTMLCanvasElement>(null);
  const graphics = useContext(Graphics)!;
  const impact = useRef({clip,start:0});
  const charging = useRef(charge);
  useLayoutEffect(() => { impact.current = {clip, start:performance.now()}; }, [clip]);
  useLayoutEffect(() => { charging.current = charge; }, [charge]);
  useLayoutEffect(() => {
    const canvas = element.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const start = performance.now();
    return runFrames(canvas, graphics, (now,w,h) => {
      c.clearRect(0,0,w,h);
      c.save();
      const elapsed = Math.max(0, now - start);
      if (weather === "arena") arena(c,w,h,elapsed/1000,charging.current);
      else if (weather) landscape(c,w,h,elapsed/1000,weather);
      const {clip: hit, start: trigger} = impact.current;
      if (hit && now - trigger < hit.duration) blow(c,w,h,Math.max(0,now-trigger),hit,style);
      c.restore();
    }, (w,h) => c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0));
  }, [weather, style, graphics]);
  return <canvas className="ink-effects" aria-hidden="true" ref={element}/>;
}
