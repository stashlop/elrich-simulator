import * as THREE from 'three';

/**
 * Packs pictures on the player's own graphics card while the game loads. A picture of 1024 by 1024 takes 5.3 MB of graphics memory as it comes out of its file and
 * 1.3 MB packed (BC7 for colours, BC5 for relief), and the card reads the packed one faster. Files stay small to download, because they are still plain WebP.
 * It works on a small WebGL context of its own, so it can never disturb the state of the game's.
 */
const VS = '#version 300 es\nvoid main(){gl_Position=vec4(vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3))[gl_VertexID],0.,1.);}';
/** Every dot of the target is one block of 4 by 4 dots of the picture. */
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D uT;uniform ivec4 uL;/* level, its width and height, its first row in the target */uniform ivec2 uO;/* turn over, colour */out uvec4 o;vec4 px[16];uvec4 w=uvec4(0u);int at=0;
void put(uint v,int n){int i=at>>5,s=at&31;w[i]|=v<<s;if(s+n>32)w[i+1]|=v>>(32-s);at+=n;}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c));}
void load(){ivec2 b=ivec2(gl_FragCoord.xy)-ivec2(0,uL.w);for(int i=0;i<16;i++){ivec2 p=min(b*4+ivec2(i&3,i>>2),uL.yz-1);if(uO.x>0)p.y=uL.z-1-p.y;vec4 c=texelFetch(uT,p,uL.x);if(uO.y>0)c.rgb=enc(c.rgb);px[i]=c*255.;}}`;
/** BC7, mode 6: two colours with transparency and 16 steps between them. The line through the block's colours is fitted twice more to the steps it got. */
const BC7 = `${HEAD}
const int W[16]=int[](0,4,9,13,17,21,26,30,34,38,43,47,51,55,60,64);int ix[16],bx[16];ivec4 qa,qb;int pa,pb;
void quant(vec4 e,out ivec4 q,out int p){float r=1e9;for(int k=0;k<2;k++){vec4 t=clamp(floor((e-float(k))*.5+.5),0.,127.),d=t*2.+float(k)-e;float s=dot(d,d);if(s<r){r=s;q=ivec4(t);p=k;}}}
float fit(ivec4 a,int p,ivec4 b,int q){vec4 A=vec4(a*2+p),B=vec4(b*2+q),D=B-A;float l=max(dot(D,D),1e-3),s=0.;for(int i=0;i<16;i++){int k=int(clamp(dot(px[i]-A,D)/l*15.+.5,0.,15.));vec4 d=floor((A*float(64-W[k])+B*float(W[k])+32.)/64.)-px[i];s+=dot(d,d);ix[i]=k;}return s;}
void main(){load();vec4 m=vec4(0.);for(int i=0;i<16;i++)m+=px[i]/16.;mat4 C=mat4(0.);for(int i=0;i<16;i++){vec4 d=px[i]-m;C+=outerProduct(d,d);}
  vec4 v=C[0];if(C[1][1]>v.x)v=C[1];if(C[2][2]>max(C[0][0],C[1][1]))v=C[2];if(C[3][3]>max(C[0][0],max(C[1][1],C[2][2])))v=C[3];for(int i=0;i<5;i++){v=C*v;v/=max(1e-6,max(max(abs(v.x),abs(v.y)),max(abs(v.z),abs(v.w))));}
  float l=max(dot(v,v),1e-6),lo=0.,hi=0.;for(int i=0;i<16;i++){float t=dot(px[i]-m,v)/l;lo=min(lo,t);hi=max(hi,t);}vec4 a=clamp(m+v*lo,0.,255.),b=clamp(m+v*hi,0.,255.);float best=1e9;
  for(int r=0;r<3;r++){ivec4 q,s;int p,t;quant(a,q,p);quant(b,s,t);float e=fit(q,p,s,t);if(e<best){best=e;qa=q;qb=s;pa=p;pb=t;bx=ix;}if(e<1.)break;
    float aa=0.,ab=0.,bb=0.;vec4 X=vec4(0.),Y=vec4(0.);for(int i=0;i<16;i++){float k=float(W[ix[i]])/64.,j=1.-k;aa+=j*j;ab+=j*k;bb+=k*k;X+=j*px[i];Y+=k*px[i];}float det=aa*bb-ab*ab;if(det<1e-3)break;a=clamp((bb*X-ab*Y)/det,0.,255.);b=clamp((aa*Y-ab*X)/det,0.,255.);}
  if(bx[0]>7){ivec4 q=qa;qa=qb;qb=q;int p=pa;pa=pb;pb=p;for(int i=0;i<16;i++)bx[i]=15-bx[i];} /* the first step is stored with one bit less */
  put(64u,7);for(int c=0;c<4;c++){put(uint(qa[c]),7);put(uint(qb[c]),7);}put(uint(pa),1);put(uint(pb),1);for(int i=0;i<16;i++)put(uint(bx[i]),i==0?3:4);o=w;}`;
/** BC5: how far a surface leans sideways and upwards, each with 8 steps of its own. How far it faces outwards follows from the two. */
const BC5 = `${HEAD}
void main(){load();for(int c=0;c<2;c++){float lo=255.,hi=0.;for(int i=0;i<16;i++){lo=min(lo,px[i][c]);hi=max(hi,px[i][c]);}uint a=uint(hi+.5),b=uint(lo+.5);put(a,8);put(b,8);for(int i=0;i<16;i++){int k=a==b?0:int(clamp((hi-px[i][c])/(hi-lo)*7.+.5,0.,7.));put(uint(k==0?0:k==7?1:k+1),3);}}o=w;}`;
const SHOW = '#version 300 es\nprecision highp float;uniform sampler2D uT;out vec4 o;void main(){o=texelFetch(uT,ivec2(gl_FragCoord.xy),0);}';

export type Pic = ImageBitmap | HTMLCanvasElement | HTMLImageElement;
export interface Pressed { format: THREE.CompressedPixelFormat; mipmaps: THREE.CompressedTextureMipmap[] }
const power2 = (n: number) => n >= 4 && (n & (n - 1)) === 0;
const WEIGHT = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
/** Mean colour of a packed picture, 0 to 1 for red, green and blue: its smallest version is a single dot. */
export function meanOf(m: THREE.CompressedTextureMipmap[]): [number, number, number] {
  const b = m[m.length - 1].data as unknown as Uint8Array, bits = (at: number, n: number) => { let v = 0; for (let i = 0; i < n; i++) v |= (b[(at + i) >> 3] >> ((at + i) & 7) & 1) << i; return v; }, k = WEIGHT[bits(65, 3)]; return [0, 1, 2].map(c => ((bits(7 + c * 14, 7) * 2 + bits(63, 1)) * (64 - k) + (bits(14 + c * 14, 7) * 2 + bits(64, 1)) * k + 32 >> 6) / 255) as [number, number, number];
}
/** Other shapes cannot be packed with all their smaller versions. */
export const packable = (p: { width: number; height: number }) => power2(p.width) && power2(p.height);

export class Press {
  private u = new Map<WebGLProgram, Record<string, WebGLUniformLocation | null>>();
  private constructor(private gl: WebGL2RenderingContext, private bc7: WebGLProgram, private bc5: WebGLProgram, /** Whether the game's own context knows the format for relief. */ private flat: boolean) {}

  /** Null where the card does not know these formats (phones) or packs them wrongly. */
  static make(r: THREE.WebGLRenderer): Press | null {
    if (!r.extensions.has('EXT_texture_compression_bptc')) return null;
    try {
      const gl = new OffscreenCanvas(4, 4).getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl || !gl.getExtension('EXT_texture_compression_bptc')) return null;
      const flat = !!gl.getExtension('EXT_texture_compression_rgtc') && r.extensions.has('EXT_texture_compression_rgtc'), sh = (t: number, s: string) => { const q = gl.createShader(t)!; gl.shaderSource(q, s); gl.compileShader(q); return q; }, prog = (fs: string) => { const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'no program'); return p; };
      const p = new Press(gl, prog(BC7), prog(BC5), flat); gl.bindVertexArray(gl.createVertexArray()); if (!p.proof(prog(SHOW))) throw new Error('packs pictures wrongly'); return p;
    } catch (e) { console.warn('[press] not used:', e instanceof Error ? e.message : e); return null; }
  }
  /** The format a picture will have. Known beforehand, because shaders are built for it while the picture is still on its way. */
  format(relief: boolean): THREE.CompressedPixelFormat { return relief && this.flat ? THREE.RED_GREEN_RGTC2_Format : THREE.RGBA_BPTC_Format; }

  async squeeze(pic: Pic, o: { srgb?: boolean; flip?: boolean; relief?: boolean } = {}): Promise<Pressed> {
    const gl = this.gl, relief = !!o.relief && this.flat, sub = this.draw(pic, pic.width, pic.height, relief, !!o.srgb, !!o.flip), buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, sub.bytes, gl.STREAM_READ); for (const l of sub.levels) gl.readPixels(0, l.y, l.bw, l.bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, l.at); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); sub.free();
    // asked for now, fetched when it is there: waiting for the card would stop everything else
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!; gl.flush(); for (;;) { const s = gl.clientWaitSync(sync, 0, 0); if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) break; if (s === gl.WAIT_FAILED || gl.isContextLost()) { gl.deleteSync(sync); gl.deleteBuffer(buf); throw new Error('the card gave up'); } await new Promise(r => setTimeout(r, 3)); }
    const all = new Uint8Array(sub.bytes); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, all); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(buf); gl.deleteSync(sync); const err = gl.getError(); if (err) throw new Error('graphics error ' + err);
    return { format: this.format(relief), mipmaps: sub.levels.map(l => ({ data: all.subarray(l.at, l.at + l.bw * l.bh * 16), width: l.w, height: l.h })) };
  }

  /** Packs the picture and all its smaller versions into one target, one below the other. */
  private draw(pic: TexImageSource | Uint8Array, W: number, H: number, relief: boolean, srgb: boolean, flip: boolean) {
    const gl = this.gl, n = Math.log2(Math.max(W, H)) + 1, src = gl.createTexture(), out = gl.createTexture(), fb = gl.createFramebuffer(), p = relief ? this.bc5 : this.bc7; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texStorage2D(gl.TEXTURE_2D, n, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, W, H); if (pic instanceof Uint8Array) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pic); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.generateMipmap(gl.TEXTURE_2D);
    const levels: { w: number; h: number; bw: number; bh: number; y: number; at: number }[] = []; let y = 0, bytes = 0; for (let i = 0; i < n; i++) { const w = Math.max(1, W >> i), h = Math.max(1, H >> i), bw = Math.ceil(w / 4), bh = Math.ceil(h / 4); levels.push({ w, h, bw, bh, y, at: bytes }); y += bh; bytes += bw * bh * 16; }
    gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, levels[0].bw, y); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0); gl.bindTexture(gl.TEXTURE_2D, src); gl.useProgram(p); const u = this.at(p); gl.uniform1i(u.uT, 0); gl.uniform2i(u.uO, +flip, +srgb);
    levels.forEach((l, i) => { gl.viewport(0, l.y, l.bw, l.bh); gl.uniform4i(u.uL, i, l.w, l.h, l.y); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    return { levels, bytes, free: () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(src); gl.deleteTexture(out); } };
  }
  private at(p: WebGLProgram) { let u = this.u.get(p); if (!u) this.u.set(p, u = Object.fromEntries(['uT', 'uL', 'uO'].map(k => [k, this.gl.getUniformLocation(p, k)]))); return u; }

  /** Packs a small test picture, lets the card unpack it and compares. A driver that gets this wrong must not touch the game's pictures. */
  private proof(show: WebGLProgram): boolean {
    const gl = this.gl, N = 16, pic = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const b = (x >> 2) + (y >> 2); pic.set([20 + x * 13, 235 - x * 11 - b * 3, 90 + x * 5, 255 - b * 20], (y * N + x) * 4); }
    for (const relief of this.flat ? [false, true] : [false]) {
      const s = this.draw(pic, N, N, relief, false, false), l = s.levels[0], raw = new Uint32Array(l.bw * l.bh * 4); gl.readPixels(0, 0, l.bw, l.bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, raw); s.free();
      const t = gl.createTexture(), rb = gl.createRenderbuffer(), fb = gl.createFramebuffer(), f = relief ? gl.getExtension('EXT_texture_compression_rgtc')!.COMPRESSED_RED_GREEN_RGTC2_EXT : gl.getExtension('EXT_texture_compression_bptc')!.COMPRESSED_RGBA_BPTC_UNORM_EXT; gl.bindTexture(gl.TEXTURE_2D, t); gl.compressedTexImage2D(gl.TEXTURE_2D, 0, f, N, N, 0, new Uint8Array(raw.buffer)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, N, N); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); gl.viewport(0, 0, N, N); gl.useProgram(show); gl.uniform1i(gl.getUniformLocation(show, 'uT'), 0); gl.drawArrays(gl.TRIANGLES, 0, 3); const back = new Uint8Array(N * N * 4); gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, back);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); gl.deleteTexture(t); if (gl.getError()) return false; for (let i = 0; i < back.length; i++) if (!(relief && i % 4 > 1) && Math.abs(back[i] - pic[i]) > 9) return false;
    } return true;
  }
}
