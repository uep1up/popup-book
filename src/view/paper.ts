/**
 * 画用紙マテリアル。
 * - おもて=印刷, 裏=白い紙, 切り口=白い断面 を1ドローコールで描く（頂点属性 aSurf）。
 * - 裏面から当たる光を、紙の地合い（繊維のムラ）と印刷インクで変調して透過させる。
 *   影は「紙1枚ぶん光源側へずらして」判定するので、別の紙の影だけが透けて見える。
 */
import * as THREE from 'three';

const N = 512;

/** 値ノイズ（タイル可能） */
export function tileNoise(size: number, cells: number, seed: number): Float32Array {
  let s = seed >>> 0;
  const rnd = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const g = Float32Array.from({ length: cells * cells }, rnd);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells, v = (y / size) * cells;
      const i = Math.floor(u), j = Math.floor(v);
      const fu = u - i, fv = v - j;
      const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
      const at = (a: number, b: number): number => g[((b + cells) % cells) * cells + ((a + cells) % cells)]!;
      out[y * size + x] = (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
    }
  }
  return out;
}

/** RG=繊維の法線, B=地合い（透けムラ）, A=凹凸の高さ。TILE_MM 四方でくり返す */
export const FIBER_TILE_MM = 48;
let fiberTexture: THREE.DataTexture | null = null;
export function getFiberTexture(): THREE.DataTexture {
  if (fiberTexture) return fiberTexture;
  const h = new Float32Array(N * N);
  // 画用紙の目: 中くらいの粒 + 細かい粒
  const layers: [number, number, number][] = [[96, 0.9, 11], [180, 0.55, 23], [48, 0.35, 5]];
  for (const [cells, amp, seed] of layers) {
    const n = tileNoise(N, cells, seed);
    for (let i = 0; i < h.length; i++) h[i]! += (n[i]! - 0.5) * amp;
  }
  // 短い繊維を散らす
  let s = 77;
  const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 2600; k++) {
    let x = rnd() * N, y = rnd() * N, a = rnd() * Math.PI * 2;
    const len = 14 + rnd() * 34, bend = (rnd() - 0.5) * 0.12, amp = (rnd() - 0.35) * 0.5;
    for (let i = 0; i < len; i++) {
      x += Math.cos(a);
      y += Math.sin(a);
      a += bend;
      const xi = ((Math.round(x) % N) + N) % N, yi = ((Math.round(y) % N) + N) % N;
      h[yi * N + xi]! += amp * Math.sin((Math.PI * i) / len);
    }
  }
  const cloud = tileNoise(N, 14, 3), cloud2 = tileNoise(N, 40, 9);
  const data = new Uint8Array(N * N * 4);
  const at = (x: number, y: number): number => h[(((y % N) + N) % N) * N + (((x % N) + N) % N)]!;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5, dy = (at(x, y + 1) - at(x, y - 1)) * 0.5;
      data[i] = Math.max(0, Math.min(255, 128 - dx * 255));
      data[i + 1] = Math.max(0, Math.min(255, 128 - dy * 255));
      data[i + 2] = Math.max(0, Math.min(255, 255 * (0.62 * cloud[y * N + x]! + 0.38 * cloud2[y * N + x]!)));
      data[i + 3] = Math.max(0, Math.min(255, 128 + at(x, y) * 120));
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return (fiberTexture = t);
}

/** 全ての紙で共有する uniform（照明の切り替えで動かす） */
export const paperUniforms = {
  uFiber: { value: null as THREE.Texture | null },
  /** 透過の強さと色 */
  uTrans: { value: 0.42 },
  uTransTint: { value: new THREE.Color(1.0, 0.86, 0.68) },
  uFiberBump: { value: 0.55 },
};

export interface PaperOptions {
  front?: THREE.Texture | null;
  back?: THREE.Texture | null;
  color?: THREE.ColorRepresentation;
  translucency?: number;
  roughness?: number;
  /** 浮き（重ね貼り）のちらつき防止 */
  polygonOffset?: number;
}

export function makePaperMaterial(o: PaperOptions = {}): THREE.MeshStandardMaterial {
  paperUniforms.uFiber.value ??= getFiberTexture();
  const m = new THREE.MeshStandardMaterial({
    map: o.front ?? null,
    color: 0xffffff,
    roughness: o.roughness ?? 0.86,
    metalness: 0,
  });
  if (o.polygonOffset) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -o.polygonOffset;
    m.polygonOffsetUnits = -o.polygonOffset;
  }
  const local = {
    uPaper: { value: new THREE.Color(o.color ?? '#f6f2e9') },
    uPartTrans: { value: o.translucency ?? 1 },
    uBackMap: { value: o.back ?? null },
  };
  m.defines = { ...(m.defines ?? {}), ...(o.back ? { PAPER_BACK_MAP: '' } : {}), ...(o.front ? { PAPER_FRONT_MAP: '' } : {}) };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paperUniforms, local);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aSurf;
        varying float vSurf;
        varying vec3 vMM;
        varying vec3 vTx;
        varying vec3 vTy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurf = aSurf;
        vMM = position;
        vTx = normalMatrix * vec3( 1.0, 0.0, 0.0 );
        vTy = normalMatrix * vec3( 0.0, 1.0, 0.0 );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uFiber;
        uniform float uTrans;
        uniform vec3 uTransTint;
        uniform float uFiberBump;
        uniform vec3 uPaper;
        uniform float uPartTrans;
        #ifdef PAPER_BACK_MAP
          uniform sampler2D uBackMap;
        #endif
        varying float vSurf;
        varying vec3 vMM;
        varying vec3 vTx;
        varying vec3 vTy;
        vec3 paperTransmit;
        vec4 fiber;`)
      .replace('#include <map_fragment>', `
        fiber = texture2D( uFiber, vMM.xy / ${FIBER_TILE_MM.toFixed(1)} );
        vec3 frontInk = uPaper;
        #ifdef PAPER_FRONT_MAP
          frontInk = texture2D( map, vMapUv ).rgb;
        #endif
        vec3 backInk = uPaper;
        #ifdef PAPER_BACK_MAP
          backInk = texture2D( uBackMap, vec2( 1.0 - vMapUv.x, vMapUv.y ) ).rgb;
        #endif
        float isEdge = step( 1.5, vSurf );
        float isBack = step( 0.5, vSurf ) * ( 1.0 - isEdge );
        vec3 seen = mix( mix( frontInk, backInk, isBack ), uPaper, isEdge );
        // 紙の地の白さのムラ（ごく弱く）
        seen *= 0.985 + 0.03 * fiber.b;
        seen *= diffuse; // 影絵にするとき（ふだんは 1）
        diffuseColor.rgb = seen;
        // 裏からの光: 反対側のインクも通ってくる。白いところほどよく透ける
        vec3 other = mix( backInk, frontInk, isBack );
        paperTransmit = seen * mix( vec3( 1.0 ), other, 0.75 ) * uTransTint * ( 0.72 + 0.56 * fiber.b ) * uTrans * uPartTrans * ( 1.0 - 0.6 * isEdge );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 fb = ( fiber.rg - 0.5 ) * uFiberBump * ( 1.0 - isEdge );
          float side = isBack > 0.5 ? -1.0 : 1.0;
          normal = normalize( normal + normalize( vTx ) * fb.x * side + normalize( vTy ) * fb.y * side );
        }`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Direct_Paper( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
          RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          float through = saturate( dot( - geometryNormal, directLight.direction ) );
          reflectedLight.directDiffuse += through * directLight.color * RECIPROCAL_PI * paperTransmit;
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Paper`);
  };
  m.customProgramCacheKey = () => `paper-${o.front ? 1 : 0}${o.back ? 1 : 0}`;
  m.userData.paper = local;
  return m;
}
