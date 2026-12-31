/**
 * 演出の部品。粒・光の帯・面の3種類だけを、時刻の関数として描く。
 *
 * どれも状態を持たず、経過時間 uT だけから位置と色が決まる。だから画面での再生と動画の書き出しが同じ絵になり、
 * 1コマの中で時刻をずらした平均（モーションブラー）もそのまま効く。座標は book 座標 [mm]。
 */
import * as THREE from 'three';
import type { V3 } from '../../core/vec.ts';
import { tileNoise } from '../paper.ts';
import { S } from '../stage.ts';

export type Uniforms = Record<string, THREE.IUniform>;
export type Rgb = THREE.Color;
export const rgb = (hex: string, k = 1): Rgb => new THREE.Color(hex).multiplyScalar(k);

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** a→b で 0→1（なめらか） */
export const ramp = (t: number, a: number, b: number): number => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };
/** a→b で立ち上がり、c→d で消える */
export const env = (t: number, a: number, b: number, c: number, d: number): number => ramp(t, a, b) * (1 - ramp(t, c, d));
/** t0 で叩いて、時定数 tau で減る */
export const kick = (t: number, t0: number, tau: number): number => (t < t0 ? 0 : Math.exp(-(t - t0) / tau));
/** 0〜1 の決まった乱数 */
export const hash = (n: number): number => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** くり返しのあるノイズ。R=大きなむら, G=中, B=細かい, A=筋 */
export function noiseTexture(): THREE.DataTexture {
  const n = 256, mix = (cells: [number, number][], seed: number): Float32Array => {
    const out = new Float32Array(n * n);
    cells.forEach(([c, a], i) => { const v = tileNoise(n, c, seed + i * 17); for (let k = 0; k < out.length; k++) out[k]! += v[k]! * a; });
    return out;
  };
  const ch = [mix([[5, 0.5], [11, 0.3], [23, 0.2]], 3), mix([[12, 0.5], [27, 0.3], [55, 0.2]], 41), mix([[40, 0.6], [90, 0.4]], 71), mix([[3, 0.35], [31, 0.65]], 97)];
  const d = new Uint8Array(n * n * 4);
  // ばらつきを 0〜1 いっぱいに広げておく
  for (const [c, v] of ch.entries()) { let lo = 1, hi = 0; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let i = 0; i < v.length; i++) d[i * 4 + c] = ((v[i]! - lo) / (hi - lo)) * 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const COMMON = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uT, uGain;
  uniform vec3 uC0, uC1, uC2;
  uniform vec4 uK;
  float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
  vec2 rot( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( p.x * c - p.y * s, p.x * s + p.y * c ); }`;
/** 開いた本の床。左右のページは少し傾いているので、床に貼る光は折り目で曲げる */
const GROUND = /* glsl */ `
  uniform vec3 uGO, uGA, uGB;
  vec3 ground( vec2 p ) { return uGO + vec3( 0.0, p.y, 0.0 ) + ( p.x < 0.0 ? uGA : uGB ) * p.x; }`;

/**
 * 光の仕上げ。ただ足すだけだと、重なったところが際限なく明るくなって紙の絵が白く飛ぶ。
 * 明るい光ほど後ろを隠すことにして、何枚重ねても上限（CAP）に色味を保ったまま近づくようにする。
 */
const LIGHT = /* glsl */ `
  #define CAP 2.0
  vec4 light( vec3 c, float o ) { float m = max( c.r, max( c.g, c.b ) ), k = 1.0 - exp( -m / CAP ); return vec4( c * k * CAP / max( m, 1e-4 ), max( o, k ) ); }`;
/** 光を足しつつ、アルファの分だけ後ろを隠す。1つの設定で、光も煙も描ける */
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const;

/** 演出の物体に共通の扱い。毎コマ、使うものだけ show する */
abstract class Node {
  abstract readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  get u(): Uniforms {
    return this.mesh.material.uniforms;
  }
  protected setup(order: number): void {
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }
  /** t: 経過時間, gain: 明るさ。暗すぎるときは描かない */
  protected light(t: number, gain: number, c?: readonly Rgb[]): boolean {
    this.mesh.visible = gain > 0.002;
    this.u.uT!.value = t;
    this.u.uGain!.value = gain;
    c?.forEach((x, i) => (this.u[`uC${i}`]!.value as THREE.Color).copy(x));
    return this.mesh.visible;
  }
}
const basics = (shared: Uniforms): Uniforms => ({ ...shared, uT: { value: 0 }, uGain: { value: 0 }, uK: { value: new THREE.Vector4() }, uC0: { value: new THREE.Color(1, 1, 1) }, uC1: { value: new THREE.Color(1, 1, 1) }, uC2: { value: new THREE.Color(1, 1, 1) } });

// ── 粒 ─────────────────────────────────────────────────────────────────

/** 粒の形。p は −1〜1、vS = (寿命 0–1, 乱数, 乱数, 経過秒) */
const SPRITES = {
  glow: 'float d = length( p ); a = ( exp( -d * d * 7.0 ) * 0.5 + smoothstep( 0.42, 0.0, d ) * 1.4 ) * smoothstep( 1.0, 0.6, d );',
  streak: 'a = exp( -p.y * p.y * 11.0 ) * smoothstep( 1.0, 0.5, p.x ) * smoothstep( -1.0, 0.7, p.x ) * 1.8;',
  star: 'float d = length( p ); a = ( 0.05 / ( abs( p.x * p.y ) * 9.0 + 0.05 ) * pow( sat( 1.0 - d ), 2.0 ) + exp( -d * d * 30.0 ) ) * 1.3;',
  flame: 'float d = length( p ); float n = texture2D( uNoise, p * 0.2 + vS.yz + vec2( 0.0, -vS.w * 0.12 ) ).r * 0.65 + texture2D( uNoise, p * 0.42 + vS.zy + vec2( 0.0, -vS.w * 0.3 ) ).g * 0.45; float k = n * ( 1.15 - d ) * 1.25; a = smoothstep( 0.18 + vS.x * 0.42, 0.5 + vS.x * 0.42, k ); c *= 0.55 + 1.5 * a * k;',
  rune: 'vec2 q = p * 0.5 + 0.5; q = clamp( q, 0.02, 0.98 ); vec2 w = vec2( ( floor( vS.y * 7.99 ) + q.x ) / 8.0, q.y ); float d = length( p ); a = texture2D( uTex, w ).r * 1.5 + ( texture2D( uTex, w, 2.0 ).r * 0.5 + 0.25 * exp( -d * d * 5.0 ) ) * smoothstep( 1.0, 0.55, d );',
  shard: 'float e = max( abs( p.x ) * 1.1 + abs( p.y ) * ( 0.55 + vS.y * 0.5 ), abs( p.y ) ); a = smoothstep( 1.0, 0.9, e ); c *= 0.35 + 1.5 * step( p.x * ( vS.z - 0.5 ) + p.y * 0.4, 0.0 ) + 1.6 * smoothstep( 0.72, 0.95, e );',
  heart: 'vec2 q = vec2( abs( p.x ), p.y * 1.05 + 0.18 ); float h = length( vec2( q.x - 0.36, q.y - 0.3 ) ) - 0.44; float w = max( ( q.x * 0.78 + ( -q.y ) * 0.72 ) - 0.38, -q.y * 1.0 - 0.72 ); a = smoothstep( 0.03, -0.03, q.y > 0.18 ? h : min( h, max( w, q.y - 0.32 ) ) ); c *= 0.75 + 0.7 * smoothstep( 0.35, 0.0, length( p - vec2( -0.34, 0.24 ) ) );',
  coin: 'float w = max( 0.12, abs( cos( vS.w * ( 7.0 + vS.y * 9.0 ) + vS.z * 6.0 ) ) ); vec2 q = vec2( p.x / w, p.y ); float d = length( q ); a = smoothstep( 1.0, 0.92, d ); c *= 0.55 + 0.6 * smoothstep( 0.74, 0.8, d ) + 2.6 * pow( w, 14.0 ) * smoothstep( 0.9, 0.0, abs( q.x + q.y * 0.6 ) );',
} as const;
export type Sprite = keyof typeof SPRITES;

/**
 * 粒の群れ。body で3つの関数を書く:
 *   born()        birth（生まれる時刻）と life（寿命）を決める
 *   path( a, u )  a 秒後・寿命の割合 u での位置
 *   look( a, u )  size（半径）, stretch（進む向きへの伸び）, spin, col（rgb と、後ろを隠す量）
 * r, q は粒ごとの乱数。uA uB uK は使う側が渡す。
 */
export class Particles extends Node {
  readonly mesh;
  constructor(shared: Uniforms, private readonly o: { n: number; sprite: Sprite; body: string; /** 全部の粒が消えるまでの秒。無ければ、くり返し続ける */ span?: (k: readonly (number | undefined)[]) => number; tex?: THREE.Texture; order?: number }) {
    super();
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.setAttribute('position', quad.getAttribute('position'));
    g.setIndex(quad.getIndex());
    const rnd = (s: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(Float32Array.from({ length: o.n * 4 }, (_, i) => hash(i * 1.37 + s)), 4);
    g.setAttribute('aR', rnd(3.1));
    g.setAttribute('aQ', rnd(71.7));
    g.instanceCount = o.n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...BLEND,
      defines: o.span ? {} : { LOOP: '' },
      uniforms: { ...basics(shared), uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uTex: { value: o.tex ?? null } },
      vertexShader: /* glsl */ `
        attribute vec4 aR, aQ;
        uniform vec3 uA, uB;
        varying vec2 vP; varying vec4 vC, vS;
        ${COMMON}${GROUND}
        vec4 r, q, col; float birth, life, size, stretch, spin;
        vec3 sph( float a, float b ) { float z = 2.0 * a - 1.0, s = sqrt( 1.0 - z * z ); return vec3( s * cos( b * 6.2831853 ), s * sin( b * 6.2831853 ), z ); }
        ${o.body}
        void main() {
          r = aR; q = aQ; birth = 0.0; life = 1.0; size = 1.0; stretch = 0.0; spin = 0.0; col = vec4( 1.0, 1.0, 1.0, 0.0 );
          born();
          float a = uT - birth;
          #ifdef LOOP
            a = mod( a, life );
          #endif
          float u = a / life;
          if ( u <= 0.0 || u >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, 9.0, 1.0 ); return; }
          vec3 p = path( a, u ), v = path( a + 0.012, ( a + 0.012 ) / life ) - p;
          look( a, u );
          vec4 m = modelViewMatrix * vec4( p, 1.0 );
          vec2 c = position.xy, o = rot( c, spin ) * size;
          if ( stretch > 0.0 ) {
            vec3 w = ( modelViewMatrix * vec4( v, 0.0 ) ).xyz;
            vec2 d = w.xy - m.xy * ( w.z / m.z );
            float l = length( d );
            d = l > 1e-7 ? d / l : vec2( 0.0, 1.0 );
            o = d * c.x * size * ( 1.0 + stretch ) + vec2( -d.y, d.x ) * c.y * size;
          }
          m.xy += o * ${S.toFixed(3)};
          vP = c; vC = vec4( col.rgb * uGain, col.a ); vS = vec4( u, r.x, q.y, a );
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying vec2 vP; varying vec4 vC, vS;
        ${COMMON}${LIGHT}
        void main() { vec2 p = vP; vec3 c = vC.rgb; float a = 0.0; ${SPRITES[o.sprite]} gl_FragColor = light( c * a, sat( a ) * vC.a ); }`,
    }));
    this.setup(o.order ?? 12);
  }
  over(t: number, k: readonly (number | undefined)[] = []): boolean {
    return !!this.o.span && (t <= 0 || t >= this.o.span(k));
  }
  show(t: number, gain: number, o: { a?: V3; b?: V3; k?: [number, number?, number?, number?]; c?: readonly Rgb[] } = {}): void {
    if (!this.light(t, gain, o.c)) return;
    if (o.a) (this.u.uA!.value as THREE.Vector3).set(...o.a);
    if (o.b) (this.u.uB!.value as THREE.Vector3).set(...o.b);
    if (o.k) (this.u.uK!.value as THREE.Vector4).set(o.k[0], o.k[1] ?? 0, o.k[2] ?? 0, o.k[3] ?? 0);
  }
}

// ── 光の帯（稲妻・斬撃・追尾弾の尾） ─────────────────────────────────────

export class Ribbons extends Node {
  readonly mesh;
  private n = 0;
  private idx = 0;
  private readonly pos: THREE.BufferAttribute;
  private readonly tan: THREE.BufferAttribute;
  private readonly ext: THREE.BufferAttribute;
  private readonly col: THREE.BufferAttribute;
  constructor(shared: Uniforms, private readonly cap = 3600) {
    super();
    const g = new THREE.BufferGeometry(), at = (k: number): THREE.BufferAttribute => { const a = new THREE.BufferAttribute(new Float32Array(cap * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', (this.pos = at(3)));
    g.setAttribute('aTan', (this.tan = at(3)));
    g.setAttribute('aExt', (this.ext = at(2)));
    g.setAttribute('aCol', (this.col = at(4)));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(cap * 3), 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...BLEND, uniforms: basics(shared),
      vertexShader: /* glsl */ `
        attribute vec3 aTan; attribute vec2 aExt; attribute vec4 aCol;
        varying float vX; varying vec4 vC;
        void main() {
          vec4 m = modelViewMatrix * vec4( position, 1.0 );
          vec3 w = ( modelViewMatrix * vec4( aTan, 0.0 ) ).xyz;
          vec2 d = w.xy - m.xy * ( w.z / m.z );
          float l = length( d );
          d = l > 1e-7 ? d / l : vec2( 0.0, 1.0 );
          m.xy += vec2( -d.y, d.x ) * aExt.x * aExt.y * ${S.toFixed(3)};
          vX = aExt.x; vC = aCol;
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        varying float vX; varying vec4 vC;
        ${LIGHT}
        void main() {
          float x = abs( vX ), core = exp( -x * x * 46.0 ), halo = pow( max( 0.0, 1.0 - x ), 2.6 );
          gl_FragColor = light( ( vC.rgb * halo * 0.55 + ( vC.rgb + vec3( dot( vC.rgb, vec3( 0.33 ) ) ) * 0.9 ) * core * 2.4 ) * vC.a, 0.0 );
        }`,
    }));
    this.setup(14);
  }
  begin(): void {
    this.n = this.idx = 0;
    this.mesh.visible = false;
  }
  /** 点列に沿った帯。width [mm] と gain は、始点 0 → 終点 1 の関数でもよい */
  add(p: readonly V3[], width: number | ((u: number) => number), c: Rgb, gain: number | ((u: number) => number) = 1): void {
    const m = p.length;
    if (m < 2 || this.n + m * 2 > this.cap) return;
    const w = typeof width === 'number' ? () => width : width, k = typeof gain === 'number' ? () => gain : gain, ix = this.mesh.geometry.getIndex()!;
    for (let i = 0; i < m; i++) {
      const a = p[Math.max(0, i - 1)]!, b = p[Math.min(m - 1, i + 1)]!, q = p[i]!, u = i / (m - 1);
      for (const s of [-1, 1]) {
        this.pos.setXYZ(this.n, ...q);
        this.tan.setXYZ(this.n, b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        this.ext.setXY(this.n, s, w(u));
        this.col.setXYZW(this.n, c.r, c.g, c.b, k(u));
        this.n++;
      }
      if (i) { const v = this.n - 4; for (const o of [0, 2, 1, 1, 2, 3]) ix.setX(this.idx++, v + o); }
    }
  }
  end(): void {
    if (!this.n) return;
    this.mesh.visible = true;
    this.mesh.geometry.setDrawRange(0, this.idx);
    for (const [a, k] of [[this.pos, 3], [this.tan, 3], [this.ext, 2], [this.col, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }
    const ix = this.mesh.geometry.getIndex()!;
    ix.clearUpdateRanges();
    ix.addUpdateRange(0, this.idx);
    ix.needsUpdate = true;
  }
}

const lerp3 = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
/** 稲妻の道すじ。seed を変えるたびに別の形になる */
export function boltPath(a: V3, b: V3, seed: number, rough = 0.16, depth = 5): V3[] {
  let p: V3[] = [a, b], amp = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * rough, s = seed * 13.7;
  for (let d = 0; d < depth; d++) {
    const out: V3[] = [p[0]!];
    for (let i = 1; i < p.length; i++) { const m = lerp3(p[i - 1]!, p[i]!, 0.35 + 0.3 * hash(s++)); out.push([m[0] + (hash(s++) - 0.5) * 2 * amp, m[1] + (hash(s++) - 0.5) * amp, m[2] + (hash(s++) - 0.5) * 2 * amp], p[i]!); }
    p = out;
    amp *= 0.52;
  }
  return p;
}
/** 3次ベジェ上の、u0〜u1 の部分 */
export const bezier = (a: V3, b: V3, c: V3, d: V3, u0: number, u1: number, n: number): V3[] => Array.from({ length: n }, (_, i) => {
  const u = u0 + ((u1 - u0) * i) / (n - 1), v = 1 - u, w = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u] as const;
  return [0, 1, 2].map((k) => w[0] * a[k]! + w[1] * b[k]! + w[2] * c[k]! + w[3] * d[k]!) as unknown as V3;
});

// ── 面（魔法陣・光の柱・衝撃波・閃光・文字） ─────────────────────────────

/** 面の置き方。plane=決めた向き, ground=床に沿って曲げる, face=カメラ向き, tube=筒 */
type Mount = 'plane' | 'ground' | 'face' | 'tube';
const MOUNTS: Record<Mount, string> = {
  plane: 'vP = position.xy; vec4 m = modelViewMatrix * vec4( position, 1.0 );',
  ground: 'vP = position.xy; vec4 m = modelViewMatrix * vec4( ground( uA.xy + position.xy * uB.xy ) + vec3( 0.0, 0.0, uA.z ), 1.0 );',
  face: `vP = position.xy; vec4 m = modelViewMatrix * vec4( uA, 1.0 ); m.xy += rot( position.xy * uB.xy, uB.z ) * ${S.toFixed(3)};`,
  tube: 'vP = uv; vec4 m = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = -m.xyz; vH = position;',
};
export class Panel extends Node {
  readonly mesh;
  constructor(shared: Uniforms, mount: Mount, frag: string, o: { tex?: THREE.Texture | null; order?: number; geometry?: THREE.BufferGeometry } = {}) {
    super();
    // 床は折り目（x=0）で曲がるので、横を細かく割る
    const geo = o.geometry ?? (mount === 'tube' ? new THREE.CylinderGeometry(1, 1, 1, 56, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5) : new THREE.PlaneGeometry(2, 2, mount === 'ground' ? 24 : 1, 1));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      ...BLEND,
      uniforms: { ...basics(shared), uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(1, 1, 0) }, uTex: { value: o.tex ?? null } },
      vertexShader: `uniform vec3 uA, uB; varying vec2 vP; varying vec3 vN, vV, vH; ${COMMON}${GROUND} void main() { ${MOUNTS[mount]} gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uB; varying vec2 vP; varying vec3 vN, vV, vH; ${COMMON}${LIGHT} void main() { vec2 p = vP; vec3 c = vec3( 0.0 ); float o = 0.0; ${frag} gl_FragColor = light( max( c, 0.0 ) * uGain, o ); }`,
    }));
    this.mesh.matrixAutoUpdate = mount === 'tube';
    this.setup(o.order ?? 11);
  }
  show(t: number, gain: number, o: { k?: [number, number?, number?, number?]; c?: readonly Rgb[]; tex?: THREE.Texture } = {}): this {
    if (!this.light(t, gain, o.c)) return this;
    if (o.k) (this.u.uK!.value as THREE.Vector4).set(o.k[0], o.k[1] ?? 0, o.k[2] ?? 0, o.k[3] ?? 0);
    if (o.tex) this.u.uTex!.value = o.tex;
    return this;
  }
  /** ground: 中心と半径。face: 中心・半幅・半高・傾き */
  at(p: V3, w: number, h = w, tilt = 0): this {
    (this.u.uA!.value as THREE.Vector3).set(...p);
    (this.u.uB!.value as THREE.Vector3).set(w, h, tilt);
    return this;
  }
  /** plane: 中心と、横・縦の半径ぶんのベクトル */
  span(o: V3, x: V3, y: V3): this {
    this.mesh.matrix.set(x[0], y[0], 0, o[0], x[1], y[1], 0, o[1], x[2], y[2], 1, o[2], 0, 0, 0, 1);
    this.mesh.matrixWorldNeedsUpdate = true;
    return this;
  }
  /** tube: 足もとの中心・半径・高さ */
  stand(p: V3, r: number, h: number): this {
    this.mesh.position.set(...p);
    this.mesh.scale.set(r, r, h);
    return this;
  }
}

/** 同じ部品を何個か用意しておき、1コマの中で順に使う。数を増減しないので、途中でシェーダーを作らない */
export class Pool<T extends Particles | Panel> {
  private i = 0;
  /** idle: 描かない控え。暗い・始まっていない・足りないときに渡し、使っている部品を上書きしない */
  constructor(readonly items: readonly T[], private readonly idle: T) {}
  reset(): void {
    this.i = 0;
    for (const x of this.items) x.mesh.visible = false;
  }
  show(t: number, gain: number, o: Parameters<T['show']>[2] = {}): T {
    const x = gain > 0.002 && this.i < this.items.length && !(this.idle instanceof Particles && this.idle.over(t, o?.k)) ? this.items[this.i++]! : this.idle;
    x.show(t, gain, o as never);
    return x;
  }
  dispose(): void {
    for (const x of [...this.items, this.idle]) { x.mesh.geometry.dispose(); x.mesh.material.dispose(); }
  }
}
