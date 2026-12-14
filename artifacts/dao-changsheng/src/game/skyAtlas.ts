import type { Tile } from "./skyBatch";

const base = import.meta.env.BASE_URL;
export const skyURL = (id:string) => base + (base.endsWith("/") ? "" : "/") + "star/" + id + ".webp";

export async function imageAsset(id:string) {
  const image = new Image();
  image.decoding = "async";
  image.src = skyURL(id);
  await image.decode();
  return image;
}

const grid = (n:number,columns:number,x:number,y:number,w:number,h:number) =>
  Array.from({length:n},(_,i):Tile=>[x+(i%columns)*w,y+Math.floor(i/columns)*h,w,h]);

export const tiles = {
  rider:grid(4,2,0,0,480,320),
  fox:grid(8,4,968,660,140,140),
  cliffs:[[0,648,480,384],[480,648,480,384]] as Tile[],
  cloud:[[0,1072,480,172],[480,1072,480,172]] as Tile[],
  star:[973,0,226,218] as Tile, fire:[1210,0,236,218] as Tile,
  jade:[968,220,240,260] as Tile, lantern:[1208,220,240,260] as Tile,
  gold:[978,968,128,128] as Tile, mint:[1114,968,128,128] as Tile,
  red:[1250,968,128,128] as Tile, night:[1386,968,128,128] as Tile,
  glint:[975,1120,96,96] as Tile, ribbon:[976,508,520,58] as Tile,
  ring:[1112,1112,192,192] as Tile, ward:[1328,1112,192,192] as Tile,
};

function halo(c:CanvasRenderingContext2D, tile:Tile, tint:string, core:string) {
  const [x,y,w]=tile;
  const g=c.createRadialGradient(x+w/2,y+w/2,0,x+w/2,y+w/2,w*.5);
  g.addColorStop(0,core);
  g.addColorStop(.23,tint+"c0");
  g.addColorStop(.53,tint+"42");
  g.addColorStop(1,tint+"00");
  c.fillStyle=g;
  c.fillRect(x,y,w,w);
}
function orbit(c:CanvasRenderingContext2D, tile:Tile, tint:string) {
  c.save();
  const [x,y,w]=tile;
  c.translate(x+w*.5,y+w*.5);
  const glow=c.createRadialGradient(0,0,35,0,0,93);
  glow.addColorStop(0,tint+"00");
  glow.addColorStop(.82,tint+"19");
  glow.addColorStop(.92,tint+"9a");
  glow.addColorStop(1,tint+"00");
  c.fillStyle=glow;
  c.fillRect(-94,-94,188,188);
  c.strokeStyle=tint;
  for(const r of [78,86]) {
    c.lineWidth=r===78?1.25:2;
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
  }
  c.fillStyle="#ffffec";
  for(let i=0;i<12;i++) {
    c.rotate(Math.PI/6);
    c.beginPath();
    c.moveTo(82,-3);c.lineTo(94,0);c.lineTo(82,3);c.lineTo(72,0);c.closePath();c.fill();
  }
  c.restore();
}

export async function buildAtlas() {
  const [rider,fox,islands,tokens]=await Promise.all(["rider","arli","islands","tokens"].map(imageAsset));
  const sheet=document.createElement("canvas");
  sheet.width=1536;
  sheet.height=1312;
  const c=sheet.getContext("2d");
  if(!c)throw new Error("無法載入圖像");
  c.imageSmoothingQuality="high";
  c.drawImage(rider,0,0,960,640);
  c.drawImage(tokens,968,0,480,480);
  // Face the incoming hazard toward the rider.
  c.clearRect(1208,0,240,218);
  c.save();
  c.translate(1448,0);c.scale(-1,1);
  c.drawImage(tokens,384,0,384,349,0,0,240,218);
  c.restore();
  c.drawImage(islands,0,648,960,640);
  c.drawImage(fox,968,660,560,280);
  halo(c,tiles.gold,"#ffab2d","#fffbe1");
  halo(c,tiles.mint,"#3acfcf","#ecffff");
  halo(c,tiles.red,"#dc3424","#ff8c43");
  halo(c,tiles.night,"#102f42","#0d2232");
  orbit(c,tiles.ring,"#ffe8a5");
  orbit(c,tiles.ward,"#8bffff");
  c.save();
  c.translate(1023,1168);
  c.fillStyle="#fffde5";
  c.beginPath(); c.moveTo(46,0);
  for(let i=0;i<4;i++){ c.quadraticCurveTo(2,2,0,46); c.rotate(Math.PI*.5); }
  c.closePath(); c.fill(); c.restore();
  const ribbon=c.createLinearGradient(976,0,1496,0);
  ribbon.addColorStop(0,"#73ebfa00");
  ribbon.addColorStop(.6,"#b4fbffee");
  ribbon.addColorStop(1,"#fff6d6");
  c.fillStyle=ribbon;
  c.beginPath(); c.moveTo(976,550); c.bezierCurveTo(1220,560,1350,509,1496,535);
  c.bezierCurveTo(1380,521,1310,573,976,550); c.fill();
  return sheet;
}
