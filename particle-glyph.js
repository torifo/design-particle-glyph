/* =====================================================================
 * particle-glyph.js  —  dip風 GPUパーティクル・ロゴ (依存なし / WebGL2)
 *
 * 文字を点群化し、GPUパーティクルが字形に再結晶。カーソルで押しのけて
 * 戻る。青→緑→赤の色LUT。フレームワーク非依存で他サイトに組み込める。
 *
 * 使い方:
 *   // ① カスタム要素（HTMLだけ）
 *   <script type="module" src="particle-glyph.js"></script>
 *   <particle-glyph text="dip" style="width:600px;height:300px"></particle-glyph>
 *
 *   // ② JS API
 *   import { ParticleGlyph } from './particle-glyph.js';
 *   const logo = new ParticleGlyph(containerEl, { text: 'dip', radius: 0.22 });
 *   logo.setText('hello');   logo.setOptions({ strength: 1.4 });   logo.destroy();
 * ===================================================================== */

/** 既定値（＝調整済みの“今の設定”）。すべて options で上書き可能。 */
export const DEFAULTS = {
  text: 'torifo',
  particleCount: 65536,          // texSize^2 に丸められる（65536 = 256x256）
  strength: 1.0,                 // 反応の強さ（押しのける力）
  radius: 0.22,                  // 反応半径（clip単位の有効半径）
  spring: 5.0,                   // 戻る力
  scatter: 0.18,                 // ばらけ（休止時の粒状感／エッジの甘さ）
  pointSize: 2.6,                // 粒サイズ（CSS px, DPR倍される）
  colors: ['#0064ff', '#18a19b', '#3bfd03', '#c15136', '#ff0050'], // 色LUT（左→右）
  colorMode: 'gradient-x',       // 'gradient-x' | 'gradient-y' | 'random' | 'uniform'
  background: '#000000',         // 背景色（加算合成なので暗色推奨）
  fontFamily: '"Helvetica Neue", Arial, sans-serif',
  fontWeight: 900,
  fitWidth: 0.72,                // 文字幅をコンテナ幅の何割に収めるか
  maxDPR: 2,                     // devicePixelRatio の上限
  fullscreen: false,            // true でビューポート全面（背景用）
  controls: false,               // true で調整パネルを表示（デバッグ用）
  autoPause: true,               // 画面外に出たら描画を止める（省電力）
};

/* ------------------------------ 色ユーティリティ ------------------------------ */
function hexToRgb(h) {
  h = String(h).replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** stops(hex配列) を 0..1 で線形補間して [r,g,b] を返す */
function sampleLUT(stops, t) {
  t = Math.max(0, Math.min(1, t));
  if (stops.length === 1) return stops[0];
  const f = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(f));
  const k = f - i, a = stops[i], b = stops[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/* ------------------------------ シェーダ ------------------------------ */
const QUAD_VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`;

const VEL_FS = `#version 300 es
precision highp float;
uniform sampler2D uPos, uVel, uTarget;
uniform vec2  uMouse, uMouseVel;
uniform float uMouseActive, uGrab, uStrength, uRadius, uAspect, uTime, uDt, uSpring, uScatter;
in vec2 vUv; out vec4 outColor;

vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 g0=vec3(a0.xy,h.x); vec3 g1=vec3(a0.zw,h.y); vec3 g2=vec3(a1.xy,h.z); vec3 g3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(g0,g0),dot(g1,g1),dot(g2,g2),dot(g3,g3)));
  g0*=norm.x; g1*=norm.y; g2*=norm.z; g3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(g0,x0),dot(g1,x1),dot(g2,x2),dot(g3,x3)));
}

void main(){
  vec4 pos = texture(uPos, vUv);
  vec4 vel = texture(uVel, vUv);
  vec3 target = texture(uTarget, vUv).xyz;
  // 自己修復: NaN/Inf/暴走を検知したら健全な値へ戻す
  if (!(dot(pos.xyz, pos.xyz) < 1.0e6)) pos.xyz = target;
  if (!(dot(vel.xyz, vel.xyz) < 1.0e6)) vel = vec4(0.0);

  // カーソルからの距離とガウス減衰
  vec2 md = pos.xy - uMouse; md.x *= uAspect;
  float radius = mix(0.016, uRadius * uRadius, uGrab);
  float fall = exp(-dot(md, md) / radius);

  // (a) 字形へバネで復元（カーソル付近も大きくは緩めない＝その場で戻る）
  vec3 toTarget = target - pos.xyz;
  float d2 = dot(toTarget, toTarget);
  float spring = uSpring * (1.0 - 0.25 * uGrab * fall) + min(5.0, d2 * 6.0);
  vec3 acc = toTarget * spring;

  // (b) マウス力：ホバーはごく弱く / 掴むと強く。主役はカーソルから「押しのける(repel)」
  float influence = uMouseActive * mix(0.08, 1.0, uGrab);
  float power = mix(1.0, 1.0 + 2.2 * uStrength, uGrab);
  vec3 push = vec3(uMouseVel * (7.0 * power), 0.0);
  push.xy += normalize(md + 1e-5) * (0.6 + 7.0 * uStrength * uGrab);
  push.z  += fall * (0.3 + 1.0 * uGrab);
  acc += push * fall * influence;

  // (c) ばらけ：粒子ごと(vUv)に独立してゆらぐ非干渉ノイズ（ベタ塗り回避）
  vec3 seed = vec3(vUv * 40.0, uTime * 0.3);
  vec3 noise = vec3(snoise(seed), snoise(seed + 19.1), snoise(seed + 43.7));
  acc += noise * (uScatter + fall * influence * (0.6 + 3.0 * uGrab));

  // 減衰 + 積分 + 速度クランプ
  vel.xyz = vel.xyz * mix(0.92, 0.93, uGrab) + acc * uDt;
  float maxSp = mix(4.5, 4.5 + 4.5 * uStrength, uGrab);
  float sp = length(vel.xyz);
  if (sp > maxSp) vel.xyz *= maxSp / sp;
  outColor = vel;
}`;

const POS_FS = `#version 300 es
precision highp float;
uniform sampler2D uPos, uVel, uTarget; uniform float uDt;
in vec2 vUv; out vec4 outColor;
void main(){
  vec4 pos = texture(uPos, vUv);
  vec4 vel = texture(uVel, vUv);
  vec3 np = pos.xyz + vel.xyz * uDt;
  if (!(dot(np, np) < 1.0e6)) np = texture(uTarget, vUv).xyz;   // 自己修復
  outColor = vec4(np, pos.w + uDt);
}`;

const RENDER_VS = `#version 300 es
precision highp float;
in float aIndex;
uniform sampler2D uPos, uColor;
uniform float uTexSize, uPointSize;
out vec4 vColor;
void main(){
  float x = mod(aIndex, uTexSize);
  float y = floor(aIndex / uTexSize);
  vec2 uv = (vec2(x, y) + 0.5) / uTexSize;
  vec4 pos = texture(uPos, uv);
  vColor = texture(uColor, uv);
  gl_Position = vec4(pos.xy, 0.0, 1.0);
  gl_PointSize = uPointSize * (1.0 + pos.z * 1.5);
}`;
const RENDER_FS = `#version 300 es
precision highp float;
in vec4 vColor; out vec4 outColor;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.08, length(c));
  if (a <= 0.0) discard;
  outColor = vec4(vColor.rgb, a);
}`;

/* ============================== ParticleGlyph ============================== */
export class ParticleGlyph {
  constructor(container, options = {}) {
    if (typeof container === 'string') container = document.querySelector(container);
    if (!container) throw new Error('[ParticleGlyph] container が見つかりません');
    this.container = container;
    this.opts = { ...DEFAULTS, ...options };
    this.opts.colors = (this.opts.colors || DEFAULTS.colors).map(hexToRgb);

    this.texSize = Math.max(2, Math.round(Math.sqrt(this.opts.particleCount)));
    this.count = this.texSize * this.texSize;

    this._raf = 0;
    this._running = false;
    this._last = 0;
    this._time = 0;
    this._mouse = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, active: 0, down: 0, grab: 0 };
    this._disposed = false;

    this._initGL();
    this._initPrograms();
    this._initGeometry();
    this._initState();
    this._bindEvents();
    if (this.opts.controls) this._buildControls();

    this._resize();
    this.resume();
  }

  /* ---------- WebGL 準備 ---------- */
  _initGL() {
    const canvas = document.createElement('canvas');
    this.canvas = canvas;
    if (this.opts.fullscreen) {
      Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', display: 'block', touchAction: 'none' });
    } else {
      Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none' });
      const cs = getComputedStyle(this.container);
      if (cs.position === 'static') this.container.style.position = 'relative';
    }
    this.container.appendChild(canvas);

    const gl = canvas.getContext('webgl2', { antialias: false, alpha: this.opts.background === 'transparent', premultipliedAlpha: false });
    if (!gl) throw new Error('[ParticleGlyph] WebGL2 が利用できません');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('[ParticleGlyph] EXT_color_buffer_float 非対応');
    this.gl = gl;
    this._bg = this.opts.background === 'transparent' ? [0, 0, 0, 0] : [...hexToRgb(this.opts.background).map(v => v / 255), 1];
  }

  _compile(type, src) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  _program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    gl.attachShader(p, this._compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  _initPrograms() {
    this.vel = this._program(QUAD_VS, VEL_FS);
    this.pos = this._program(QUAD_VS, POS_FS);
    this.ren = this._program(RENDER_VS, RENDER_FS);
  }

  _dataTexture(data) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.texSize, this.texSize, 0, gl.RGBA, gl.FLOAT, data || null);
    for (const [k, v] of [['TEXTURE_MIN_FILTER', 'NEAREST'], ['TEXTURE_MAG_FILTER', 'NEAREST'], ['TEXTURE_WRAP_S', 'CLAMP_TO_EDGE'], ['TEXTURE_WRAP_T', 'CLAMP_TO_EDGE']])
      gl.texParameteri(gl.TEXTURE_2D, gl[k], gl[v]);
    return t;
  }
  _colorTexture(data) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.texSize, this.texSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const [k, v] of [['TEXTURE_MIN_FILTER', 'NEAREST'], ['TEXTURE_MAG_FILTER', 'NEAREST'], ['TEXTURE_WRAP_S', 'CLAMP_TO_EDGE'], ['TEXTURE_WRAP_T', 'CLAMP_TO_EDGE']])
      gl.texParameteri(gl.TEXTURE_2D, gl[k], gl[v]);
    return t;
  }
  _fbo(tex) {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return f;
  }
  _initGeometry() {
    const gl = this.gl;
    this.quadVAO = gl.createVertexArray();
    gl.bindVertexArray(this.quadVAO);
    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.idxVAO = gl.createVertexArray();
    gl.bindVertexArray(this.idxVAO);
    this.idxBuf = gl.createBuffer();
    const idx = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) idx[i] = i;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.idxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.ren.p, 'aIndex');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 1, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  _initState() {
    const p = new Float32Array(this.count * 4), v = new Float32Array(this.count * 4);
    for (let i = 0; i < this.count; i++) {
      p[i * 4] = (Math.random() * 2 - 1) * 1.2;
      p[i * 4 + 1] = (Math.random() * 2 - 1) * 1.2;
      p[i * 4 + 3] = Math.random();
    }
    this.posA = this._dataTexture(p); this.posB = this._dataTexture(null);
    this.velA = this._dataTexture(v); this.velB = this._dataTexture(null);
    this.fPosA = this._fbo(this.posA); this.fPosB = this._fbo(this.posB);
    this.fVelA = this._fbo(this.velA); this.fVelB = this._fbo(this.velB);
  }

  /* ---------- 文字 → 目標位置＋色 ---------- */
  _buildTargets() {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    if (!W || !H) return;
    const aspect = W / H;
    const OH = 512, OW = Math.max(2, Math.round(OH * aspect));
    const oc = document.createElement('canvas'); oc.width = OW; oc.height = OH;
    const ctx = oc.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, OW, OH);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fontOf = s => `${this.opts.fontWeight} ${s}px ${this.opts.fontFamily}`;
    let size = OH * 0.9;
    ctx.font = fontOf(size);
    const maxW = OW * this.opts.fitWidth;
    const w = ctx.measureText(this.opts.text).width;
    if (w > maxW) { size *= maxW / w; ctx.font = fontOf(size); }
    ctx.fillText(this.opts.text, OW / 2, OH / 2);

    const img = ctx.getImageData(0, 0, OW, OH).data;
    const pts = [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
      if (img[(y * OW + x) * 4] > 128) {
        const cx = (x / OW) * 2 - 1, cy = 1 - (y / OH) * 2;
        pts.push(cx, cy);
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
      }
    }
    if (pts.length === 0) return;   // 描画対象ゼロ（空文字等）→ 前の形を維持しNaN汚染を防ぐ
    const spanX = Math.max(1e-3, maxX - minX), spanY = Math.max(1e-3, maxY - minY);

    const tData = new Float32Array(this.count * 4), cData = new Uint8Array(this.count * 4);
    const nPts = pts.length / 2, stops = this.opts.colors, mode = this.opts.colorMode;
    for (let i = 0; i < this.count; i++) {
      const r = (Math.random() * nPts) | 0;
      const px = pts[r * 2] + (Math.random() - 0.5) * 0.004;
      const py = pts[r * 2 + 1] + (Math.random() - 0.5) * 0.004;
      tData[i * 4] = px; tData[i * 4 + 1] = py; tData[i * 4 + 2] = 0; tData[i * 4 + 3] = 1;
      let ct;
      if (mode === 'gradient-y') ct = (py - minY) / spanY;
      else if (mode === 'random') ct = Math.random();
      else if (mode === 'uniform') ct = 0;
      else ct = (px - minX) / spanX;                 // gradient-x（既定）
      ct += (Math.random() - 0.5) * 0.12;
      const c = sampleLUT(stops, ct);
      cData[i * 4] = c[0] | 0; cData[i * 4 + 1] = c[1] | 0; cData[i * 4 + 2] = c[2] | 0; cData[i * 4 + 3] = 255;
    }
    if (this.targetTex) gl.deleteTexture(this.targetTex);
    if (this.colorTex) gl.deleteTexture(this.colorTex);
    this.targetTex = this._dataTexture(tData);
    this.colorTex = this._colorTexture(cData);
  }

  /* ---------- リサイズ ---------- */
  _resize() {
    if (this._disposed) return;
    this._dpr = Math.min(window.devicePixelRatio || 1, this.opts.maxDPR);
    const w = this.opts.fullscreen ? innerWidth : this.container.clientWidth;
    const h = this.opts.fullscreen ? innerHeight : this.container.clientHeight;
    const W = Math.max(1, Math.floor(w * this._dpr)), H = Math.max(1, Math.floor(h * this._dpr));
    if (W === this.canvas.width && H === this.canvas.height && this.targetTex) return;
    this.canvas.width = W; this.canvas.height = H;
    this._buildTargets();
  }

  /* ---------- 入力 ---------- */
  _toClip(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return [((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2];
  }
  _bindEvents() {
    const m = this._mouse, cv = this.canvas;
    this._onMove = e => { const [x, y] = this._toClip(e.clientX, e.clientY); m.x = x; m.y = y; m.active = 1; };
    this._onDown = e => { const [x, y] = this._toClip(e.clientX, e.clientY); m.x = x; m.y = y; m.px = x; m.py = y; m.active = 1; m.down = 1; try { cv.setPointerCapture(e.pointerId); } catch (_) {} };
    this._onUp = () => { m.down = 0; };
    this._onLeave = () => { m.active = 0; };
    cv.addEventListener('pointermove', this._onMove);
    cv.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointerup', this._onUp);
    cv.addEventListener('pointercancel', this._onUp);
    cv.addEventListener('pointerleave', this._onLeave);

    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(this.opts.fullscreen ? document.documentElement : this.container);
    if (this.opts.fullscreen) { this._onWinResize = () => this._resize(); window.addEventListener('resize', this._onWinResize); }

    if (this.opts.autoPause && 'IntersectionObserver' in window && !this.opts.fullscreen) {
      this._io = new IntersectionObserver(ents => { for (const e of ents) e.isIntersecting ? this.resume() : this.pause(); }, { threshold: 0 });
      this._io.observe(this.container);
    }
  }

  /* ---------- ループ ---------- */
  _frame(now) {
    if (!this._running || this._disposed) return;
    let dt = (now - this._last) / 1000; this._last = now;
    dt = Math.min(dt, 1 / 30); this._time += dt;
    const gl = this.gl, m = this._mouse, o = this.opts;

    const inv = dt > 0 ? 1 / dt : 0;
    let vx = (m.x - m.px) * inv, vy = (m.y - m.py) * inv;
    const vm = Math.hypot(vx, vy); if (vm > 6) { vx *= 6 / vm; vy *= 6 / vm; }
    m.vx = vx; m.vy = vy; m.px = m.x; m.py = m.y;
    m.grab += ((m.down ? 1 : 0) - m.grab) * Math.min(1, dt * 14);

    if (this.targetTex) {
      const aspect = this.canvas.width / this.canvas.height;
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, this.texSize, this.texSize);

      // (1) 速度更新
      gl.useProgram(this.vel.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fVelB);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.posA); gl.uniform1i(this.vel.u.uPos, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.velA); gl.uniform1i(this.vel.u.uVel, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.targetTex); gl.uniform1i(this.vel.u.uTarget, 2);
      gl.uniform2f(this.vel.u.uMouse, m.x, m.y);
      gl.uniform2f(this.vel.u.uMouseVel, m.vx, m.vy);
      gl.uniform1f(this.vel.u.uMouseActive, m.active);
      gl.uniform1f(this.vel.u.uGrab, m.grab);
      gl.uniform1f(this.vel.u.uStrength, o.strength);
      gl.uniform1f(this.vel.u.uRadius, o.radius);
      gl.uniform1f(this.vel.u.uAspect, aspect);
      gl.uniform1f(this.vel.u.uTime, this._time);
      gl.uniform1f(this.vel.u.uDt, dt);
      gl.uniform1f(this.vel.u.uSpring, o.spring);
      gl.uniform1f(this.vel.u.uScatter, o.scatter);
      gl.bindVertexArray(this.quadVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);

      // (2) 位置更新
      gl.useProgram(this.pos.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fPosB);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.posA); gl.uniform1i(this.pos.u.uPos, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.velB); gl.uniform1i(this.pos.u.uVel, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.targetTex); gl.uniform1i(this.pos.u.uTarget, 2);
      gl.uniform1f(this.pos.u.uDt, dt);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      [this.posA, this.posB] = [this.posB, this.posA]; [this.fPosA, this.fPosB] = [this.fPosB, this.fPosA];
      [this.velA, this.velB] = [this.velB, this.velA]; [this.fVelA, this.fVelB] = [this.fVelB, this.fVelA];

      // (3) 描画（加算合成）
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(this._bg[0], this._bg[1], this._bg[2], this._bg[3]); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.ren.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.posA); gl.uniform1i(this.ren.u.uPos, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.colorTex); gl.uniform1i(this.ren.u.uColor, 1);
      gl.uniform1f(this.ren.u.uTexSize, this.texSize);
      gl.uniform1f(this.ren.u.uPointSize, o.pointSize * this._dpr);
      gl.bindVertexArray(this.idxVAO); gl.drawArrays(gl.POINTS, 0, this.count);
    }
    this._raf = requestAnimationFrame(this._frameBound);
  }

  /* ---------- 公開API ---------- */
  setText(text) { this.opts.text = text; this._buildTargets(); return this; }
  setColors(colors, colorMode) {
    this.opts.colors = colors.map(hexToRgb);
    if (colorMode) this.opts.colorMode = colorMode;
    this._buildTargets(); return this;
  }
  /** ランタイム調整。text/colors/particleCount 以外は次フレームから即反映。 */
  setOptions(opts = {}) {
    let rebuild = false, reinit = false;
    for (const k in opts) {
      if (k === 'colors') { this.opts.colors = opts.colors.map(hexToRgb); rebuild = true; }
      else if (k === 'particleCount') { this.opts.particleCount = opts.particleCount; reinit = true; }
      else this.opts[k] = opts[k];
      if (k === 'text' || k === 'colorMode' || k === 'fontFamily' || k === 'fontWeight' || k === 'fitWidth') rebuild = true;
      if (k === 'background') this._bg = opts.background === 'transparent' ? [0, 0, 0, 0] : [...hexToRgb(opts.background).map(v => v / 255), 1];
    }
    if (reinit) { this.texSize = Math.max(2, Math.round(Math.sqrt(this.opts.particleCount))); this.count = this.texSize * this.texSize; this._reinit(); }
    else if (rebuild) this._buildTargets();
    return this;
  }
  _reinit() {  // particleCount 変更時のみ（テクスチャ/ジオメトリを作り直す）
    const gl = this.gl;
    for (const t of [this.posA, this.posB, this.velA, this.velB, this.targetTex, this.colorTex]) gl.deleteTexture(t);
    for (const f of [this.fPosA, this.fPosB, this.fVelA, this.fVelB]) gl.deleteFramebuffer(f);
    this._initGeometry(); this._initState(); this._buildTargets();
  }
  pause() { this._running = false; if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; return this; }
  resume() {
    if (this._running || this._disposed) return this;
    this._running = true; this._last = performance.now();
    this._frameBound = this._frameBound || (t => this._frame(t));
    this._raf = requestAnimationFrame(this._frameBound); return this;
  }
  /** 破棄：ループ停止・リスナ解除・GLリソース解放・DOM除去（SPA等で必須） */
  destroy() {
    if (this._disposed) return;
    this._disposed = true; this.pause();
    const gl = this.gl, cv = this.canvas;
    cv.removeEventListener('pointermove', this._onMove);
    cv.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointerup', this._onUp);
    cv.removeEventListener('pointercancel', this._onUp);
    cv.removeEventListener('pointerleave', this._onLeave);
    if (this._onWinResize) window.removeEventListener('resize', this._onWinResize);
    this._ro && this._ro.disconnect();
    this._io && this._io.disconnect();
    this._destroyControls && this._destroyControls();
    try {
      for (const t of [this.posA, this.posB, this.velA, this.velB, this.targetTex, this.colorTex]) t && gl.deleteTexture(t);
      for (const f of [this.fPosA, this.fPosB, this.fVelA, this.fVelB]) f && gl.deleteFramebuffer(f);
      gl.getExtension('WEBGL_lose_context') && gl.getExtension('WEBGL_lose_context').loseContext();
    } catch (_) {}
    cv.remove();
  }

  /* ---------- デバッグ用パネル（controls:true） ---------- */
  _buildControls() {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;top:12px;left:12px;z-index:5;font:12px/1.5 -apple-system,Arial,sans-serif;color:#cfcfcf;user-select:none';
    const rows = [
      ['反応の強さ', 'strength', 0.3, 1.8, 0.1],
      ['反応半径', 'radius', 0.08, 0.5, 0.01],
      ['戻る力', 'spring', 0.5, 16, 0.5],
      ['ばらけ', 'scatter', 0, 1.2, 0.05],
      ['粒サイズ', 'pointSize', 1, 6, 0.5],
    ];
    const tRow = document.createElement('div'); tRow.style.marginBottom = '6px';
    const tInput = document.createElement('input');
    tInput.type = 'text'; tInput.value = this.opts.text; tInput.maxLength = 12;
    tInput.style.cssText = 'background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);color:#fff;padding:6px 10px;border-radius:6px;width:150px;outline:none;font:inherit';
    tInput.addEventListener('input', e => this.setText(e.target.value));
    tRow.appendChild(tInput); wrap.appendChild(tRow);
    for (const [label, key, min, max, step] of rows) {
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center';
      const lab = document.createElement('label'); lab.textContent = label; lab.style.cssText = 'opacity:.7;width:64px';
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = this.opts[key];
      inp.addEventListener('input', e => this.setOptions({ [key]: parseFloat(e.target.value) }));
      row.append(lab, inp); wrap.appendChild(row);
    }
    this.container.appendChild(wrap);
    this._controlsEl = wrap;
    this._destroyControls = () => wrap.remove();
  }
}

/* ============================== カスタム要素 ============================== */
const NUM_ATTRS = ['strength', 'radius', 'spring', 'scatter', 'point-size', 'particle-count', 'fit-width', 'max-dpr', 'font-weight'];
const STR_ATTRS = ['text', 'color-mode', 'background', 'font-family'];
const BOOL_ATTRS = ['controls', 'fullscreen'];
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

class ParticleGlyphElement extends HTMLElement {
  static get observedAttributes() { return [...NUM_ATTRS, ...STR_ATTRS, ...BOOL_ATTRS, 'colors']; }
  connectedCallback() {
    if (this._logo) return;
    if (getComputedStyle(this).display === 'inline') this.style.display = 'block';
    this._logo = new ParticleGlyph(this, this._readOptions());
  }
  disconnectedCallback() { this._logo && this._logo.destroy(); this._logo = null; }
  attributeChangedCallback() { if (this._logo) this._logo.setOptions(this._readOptions()); }
  _readOptions() {
    const o = {};
    for (const a of NUM_ATTRS) if (this.hasAttribute(a)) o[camel(a)] = parseFloat(this.getAttribute(a));
    for (const a of STR_ATTRS) if (this.hasAttribute(a)) o[camel(a)] = this.getAttribute(a);
    for (const a of BOOL_ATTRS) if (this.hasAttribute(a)) o[camel(a)] = this.getAttribute(a) !== 'false';
    if (this.hasAttribute('colors')) o.colors = this.getAttribute('colors').split(',').map(s => s.trim());
    return o;
  }
  get logo() { return this._logo; }
}
if (typeof customElements !== 'undefined' && !customElements.get('particle-glyph'))
  customElements.define('particle-glyph', ParticleGlyphElement);

export default ParticleGlyph;
