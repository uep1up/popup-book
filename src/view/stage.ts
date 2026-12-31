/** 机・部屋・光。書割り側（BookView）とは独立で、照明プリセットの補間だけを受け持つ。 */
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { LightName } from '../core/types.ts';
import type { V3 } from '../core/vec.ts';
import { halton, type Grade } from './pipeline.ts';

/** 1 world = 100 mm */
export const S = 0.01;

// 影を 12 タップの Vogel Disk PCF に引き上げ、サンプルごとに回転角を変えてジャギーとざらつきを抑える
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment
  .replace(
    /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \) \* radius, shadowCoord\.z \) \) \+[\s\S]*?vogelDiskSample\( 4, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\) \* 0\.2;/,
    `shadow = 0.0;
				for ( int i = 0; i < 12; i ++ ) {
					shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 12, phi ) * radius, shadowCoord.z ) );
				}
				shadow /= 12.0;`,
  )
  .replaceAll(
    'interleavedGradientNoise( gl_FragCoord.xy ) * PI2',
    '( interleavedGradientNoise( gl_FragCoord.xy ) + fract( shadowRadius * 997.0 ) ) * PI2',
  );

interface LightSpec {
  /** 机から太陽への向き（book 座標: x右 y奥 z上） */
  sunDir: V3;
  sunColor: string;
  sun: number;
  sky: number;
  skyColor: string;
  env: number;
  background: number;
  bulbs: number;
  trans: number;
  transTint: string;
  grade: Grade;
}

export const LIGHTS: Record<LightName, LightSpec> = {
  morning: {
    sunDir: [-0.66, -0.3, 0.62], sunColor: '#ffeccb', sun: 7.4, sky: 0.92, skyColor: '#dfeaff', env: 0.24, background: 1.7,
    bulbs: 0, trans: 0.5, transTint: '#ffe2b8',
    grade: { exposure: 0.92, bloom: 0.06, saturation: 1.34, contrast: 1.16, vignette: 0.22, warmth: 0.015 },
  },
  sunset: {
    sunDir: [-0.86, -0.34, 0.44], sunColor: '#ffcb98', sun: 7.6, sky: 0.6, skyColor: '#b9b6ea', env: 0.17, background: 0.8,
    bulbs: 0.25, trans: 0.9, transTint: '#ffc48c',
    grade: { exposure: 0.92, bloom: 0.08, saturation: 1.28, contrast: 1.2, vignette: 0.32, warmth: 0.02 },
  },
  night: {
    sunDir: [0.55, 0.3, 0.78], sunColor: '#8ea6e8', sun: 0.34, sky: 0.085, skyColor: '#6f86d8', env: 0.05, background: 0.11,
    bulbs: 1, trans: 1.15, transTint: '#ffc27a',
    grade: { exposure: 1.3, bloom: 0.11, saturation: 1.3, contrast: 1.16, vignette: 0.42, warmth: 0.02 },
  },
};

/** 部屋の向き [rad]（blender/build.py の ROOM_YAW と同じ値） */
export const ROOM_YAW = -0.34;
/** 部屋の色味 */
const ROOM_TINT = [1.16, 1.0, 0.82] as const;

/** 半精度のまま、表引きで色味をかける */
function warmUp(t: THREE.DataTexture): void {
  const d = t.image.data as unknown as Uint16Array;
  const lut = ROOM_TINT.map((k) => Uint16Array.from({ length: 65536 }, (_, i) => (i > 0x7bff ? i : THREE.DataUtils.toHalfFloat(Math.min(65000, THREE.DataUtils.fromHalfFloat(i) * k)))));
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = lut[c]![d[i + c]!]!;
}

/** book 座標の方向 → three 座標 */
export const dirToThree = (v: V3): THREE.Vector3 => new THREE.Vector3(v[0], v[2], -v[1]).normalize();

const SKY: { dir: V3; w: number }[] = [
  { dir: [-0.85, -0.2, 0.55], w: 0.27 },
  { dir: [-0.5, -0.72, 0.62], w: 0.2 },
  { dir: [-0.3, 0.6, 0.85], w: 0.12 },
  { dir: [0.2, -0.62, 0.8], w: 0.17 },
  { dir: [0.72, -0.1, 0.72], w: 0.12 },
  { dir: [0.05, 0.1, 1], w: 0.12 },
];

/** 窓枠クッキーの投影幅 [world]。従来のスポットライト（半角 0.52 rad / 距離 17）と同じ寸法 */
const SUN_CONE = 0.52;
const COOKIE_SPAN = 2 * 17 * Math.tan(SUN_CONE);
/** 窓枠の影。机の太陽光（directionalLights[0]）に投影する */
function makeCookie(): THREE.CanvasTexture {
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  g.filter = 'blur(4px)';
  // 窓の寸法は半角 0.42 のときに合わせてあるので、広げたぶん縮める
  const k = Math.tan(0.42) / Math.tan(SUN_CONE);
  g.translate(n / 2, n / 2);
  g.scale(k, k);
  g.translate(-n / 2, -n / 2);
  // 2×2 の窓。本は中央の大きな1枚分に入る
  g.fillStyle = '#fff';
  const panes: [number, number, number, number][] = [[250, 205, 560, 590], [834, 205, 420, 590], [-190, 205, 420, 590], [250, 816, 560, 500], [834, 816, 420, 500], [-190, 816, 420, 500], [250, -320, 560, 504], [-190, -320, 420, 504], [834, -320, 420, 504]];
  for (const [x, y, w, h] of panes) g.fillRect(x, y, w, h);
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  private readonly sky: THREE.DirectionalLight[] = [];
  grade: Grade = { ...LIGHTS.morning.grade };
  bulbLevel = 0;
  trans = 0.5;
  readonly transTint = new THREE.Color();
  private sunBase = new THREE.Vector3();
  private readonly desk: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly center = new THREE.Vector3(0, 0.6, 0);
  private readonly cookieUniforms: {
    uCookie: { value: THREE.CanvasTexture };
    uSunCenter: { value: THREE.Vector3 };
    uSunRight: { value: THREE.Vector3 };
    uSunUp: { value: THREE.Vector3 };
  };
  ready: Promise<void>;

  constructor(renderer: THREE.WebGLRenderer, assetBase = './assets/polyhaven/') {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;

    // 太陽は平行光源にしてシャドウ範囲を本まわりに絞る（実効解像度を約2.2倍に引き上げる）
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const scam = this.sun.shadow.camera;
    scam.left = scam.bottom = -4.4;
    scam.right = scam.top = 4.4;
    scam.near = 2;
    scam.far = 26;
    // 線形深度＋高密度なのでバイアスを小さく保て、紙1枚(0.32mm)の自己影を防ぎつつ接地の影を浮かさない
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.0016;
    this.sun.shadow.radius = 2.6;
    this.sun.target.position.copy(this.center);
    this.scene.add(this.sun, this.sun.target);

    for (const s of SKY) {
      const l = new THREE.DirectionalLight(0xffffff, s.w);
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      const cam = l.shadow.camera;
      cam.left = cam.bottom = -3.7;
      cam.right = cam.top = 3.7;
      cam.near = 1;
      cam.far = 13;
      l.shadow.bias = -0.0008;
      l.shadow.normalBias = 0.002;
      l.shadow.radius = 5;
      l.target.position.copy(this.center);
      this.scene.add(l, l.target);
      this.sky.push(l);
    }

    const geo = new THREE.BoxGeometry(24, 0.32, 17);
    geo.translate(0, -0.16, -1.2);
    // 上面の UV を実寸に: テクスチャ1枚 = 1.25m
    const pos = geo.getAttribute('position'), uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 12.5 + 0.13, pos.getZ(i) / 12.5 + 0.31);
    this.cookieUniforms = {
      uCookie: { value: makeCookie() },
      uSunCenter: { value: this.center.clone() },
      uSunRight: { value: new THREE.Vector3(1, 0, 0) },
      uSunUp: { value: new THREE.Vector3(0, 1, 0) },
    };
    const deskMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    deskMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.cookieUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDeskWorld;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeskWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uCookie;
          uniform vec3 uSunCenter;
          uniform vec3 uSunRight;
          uniform vec3 uSunUp;
          varying vec3 vDeskWorld;`)
        .replace(
          '#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            `getDirectionalLightInfo( directionalLight, directLight );
            #if UNROLLED_LOOP_INDEX == 0
            {
              vec3 d = vDeskWorld - uSunCenter;
              vec2 cuv = vec2( 0.5 + dot( d, uSunRight ) / ${COOKIE_SPAN.toFixed(4)}, 0.5 + dot( d, uSunUp ) / ${COOKIE_SPAN.toFixed(4)} );
              directLight.color *= texture2D( uCookie, cuv ).r;
            }
            #endif`,
          ),
        );
    };
    deskMat.customProgramCacheKey = () => 'desk-cookie-v1';
    this.desk = new THREE.Mesh(geo, deskMat);
    this.desk.receiveShadow = true;
    this.scene.add(this.desk);

    this.ready = this.load(renderer, assetBase);
    this.setLight('morning', 'morning', 0);
  }

  private async load(renderer: THREE.WebGLRenderer, base: string): Promise<void> {
    const tl = new THREE.TextureLoader();
    const tex = async (f: string, srgb: boolean): Promise<THREE.Texture> => {
      const t = await tl.loadAsync(base + f);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      // 木目を左右方向に流す
      t.rotation = Math.PI / 2;
      t.anisotropy = 12;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const [diff, nor, rough, hdr] = await Promise.all([
      tex('desk_diff.webp', true), tex('desk_nor.webp', false), tex('desk_rough.webp', false),
      new HDRLoader().loadAsync(base + 'room.hdr'),
    ]);
    const m = this.desk.material;
    m.map = diff;
    m.normalMap = nor;
    m.normalScale.set(0.5, 0.5);
    m.roughnessMap = rough;
    m.roughness = 0.92;
    m.needsUpdate = true;
    warmUp(hdr);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pm.fromEquirectangular(hdr).texture;
    this.scene.background = hdr;
    this.scene.backgroundBlurriness = 0.1;
    // 本の奥に木の格子と植物、窓はカメラの後ろに来る向き
    this.scene.environmentRotation.set(0, ROOM_YAW, 0);
    this.scene.backgroundRotation.set(0, ROOM_YAW, 0);
    pm.dispose();
  }

  /** a → b を t で補間した照明にする */
  setLight(a: LightName, b: LightName, t: number): void {
    this.setLights(a === b ? { [a]: 1 } : { [a]: 1 - t, [b]: t });
  }

  /** 照明プリセットの重み付き平均。ページをめくりながらタブを引いても、光は途切れずつながる */
  setLights(weights: Partial<Record<LightName, number>>): void {
    const all = (Object.entries(weights) as [LightName, number][]).filter(([, w]) => w > 1e-4);
    const total = all.reduce((s, [, w]) => s + w, 0);
    const mix = (f: (p: LightSpec) => number): number => all.reduce((s, [k, w]) => s + (f(LIGHTS[k]) * w) / total, 0);
    // 色は「明るさ×色」の光の量で混ぜる。暗い夜の青が、明るい夕日の色を濁らせないように
    const color = (f: (p: LightSpec) => string, power: (p: LightSpec) => number, out = new THREE.Color()): THREE.Color => {
      out.setRGB(0, 0, 0);
      const sum = mix(power) * total;
      for (const [k, w] of all) out.add(new THREE.Color(f(LIGHTS[k])).multiplyScalar((w * power(LIGHTS[k])) / sum));
      return out;
    };
    const dir = new THREE.Vector3();
    for (const [k, w] of all) dir.addScaledVector(dirToThree(LIGHTS[k].sunDir), w);
    this.sunBase.copy(this.center).addScaledVector(dir.normalize(), 17);
    this.sun.position.copy(this.sunBase);
    this.updateCookieBasis(this.sunBase);
    color((p) => p.sunColor, (p) => p.sun, this.sun.color);
    this.sun.intensity = mix((p) => p.sun);
    const sky = mix((p) => p.sky) * Math.PI * 0.62;
    const sc = color((p) => p.skyColor, (p) => p.sky);
    this.sky.forEach((l, i) => {
      l.intensity = SKY[i]!.w * sky;
      l.color.copy(sc);
      l.position.copy(this.center).addScaledVector(dirToThree(SKY[i]!.dir), 6.5);
    });
    this.scene.environmentIntensity = mix((p) => p.env);
    this.scene.backgroundIntensity = mix((p) => p.background);
    this.bulbLevel = mix((p) => p.bulbs);
    this.trans = mix((p) => p.trans);
    color((p) => p.transTint, (p) => p.trans, this.transTint);
    this.grade = Object.fromEntries((Object.keys(LIGHTS.morning.grade) as (keyof Grade)[]).map((k) => [k, mix((p) => p.grade[k])])) as unknown as Grade;
  }

  private updateCookieBasis(sunPos: THREE.Vector3): void {
    const n = sunPos.clone().sub(this.center).normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const v = n.clone().cross(u);
    this.cookieUniforms.uSunRight.value.copy(u);
    this.cookieUniforms.uSunUp.value.copy(v);
  }

  /** 光源を面積のある光源としてずらす。index<0 で基準位置。moving=true の間は少ないサンプル数でも影が暴れないよう揺らし幅を抑える */
  jitterLights(index: number, moving = false): void {
    const j = Math.max(0, index);
    const frac = halton(j + 1, 2) / 997;
    this.sun.shadow.radius = (moving ? 3.2 : 2.5) + frac;
    this.sun.position.copy(this.sunBase);
    if (index >= 0) {
      // 太陽 + うす雲: 視直径 約1.6°（操作中は揺らし幅を絞り、12タップPCFで滑らかに保つ）
      const spread = moving ? 0.05 : 0.24;
      const r = spread * Math.sqrt(halton(j + 1, 3)), a = 2 * Math.PI * halton(j + 1, 5);
      const n = this.sunBase.clone().sub(this.center).normalize();
      const u = new THREE.Vector3(0, 1, 0).cross(n).normalize();
      const v = n.clone().cross(u);
      this.sun.position.addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a));
    }
    this.updateCookieBasis(this.sun.position);
    const skySpread = moving ? 0.16 : 0.85;
    const skySpreadY = moving ? 0.12 : 0.6;
    this.sky.forEach((l, i) => {
      l.shadow.radius = (index < 0 ? 6 : moving ? 5.2 : 3.2) + halton(j * 7 + i + 1, 2) / 997;
      const d = dirToThree(SKY[i]!.dir);
      if (index >= 0) {
        const k = j + i * 37 + 1;
        d.x += (halton(k, 2) - 0.5) * skySpread;
        d.y += (halton(k, 3) - 0.5) * skySpreadY;
        d.z += (halton(k, 5) - 0.5) * skySpread;
        d.y = Math.max(0.16, d.y);
        d.normalize();
      }
      l.position.copy(this.center).addScaledVector(d, 6.5);
    });
  }
}
