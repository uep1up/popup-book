/**
 * 蓄積レンダリング。
 *
 * 1枚の絵を「カメラ・光源・時刻を少しずつずらした N 枚」の平均として作る。ラスタライズだけで
 * アンチエイリアス / レンズのぼけ / 太陽と空の半影 / モーションブラー が同じ仕組みで得られる。
 *   操作中   … N を小さくして実時間を保つ
 *   静止中   … 毎フレーム足し込み、数十枚まで収束させる
 *   書き出し … N を固定して1コマずつ焼く
 */
import * as THREE from 'three';

export interface Lens {
  /** 開口半径 [world] */
  radius: number;
  /** ピント距離 [world] */
  focus: number;
}

export interface Grade {
  exposure: number;
  bloom: number;
  /** 彩度・コントラスト（AgX 後） */
  saturation: number;
  contrast: number;
  vignette: number;
  warmth: number;
}

/** 演出が画面全体にかける効果。位置は画面の左下を 0、右上を 1 とする */
export interface ScreenFx {
  /** 空気のゆがみ: x, y, 半径（画面の高さ=1）, 強さ */
  shocks: [number, number, number, number][];
  /** 中心 x, y へ流れるぼけと、その強さ */
  zoom: [number, number, number];
  /** 色ずれ */
  split: number;
  flash: THREE.Color;
  /** 光のにじみの上乗せ */
  halo: number;
}
const SHOCKS = 4;

const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

/** 低食い違い量列 */
export const halton = (i: number, b: number): number => {
  let f = 1, r = 0;
  for (let n = i; n > 0; n = Math.floor(n / b)) {
    f /= b;
    r += f * (n % b);
  }
  return r;
};

export class Pipeline {
  private hdr!: THREE.WebGLRenderTarget;
  private acc: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] = [] as never;
  private mips: THREE.WebGLRenderTarget[] = [];
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mixMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly outMat: THREE.ShaderMaterial;
  /** 演出つきの仕上げ。使う本のときだけ作られる */
  private readonly fxMat: THREE.ShaderMaterial;
  samples = 0;
  width = 0;
  height = 0;

  constructor(readonly renderer: THREE.WebGLRenderer) {
    renderer.toneMapping = THREE.NoToneMapping;
    const mat = (fs: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.mixMat = mat('varying vec2 vUv; uniform sampler2D a, b; uniform float k; void main(){ gl_FragColor = vec4( mix( texture2D(a,vUv).rgb, min( texture2D(b,vUv).rgb, vec3(60.0) ), k ), 1.0 ); }', { a: { value: null }, b: { value: null }, k: { value: 1 } });
    this.downMat = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      vec3 S(vec2 o){ return texture2D(t, vUv + o*px).rgb; }
      void main(){ vec3 c = S(vec2(0))*0.25; c += (S(vec2(1,1))+S(vec2(-1,1))+S(vec2(1,-1))+S(vec2(-1,-1)))*0.125; c += (S(vec2(2,0))+S(vec2(-2,0))+S(vec2(0,2))+S(vec2(0,-2)))*0.0625; gl_FragColor = vec4(c,1.0); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.upMat = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = texture2D(t,vUv).rgb*0.25; for(int i=0;i<8;i++){ float a=float(i)*0.7853982; c += texture2D(t, vUv + vec2(cos(a),sin(a))*px*1.4).rgb*0.09375; } gl_FragColor = vec4(c,1.0); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    const finish = (fx: boolean): THREE.ShaderMaterial => mat(`${fx ? '#define FX\n' : ''}varying vec2 vUv; uniform sampler2D t, bloomTex; uniform float bloom, sat, con, vig, warm, seed; uniform vec2 res;
      #include <common>
      #include <tonemapping_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + seed)*43758.5453); }
      #ifdef FX
        uniform vec4 shock[${SHOCKS}]; uniform vec3 zoom, flash; uniform float split, halo;
      #endif
      void main(){
        vec2 uv = vUv;
        #ifdef FX
          float asp = res.x / res.y;
          for ( int i = 0; i < ${SHOCKS}; i++ ) if ( shock[i].w > 0.0 ) {
            vec2 d = ( vUv - shock[i].xy ) * vec2( asp, 1.0 ); float l = length( d ), k = ( l - shock[i].z ) / ( 0.035 + 0.16 * shock[i].z );
            uv -= d / max( l, 1e-4 ) / vec2( asp, 1.0 ) * shock[i].w * exp( -k * k ) * ( 0.65 - 0.5 * k );
          }
          vec3 c = vec3( 0.0 );
          if ( zoom.z > 0.002 || split > 0.0002 ) {
            // 中心へ向かって何枚か重ねる。手前と奥で色の重みを変えると、にじみが虹色になる
            vec3 w = vec3( 0.0 ); float j = h( gl_FragCoord.xy );
            for ( int i = 0; i < 10; i++ ) {
              float s = ( float( i ) + j ) / 10.0; vec3 k = clamp( vec3( 1.6 - 3.0 * s, 1.0 - abs( s - 0.5 ) * 2.4, 3.0 * s - 1.4 ), 0.04, 1.0 );
              c += k * min( texture2D( t, uv - ( uv - zoom.xy ) * ( zoom.z * s + split * ( s - 0.5 ) * 4.0 ) ).rgb, vec3( 14.0 ) ); w += k;
            }
            c /= w;
          } else c = texture2D( t, uv ).rgb;
          vec3 glow = texture2D( bloomTex, uv ).rgb / 6.0;
          c = mix( c, glow, bloom ) + max( glow - 0.12, 0.0 ) * halo + flash;
        #else
        vec3 c = texture2D(t,uv).rgb;
        c = mix( c, texture2D(bloomTex,uv).rgb / 6.0, bloom ); // 上り合成で6段ぶん足されている
        #endif
        c *= vec3( 1.0 + warm, 1.0, 1.0 - warm );
        vec2 q = vUv - 0.5; q.x *= res.x/res.y;
        c *= 1.0 - vig * smoothstep( 0.25, 1.15, length(q) );
        c = AgXToneMapping( c );
        float l = dot( c, vec3(0.2126,0.7152,0.0722) );
        c = mix( vec3(l), c, sat );
        c = clamp( c, 0.0, 1.0 );
        // sRGB 上で中間調を軸にコントラスト。暗部は直線のままだと 0 に落ちてつぶれるので、同じ傾きから 0 へ寝かせる
        vec3 s = mix( c*12.92, 1.055*pow(max(c,vec3(1e-5)), vec3(1.0/2.4)) - 0.055, step( vec3(0.0031308), c ) );
        s = min( mix( 0.46 * pow( s / 0.46, vec3( con ) ), ( s - 0.46 ) * con + 0.46, step( vec3( 0.46 ), s ) ), 1.0 );
        s += ( h(gl_FragCoord.xy) - 0.5 ) * 0.012;
        gl_FragColor = vec4( s, 1.0 );
      }`, {
      t: { value: null }, bloomTex: { value: null }, bloom: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, vig: { value: 0 }, warm: { value: 0 },
      seed: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, toneMappingExposure: { value: 1 },
      ...(fx ? { shock: { value: Array.from({ length: SHOCKS }, () => new THREE.Vector4()) }, zoom: { value: new THREE.Vector3() }, flash: { value: new THREE.Color(0, 0, 0) }, split: { value: 0 }, halo: { value: 0 } } : {}),
    });
    this.outMat = finish(false);
    this.fxMat = finish(true);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mixMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(w: number, h: number, msaa = 4): void {
    if (w === this.width && h === this.height && this.hdr?.samples === msaa) return;
    this.dispose();
    this.width = w;
    this.height = h;
    const rt = (W: number, H: number, type: THREE.TextureDataType, depth: boolean, samples = 0): THREE.WebGLRenderTarget =>
      new THREE.WebGLRenderTarget(W, H, { type, depthBuffer: depth, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.hdr = rt(w, h, THREE.HalfFloatType, true, msaa);
    this.acc = [rt(w, h, THREE.FloatType, false), rt(w, h, THREE.FloatType, false)];
    this.mips = Array.from({ length: 6 }, (_, i) => rt(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), THREE.HalfFloatType, false));
    this.samples = 0;
  }

  private dispose(): void {
    this.hdr?.dispose();
    this.acc.forEach((t) => t.dispose());
    this.mips.forEach((t) => t.dispose());
  }

  private pass(m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, clear = true): void {
    this.quad.material = m;
    this.renderer.setRenderTarget(target);
    this.renderer.autoClear = clear;
    this.renderer.render(this.quadScene, this.quadCam);
    this.renderer.autoClear = true;
  }

  reset(): void {
    this.samples = 0;
  }

  /** これまでの結果を「n 枚ぶん」の重みまで薄めて残す（動いている間の時間方向の平均） */
  keep(n: number): void {
    this.samples = Math.min(this.samples, n);
  }

  /** 材質のシェーダーを、描く前に裏でまとめて作り始める。描き先が違うと別のシェーダーになるので、本番と同じ描き先で行う */
  compile(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.setRenderTarget(this.hdr);
    this.renderer.compile(scene, camera);
    this.renderer.setRenderTarget(null);
  }

  /** 下ごしらえの1枚。描くだけで、仕上がりの絵には足さない */
  rehearse(scene: THREE.Scene, camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.renderer.setRenderTarget(this.hdr);
    this.renderer.render(scene, camera);
  }

  /** 1サンプル描いて足し込む。index は 0 から始まる列（毎回ずらす量を決める） */
  addSample(scene: THREE.Scene, camera: THREE.PerspectiveCamera, lens: Lens, index: number, jitter: boolean): void {
    const pos = camera.position.clone();
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    if (jitter) {
      const jx = halton(index + 1, 2) - 0.5, jy = halton(index + 1, 3) - 0.5;
      // 円盤の一様サンプル
      const r = lens.radius * Math.sqrt(halton(index + 1, 5)), a = 2 * Math.PI * halton(index + 1, 7);
      const lx = r * Math.cos(a), ly = r * Math.sin(a);
      const e = camera.matrixWorld.elements;
      camera.position.x += e[0]! * lx + e[4]! * ly;
      camera.position.y += e[1]! * lx + e[5]! * ly;
      camera.position.z += e[2]! * lx + e[6]! * ly;
      camera.updateMatrixWorld();
      const p = camera.projectionMatrix.elements;
      // ピント面の点が動かないように投影を平行にずらす + 画素内ジッタ
      p[8]! -= (lx * p[0]!) / lens.focus + (jx * 2) / this.width;
      p[9]! -= (ly * p[5]!) / lens.focus + (jy * 2) / this.height;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    this.renderer.setRenderTarget(this.hdr);
    this.renderer.render(scene, camera);
    if (jitter) {
      camera.position.copy(pos);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
    }
    this.mixMat.uniforms.a!.value = this.acc[0].texture;
    this.mixMat.uniforms.b!.value = this.hdr.texture;
    this.mixMat.uniforms.k!.value = 1 / (this.samples + 1);
    this.pass(this.mixMat, this.acc[1]);
    this.acc.reverse();
    this.samples++;
  }

  present(g: Grade, frame = 0, fx: ScreenFx | null = null): void {
    const src = this.acc[0].texture;
    let prev = src;
    let pw = this.width, ph = this.height;
    this.mips.forEach((m) => {
      this.downMat.uniforms.t!.value = prev;
      this.downMat.uniforms.px!.value.set(1 / pw, 1 / ph);
      this.pass(this.downMat, m);
      prev = m.texture;
      pw = m.width;
      ph = m.height;
    });
    for (let i = this.mips.length - 1; i > 0; i--) {
      const s = this.mips[i]!;
      this.upMat.uniforms.t!.value = s.texture;
      this.upMat.uniforms.px!.value.set(1 / s.width, 1 / s.height);
      this.pass(this.upMat, this.mips[i - 1]!, false);
    }
    const m = fx ? this.fxMat : this.outMat, u = m.uniforms;
    if (fx) {
      (u.shock!.value as THREE.Vector4[]).forEach((v, i) => v.set(...(fx.shocks[i] ?? [0, 0, 0, 0])));
      u.zoom!.value.set(...fx.zoom);
      u.flash!.value.copy(fx.flash);
      u.split!.value = fx.split;
      u.halo!.value = fx.halo;
    }
    u.t!.value = src;
    u.bloomTex!.value = this.mips[0]!.texture;
    u.bloom!.value = g.bloom;
    u.toneMappingExposure!.value = g.exposure;
    u.sat!.value = g.saturation;
    u.con!.value = g.contrast;
    u.vig!.value = g.vignette;
    u.warm!.value = g.warmth;
    u.seed!.value = frame % 997;
    u.res!.value.set(this.width, this.height);
    this.pass(m, null);
  }
}
