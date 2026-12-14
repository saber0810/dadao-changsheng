/** The entire flight (rider, fox, clouds, relics, sparks and trails) uses one
 * premultiplied texture and one WebGL2 draw call. A 2D backend uses exactly
 * the same coordinates and art when a GPU context is unavailable. */
export type Tile = readonly [x:number, y:number, width:number, height:number];
export interface SkyBatch {
  readonly canvas: HTMLCanvasElement;
  readonly backend: "webgl2" | "2d";
  begin: (w:number,h:number) => void;
  sprite: (tile:Tile,x:number,y:number,width:number,height?:number,angle?:number,alpha?:number) => void;
  flush: () => void;
  dispose: () => void;
}

function canvasBatch(atlas:HTMLCanvasElement):SkyBatch {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("畫布暫時無法使用");
  return {
    canvas, backend:"2d",
    begin(w,h) {
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      ctx.clearRect(0,0,w,h);
    },
    sprite(tile,x,y,w,h=w*tile[3]/tile[2],angle=0,alpha=1) {
      if (alpha<=0 || w<=0 || h<=0) return;
      ctx.globalAlpha=Math.min(1,alpha);
      if (angle) {
        ctx.save();
        ctx.translate(x,y);ctx.rotate(angle);
        ctx.drawImage(atlas,tile[0],tile[1],tile[2],tile[3],-w*.5,-h*.5,w,h);
        ctx.restore();
      } else ctx.drawImage(atlas,tile[0],tile[1],tile[2],tile[3],x-w*.5,y-h*.5,w,h);
    },
    flush() { ctx.globalAlpha = 1; },
    dispose() { canvas.width=canvas.height=1; },
  };
}

const vertex = `#version 300 es
layout(location=0) in vec2 pos;
layout(location=1) in vec2 uv;
layout(location=2) in float alpha;
uniform vec2 scale;
out vec2 tex;
out float opacity;
void main(){
  gl_Position=vec4(pos*scale+vec2(-1.,1.),0.,1.);
  tex=uv;
  opacity=alpha;
}`;
const fragment = `#version 300 es
precision mediump float;
uniform sampler2D sheet;
in vec2 tex;
in float opacity;
out vec4 color;
void main(){ color=texture(sheet,tex,-0.55)*opacity; }`;

function gpuBatch(canvas:HTMLCanvasElement, gl:WebGL2RenderingContext, atlas:HTMLCanvasElement):SkyBatch {
  const program=gl.createProgram();
  const stream=gl.createBuffer(), elements=gl.createBuffer(), texture=gl.createTexture();
  if (!program || !stream || !elements || !texture) throw new Error("缺少繪製資源");
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
    const shader=gl.createShader(type);
    if(!shader) throw new Error("無法建立繪圖程式");
    gl.shaderSource(shader,source);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error("裝置不支援此繪圖程式");
  gl.useProgram(program);
  const scale=gl.getUniformLocation(program,"scale");
  const count=512;
  const data=new Float32Array(count*20);
  const indices=new Uint16Array(count*6);
  for(let i=0;i<count;i++){
    const v=i*4;
    indices.set([v,v+1,v+2,v,v+2,v+3],i*6);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,stream);
  gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,i===2?1:2,gl.FLOAT,false,20,i*8);
  }
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  if(gl.getError()!==gl.NO_ERROR)throw new Error("材質載入失敗");
  let cursor=0;
  const iw=1/atlas.width, ih=1/atlas.height;
  const point=(x:number,y:number,u:number,v:number,a:number)=>{
    data[cursor++]=x;data[cursor++]=y;data[cursor++]=u;data[cursor++]=v;data[cursor++]=a;
  };
  const flush=()=>{
    if(cursor===0)return;
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,cursor);
    gl.drawElements(gl.TRIANGLES,(cursor/20)*6,gl.UNSIGNED_SHORT,0);
    cursor=0;
  };
  return {
    canvas,backend:"webgl2",
    begin(w,h) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(scale,2/w,-2/h);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    sprite(tile,x,y,w,h=w*tile[3]/tile[2],angle=0,alpha=1) {
      if(alpha<=0||w<=0||h<=0)return;
      if(cursor===data.length)flush();
      const c=angle?Math.cos(angle)*.5:.5, s=angle?Math.sin(angle)*.5:0;
      const dx=c*w,dy=s*w,rx=-s*h,ry=c*h;
      const u=(tile[0]+.5)*iw,v=(tile[1]+.5)*ih;
      const u2=(tile[0]+tile[2]-.5)*iw,v2=(tile[1]+tile[3]-.5)*ih,a=Math.min(1,alpha);
      point(x-dx-rx,y-dy-ry,u,v,a);
      point(x+dx-rx,y+dy-ry,u2,v,a);
      point(x+dx+rx,y+dy+ry,u2,v2,a);
      point(x-dx+rx,y-dy+ry,u,v2,a);
    },
    flush,
    dispose(){
      gl.deleteBuffer(stream);gl.deleteBuffer(elements);
      gl.deleteTexture(texture);gl.deleteProgram(program);
      canvas.width=canvas.height=1;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  };
}

export function createBatch(atlas:HTMLCanvasElement, fallback:boolean):SkyBatch {
  if(!fallback){
    const canvas=document.createElement("canvas");
    const gl=canvas.getContext("webgl2", { alpha:true, premultipliedAlpha:true,
      antialias:false, depth:false, stencil:false, powerPreference:"low-power" });
    if(gl) {
      try { return gpuBatch(canvas,gl,atlas); }
      catch { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    }
  }
  return canvasBatch(atlas);
}
