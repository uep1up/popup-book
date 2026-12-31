/** 面の演出の描き方（フラグメントの本文）。p=面の中の位置, c=光の色, o=後ろを隠す量, uK=つまみ */

/** 魔法陣。uK = (描けた割合 0–1, 回る速さ, 明るさのむら, 床の光) */
export const CIRCLE = /* glsl */ `
  float d = length( p );
  if ( d > 1.0 ) discard;
  float n = texture2D( uNoise, p * 0.55 + vec2( uT * 0.05, -uT * 0.03 ) ).r;
  vec3 L;
  for ( int i = 0; i < 3; i++ ) {
    float fi = float( i ), rev = sat( uK.x * 1.5 - fi * 0.25 );
    vec2 w = rot( p, uT * uK.y * ( i == 0 ? 0.22 : i == 1 ? -0.34 : 0.7 ) + ( 1.0 - rev ) * ( 1.0 - rev ) * ( i == 1 ? 2.4 : -1.8 ) ) * ( 1.0 + ( 1.0 - rev ) * ( 1.0 - rev ) * 0.55 );
    float a = fract( atan( w.y, w.x ) / 6.2831853 + 0.25 + fi * 0.33 ), e = rev * 1.12;
    float m = smoothstep( e, e - 0.1, a ), head = exp( -abs( a - e + 0.05 ) * 34.0 ) * step( rev, 0.999 ) * step( 0.001, rev );
    vec2 uv = w * 0.5 + 0.5;
    vec3 ch = i == 0 ? vec3( 1, 0, 0 ) : i == 1 ? vec3( 0, 1, 0 ) : vec3( 0, 0, 1 );
    float line = dot( texture2D( uTex, uv ).rgb, ch ), halo = dot( texture2D( uTex, uv, 3.6 ).rgb, ch ) + 0.7 * dot( texture2D( uTex, uv, 5.0 ).rgb, ch );
    if ( max( abs( w.x ), abs( w.y ) ) > 1.0 ) line = halo = 0.0;
    L[i] = ( line * 1.9 + halo * 0.95 ) * ( m + head * 5.0 );
  }
  L *= mix( 1.0, 0.45 + 1.1 * n, uK.z );
  c = uC0 * L.r + uC1 * L.g + uC2 * L.b + mix( uC0, uC1, 0.3 ) * uK.w * pow( 1.0 - d, 1.4 ) * ( 0.5 + n ) * uK.x;`;

/** 光の柱。uK = (上へいくほど消える速さ, 流れる速さ, 筋の細かさ, 足もとの明るさ) */
export const PILLAR = /* glsl */ `
  float f = abs( dot( normalize( vN ), normalize( vV ) ) );
  float n = texture2D( uNoise, vec2( p.x * 3.0, p.y * 0.35 - uT * uK.y * 0.5 ) ).r, n2 = texture2D( uNoise, vec2( p.x * floor( uK.z ), p.y * 0.8 - uT * uK.y * 1.2 ) ).g;
  float st = smoothstep( 0.4, 1.0, n * 0.6 + n2 * 0.55 );
  float h = pow( sat( 1.0 - p.y ), uK.x ) * smoothstep( 0.0, 0.015, p.y );
  float a = pow( f, 1.5 ) * ( 0.1 + 1.5 * st * st ) * h + uK.w * exp( -p.y * 22.0 ) * ( 0.25 + 0.6 * n );
  c = mix( uC1, uC0, sat( st * 1.2 ) ) * a + uC2 * pow( f, 5.0 ) * pow( st, 3.0 ) * h * 0.7;`;

/** 床を走る衝撃波。uK = (輪の半径 0–1, 太さ, 内側の残り火, 乱れ) */
export const RING = /* glsl */ `
  float d = length( p );
  if ( d > 1.0 ) discard;
  float an = atan( p.y, p.x ) / 6.2831853, n = texture2D( uNoise, vec2( an * 4.0, d * 0.4 - uT * 0.5 ) ).r, n2 = texture2D( uNoise, vec2( an * 9.0, d * 0.9 - uT * 0.8 ) ).g;
  float x = d - uK.x + ( n - 0.5 ) * uK.w * 0.12, w = uK.y;
  float front = exp( -pow( x / w, 2.0 ) ) * ( x > 0.0 ? 0.65 : 1.0 ), tail = step( x, 0.0 ) * exp( x / ( w * 5.0 ) ) * pow( n * n2 * 2.0, 1.4 ) * uK.z;
  c = ( mix( uC1, uC0, sat( front * 1.4 ) ) * ( front * 1.7 + tail * 1.4 ) + uC2 * pow( front, 6.0 ) * 1.2 ) * smoothstep( 1.0, 0.86, d );`;

/** 空間に開いた渦。uK = (開き具合, 流れる速さ, 中心の明るさ, 巻き) */
export const VORTEX = /* glsl */ `
  float d = length( p ) / max( uK.x, 0.02 );
  if ( d > 1.0 ) discard;
  float an = atan( p.y, p.x ) / 6.2831853, l = log( d + 0.04 );
  float n = texture2D( uNoise, vec2( ( an + l * uK.w * 0.5 ) * 2.0 + uT * uK.y * 0.1, l * 0.3 + uT * uK.y * 0.22 ) ).r;
  float n2 = texture2D( uNoise, vec2( ( an + l * uK.w ) * 4.0 - uT * uK.y * 0.07, l * 0.6 + uT * uK.y * 0.5 ) ).g;
  float f = pow( n * 0.62 + n2 * 0.55, 3.2 ) * 2.6;
  float edge = smoothstep( 1.0, 0.8, d ), rim = exp( -pow( ( d - 0.86 ) / 0.07, 2.0 ) );
  c = ( mix( uC1, uC0, sat( f ) ) * f * smoothstep( 0.0, 0.35, d ) + uC1 * 0.12 ) * edge * 1.6 + uC2 * exp( -d * d * 16.0 ) * uK.z + uC0 * rim * ( 0.5 + 1.4 * n2 ) * 0.7;
  o = 0.55 * edge * sat( uGain );`;

/** ページのすき間からもれる光。p.x=のどに沿って, p.y=のどからの距離。uK = (種, 筋の強さ) */
export const LEAK = /* glsl */ `
  vec2 q = clamp( p * 0.5 + 0.5, 0.0, 1.0 );
  float n = texture2D( uNoise, vec2( q.x * 0.9 + uK.x * 0.37, uT * 0.05 + uK.x ) ).g, n2 = texture2D( uNoise, vec2( q.x * 2.3 - uT * 0.03 + uK.x, uT * 0.11 ) ).r;
  float ray = pow( n * 0.6 + n2 * 0.6, uK.y );
  float a = exp( -q.y * 2.6 ) * smoothstep( 1.0, 0.55, q.y ) * smoothstep( 0.0, 0.05, q.x ) * smoothstep( 1.0, 0.95, q.x );
  c = ( mix( uC1, uC0, sat( ray ) ) * ray * 1.8 + uC2 * exp( -q.y * 16.0 ) * 0.8 ) * a;`;

/** 横に長く伸びるレンズの光。uK = (筋の細さ, 芯の大きさ, 縦の筋) */
export const FLARE = /* glsl */ `
  float x = min( abs( p.x ), 1.0 ), y = min( abs( p.y ), 1.0 );
  float s = exp( -y * uK.x ) * pow( 1.0 - x, 2.4 ), v = exp( -x * uK.x * 1.6 ) * pow( 1.0 - y, 3.0 ) * uK.z;
  vec2 q = p * uB.xy / uB.y; float d = length( q );
  c = uC0 * ( s * 1.5 + v ) + uC2 * exp( -pow( d / uK.y, 2.0 ) ) * 2.2 + uC1 * exp( -d * 3.2 ) * smoothstep( 1.0, 0.2, d ) * 0.7;`;

/** 中心から放射状に広がる光。uK = (本数, 回る速さ, 中心の空き) */
export const RAYS = /* glsl */ `
  float d = length( p );
  if ( d > 1.0 ) discard;
  float a = atan( p.y, p.x ) / 6.2831853 + uT * uK.y * 0.01;
  float n = texture2D( uNoise, vec2( a * uK.x, uT * 0.05 ) ).g * texture2D( uNoise, vec2( a * uK.x * 2.0, 0.4 - uT * 0.07 ) ).r;
  float r = pow( n * 1.7, 2.2 );
  c = mix( uC1, uC0, sat( r ) ) * r * 2.4 * pow( 1.0 - d, 1.7 ) * smoothstep( uK.z, uK.z + 0.2, d );`;

/** 六角形の並んだ障壁（球）。uK = (張れた割合, 受けた強さ, 波の時刻, 欠け) , uB = 受けた向き */
export const SHIELD = /* glsl */ `
  vec3 N = normalize( vN ), V = normalize( vV );
  float f = pow( 1.0 - abs( dot( N, V ) ), 2.2 );
  vec2 g = vec2( p.x * 34.0, p.y * 17.0 ), s = vec2( 1.0, 1.7320508 );
  vec4 hc = floor( vec4( g, g - vec2( 0.5, 1.0 ) ) / s.xyxy ) + 0.5;
  vec4 h = vec4( g - hc.xy * s, g - ( hc.zw + 0.5 ) * s );
  vec4 k = dot( h.xy, h.xy ) < dot( h.zw, h.zw ) ? vec4( h.xy, hc.xy ) : vec4( h.zw, hc.zw + 9.73 );
  vec2 q = abs( k.xy ); float e = 0.5 - max( dot( q, s * 0.5 ), q.x );
  float cell = texture2D( uNoise, k.zw * 0.137 ).r, line = smoothstep( 0.07, 0.0, e );
  float up = step( p.y, uK.x ) * step( cell * 0.96, 1.0 - uK.w ), head = exp( -abs( p.y - uK.x ) * 24.0 ) * step( uK.x, 0.99 );
  float dd = distance( normalize( vH ), normalize( uB ) );
  float wave = exp( -pow( ( dd - fract( uK.z * 1.6 ) * 1.5 ) * 7.0, 2.0 ) ) + 0.6 * exp( -dd * dd * 5.0 );
  c = ( uC0 * ( f * 1.3 + line * ( 0.35 + 0.5 * f ) + 0.05 ) + mix( uC0, uC2, 0.6 ) * uK.y * wave * ( 0.25 + line * 1.8 + 0.8 * cell ) + uC2 * head * 1.6 ) * up;`;

/** 文字。R=字, G=縁取り。uK = (上下のグラデーション, 光の走る位置) */
export const LABEL = /* glsl */ `
  vec2 q = p * 0.5 + 0.5; vec4 t = texture2D( uTex, q );
  float shine = exp( -pow( ( q.x + q.y * 0.25 - uK.y ) * 9.0, 2.0 ) );
  float ink = smoothstep( 0.35, 0.65, t.r ), rim = smoothstep( 0.35, 0.65, t.g );
  c = mix( uC2, mix( uC1, uC0, smoothstep( 0.25, 0.75, q.y ) ) + shine * 3.0, ink ) * rim + uC1 * texture2D( uTex, q, 4.0 ).g * 0.25 * ( 1.0 - rim ) * smoothstep( 1.0, 0.55, abs( p.y ) ) * smoothstep( uB.x, uB.x - uB.y, abs( p.x ) * uB.x );
  o = rim * sat( uGain );`;

/** 札をつつむ光。面は札のまわり 40×54mm、札は 26×40mm。uK = (つつみ隠す量, ふちとまわりの光, 走る光の位置, その強さ) */
export const CARD = /* glsl */ `
  vec2 m = p * vec2( 40.0, 54.0 ), q = abs( m ) - vec2( 22.6, 36.6 );
  float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - 3.4;
  float n = texture2D( uNoise, m * 0.011 + vec2( 0.0, -uT * 0.1 ) ).r, on = smoothstep( 0.4, -0.4, d );
  float halo = exp( -max( d, 0.0 ) * 0.24 ) * ( 1.0 - on ) * smoothstep( 1.0, 0.7, max( abs( p.x ), abs( p.y ) ) );
  float band = exp( -pow( ( m.x + m.y * 0.45 ) * 0.07 - uK.z, 2.0 ) * 5.0 );
  c = uC0 * ( exp( -abs( d ) * 1.1 ) * 1.1 + halo * ( 0.35 + 0.9 * n ) ) * uK.y + mix( uC0, uC2, 0.75 ) * on * uK.x * 2.6 + uC2 * band * on * uK.w;
  o = on * sat( uK.x * 1.3 );`;
