/** 粒の動き（kit.ts の Particles に渡す本文）。uA uB uK の意味は、それぞれの見出しのとおり */

/** 吸い込まれて集まる。uA=集まる点, uK=(半径, 出続ける秒, 寿命) */
export const GATHER = `
  void born() { birth = r.x * uK.y; life = uK.z * ( 0.7 + 0.6 * r.y ); }
  vec3 path( float a, float u ) { vec3 d = sph( r.z, r.w ) * uK.x * ( 0.5 + 0.6 * q.x ); float e = 1.0 - pow( sat( u ), 2.4 ); d.xy = rot( d.xy, u * u * ( q.y > 0.5 ? 4.0 : 2.6 ) ); return uA + d * e; }
  void look( float a, float u ) { size = mix( 1.5, 0.75, u ) * ( 0.6 + 0.8 * q.z ); stretch = 1.5 + 9.0 * u; col = vec4( mix( uC0, uC1, step( 0.5, q.w ) ) * smoothstep( 0.0, 0.25, u ) * ( 0.7 + 2.6 * u ), 0.0 ); }`;
/** 飛び散る火花。uA=中心, uB=向きの偏り, uK=(速さ, 寿命, 重力, 大きさ) */
export const BURST = `
  void born() { life = uK.y * ( 0.35 + 0.65 * r.y ); }
  vec3 path( float a, float u ) { vec3 d = normalize( sph( r.z, r.w ) + uB ); float v = uK.x * ( 0.25 + 0.75 * q.x * q.x ); float f = ( 1.0 - exp( -a * 4.2 ) ) / 4.2; return uA + d * v * f - vec3( 0.0, 0.0, uK.z * a * a * 0.5 ); }
  void look( float a, float u ) { size = uK.w * ( 0.4 + 0.9 * q.z ) * ( 1.0 - 0.6 * u ); stretch = 7.0 * exp( -a * 4.0 ) + 0.4; col = vec4( mix( mix( uC2, uC0, smoothstep( 0.0, 0.25, u ) ), uC1, smoothstep( 0.35, 1.0, u ) ) * ( 1.0 - u * u ) * 2.6, 0.0 ); }`;
/** 立ちのぼる火の粉。uA=中心, uB=広がり(x,y)と高さ, uK=(寿命, 大きさ, 横ゆれ, 速さのむら) */
export const RISE = `
  void born() { life = uK.x * ( 0.6 + 0.7 * r.y ); birth = -r.x * life; }
  vec3 path( float a, float u ) { vec2 p = uA.xy + ( vec2( r.z, r.w ) * 2.0 - 1.0 ) * uB.xy; vec3 g = ground( p ); g.z += uA.z + uB.z * u * ( 0.4 + 0.8 * q.x ); g.x += sin( a * ( 0.9 + q.y ) + q.z * 6.28 ) * uK.z; g.y += cos( a * ( 0.7 + q.z ) + q.y * 6.28 ) * uK.z * 0.7; return g; }
  void look( float a, float u ) { size = uK.y * ( 0.35 + 0.9 * q.w * q.w ); col = vec4( mix( uC0, uC1, smoothstep( 0.2, 0.9, u + ( q.x - 0.5 ) * 0.6 ) ) * sin( u * 3.1416 ) * ( 0.55 + 0.45 * sin( a * ( 5.0 + 9.0 * q.y ) + q.z * 40.0 ) ) * 2.4, 0.0 ); }`;
/** 柱のまわりを回りながら昇るルーン。uA=足もと, uK=(半径, 高さ, 寿命, 大きさ) */
export const ORBIT = `
  void born() { life = uK.z * ( 0.75 + 0.5 * r.y ); birth = -r.x * life; }
  vec3 path( float a, float u ) { float an = r.z * 6.2831853 + a * ( 0.8 + 0.7 * r.w ) * ( r.w > 0.5 ? 1.0 : -1.0 ), R = uK.x * ( 0.82 + 0.36 * q.x ); return uA + vec3( cos( an ) * R, sin( an ) * R, uK.y * u ); }
  void look( float a, float u ) { size = uK.w * ( 0.6 + 0.7 * q.y ); col = vec4( mix( uC0, uC1, step( 0.55, q.z ) ) * sin( u * 3.1416 ) * 2.0, 0.0 ); }`;
/** 炎のブレス。腹の紙に隠れないよう、いったん手前へ吹き出してから的へ曲がる（arch と同じ曲線）。uA=口, uB=的, uK=(吹く秒, 届くまでの秒, 口の太さ, 先の太さ) */
export const BREATH = `
  void born() { birth = r.x * uK.x; life = uK.y * ( 1.15 + 0.7 * r.y ); }
  vec3 path( float a, float u ) { float s = a / uK.y; float e = min( s, 0.9 ); vec3 m = vec3( mix( uA.x, uB.x, 0.25 ), uB.y - 12.0, uA.z - 6.0 ), d = 2.0 * mix( m - uA, uB - m, e ), x = normalize( cross( d, vec3( 0.0, 0.0, 1.0 ) ) ), y = normalize( cross( x, d ) ); float w = mix( uK.z, uK.w, sat( s ) ) * sqrt( r.z ), an = r.w * 6.2831853 + a * 5.0;
    vec3 p = mix( mix( uA, m, e ), mix( m, uB, e ), e ) + ( x * cos( an ) + y * sin( an ) ) * w; float o = max( 0.0, s - 0.9 ); vec3 out3 = normalize( x * cos( an ) * 1.2 + y * ( sin( an ) + 0.25 ) - normalize( d ) * 0.25 ); return p + out3 * o * 88.0 + vec3( 0.0, 0.0, o * o * 26.0 ); }
  void look( float a, float u ) { float s = a / uK.y; size = mix( 5.0, 17.0, sat( s ) ) * ( 0.65 + 0.7 * q.z ) * ( 1.0 + 0.6 * max( 0.0, s - 0.9 ) ); spin = q.w * 6.28 + a * ( q.y - 0.5 ) * 6.0;
    vec3 k = mix( uC2 * 1.5, uC0, smoothstep( 0.02, 0.3, u ) ); k = mix( k, uC1, smoothstep( 0.35, 0.75, u ) ); col = vec4( k * ( 1.0 - smoothstep( 0.72, 1.0, u ) ) * smoothstep( 0.0, 0.05, u ) * 1.5, 0.45 + 0.3 * smoothstep( 0.2, 0.8, u ) ); }`;
/** 立ちのぼる瘴気・炎。uA=中心, uB=(横の半幅, 奥行き, 高さ), uK=(寿命, 大きさ, 後ろを隠す量, 横ゆれ) */
export const AURA = `
  void born() { life = uK.x * ( 0.65 + 0.7 * r.y ); birth = -r.x * life; }
  vec3 path( float a, float u ) { vec3 g = uA + vec3( ( r.z * 2.0 - 1.0 ) * uB.x, ( r.w - 0.5 ) * uB.y, uB.z * pow( u, 0.85 ) * ( 0.5 + 0.7 * q.x ) ); g.x += sin( u * 4.0 + q.y * 6.28 ) * uK.w * u; return g; }
  void look( float a, float u ) { size = uK.y * ( 0.6 + 0.8 * q.z ) * ( 0.55 + 0.9 * u ); spin = q.w * 6.28 + a * ( q.x - 0.5 ) * 1.6; vec3 k = mix( uC2, uC0, smoothstep( 0.0, 0.25, u ) ); col = vec4( mix( k, uC1, smoothstep( 0.25, 0.8, u ) ) * smoothstep( 0.0, 0.12, u ) * ( 1.0 - smoothstep( 0.6, 1.0, u ) ) * 1.3, uK.z ); }`;
/** 砕けて飛ぶ破片。uA=中心, uB=散らばり, uK=(速さ, 寿命, 重力, 大きさ) */
export const SHARDS = `
  void born() { life = uK.y * ( 0.6 + 0.4 * r.y ); }
  vec3 path( float a, float u ) { vec3 s = ( vec3( r.z, r.w, q.x ) * 2.0 - 1.0 ) * uB; vec3 d = normalize( s + ( vec3( q.y, q.z, q.w ) - 0.5 ) * 30.0 + vec3( 0.0, -26.0, 14.0 ) ); float f = ( 1.0 - exp( -a * 2.2 ) ) / 2.2; vec3 p = uA + s + d * uK.x * ( 0.4 + 0.9 * r.y ) * f - vec3( 0.0, 0.0, uK.z * a * a * 0.5 ); p.z = max( p.z, 4.0 ); return p; }
  void look( float a, float u ) { size = uK.w * ( 0.35 + 1.0 * q.x * q.w + 0.3 * r.y ); spin = q.z * 6.28 + a * ( q.w - 0.5 ) * 22.0 * exp( -a ); col = vec4( mix( uC0, uC1, smoothstep( 0.0, 0.5, u ) ) * ( 1.0 - smoothstep( 0.75, 1.0, u ) ), 0.85 * ( 1.0 - smoothstep( 0.8, 1.0, u ) ) ); }`;
/** 噴き上がる金貨。uA=噴き出し口, uK=(出続ける秒, 高さ, 横の速さ, 大きさ) */
export const COINS = `
  void born() { birth = r.x * uK.x; life = 1.7 + 0.7 * r.y; }
  vec3 path( float a, float u ) { float an = r.z * 6.2831853, v = uK.z * ( 0.3 + 0.7 * r.w ), g = 330.0, w = sqrt( 2.0 * g * uK.y * ( 0.55 + 0.6 * q.x ) ); vec3 p = uA + vec3( cos( an ) * v * a, sin( an ) * v * a * 0.7, w * a - 0.5 * g * a * a );
    float T = 2.0 * w / g, b = a - T; if ( b > 0.0 ) { float w2 = w * 0.34, T2 = 2.0 * w2 / g; p.z = uA.z + ( b < T2 ? w2 * b - 0.5 * g * b * b : 0.0 ); } return p; }
  void look( float a, float u ) { size = uK.w * ( 0.75 + 0.5 * q.y ); float f = 1.0 - smoothstep( 0.86, 1.0, u ); col = vec4( uC0 * f, f ); }`;
export const HEARTS = `
  void born() { life = 1.6 + 0.8 * r.y; birth = r.x * uK.x; }
  vec3 path( float a, float u ) { float an = r.z * 6.2831853; return uA + vec3( cos( an ) * uK.y * ( 0.5 + 0.7 * r.w ) + sin( a * 2.6 + q.x * 6.28 ) * 5.0, sin( an ) * uK.y * 0.35 - 22.0, uK.z * u ); }
  void look( float a, float u ) { size = uK.w * ( 0.6 + 0.7 * q.y ) * smoothstep( 0.0, 0.12, u ) * ( 1.0 + 0.08 * sin( a * 9.0 ) ); spin = 0.25 * sin( a * 2.2 + q.z * 6.28 ); float f = 1.0 - smoothstep( 0.7, 1.0, u ); col = vec4( uC0 * f, 0.95 * f ); }`;
/** めくれるページの縁から、弧を描いて尾を引く光の粒。uA=のど, uB=(角度, 遅れ, ページの長さ), uK=(奥行き) */
export const TRAIL = `
  void born() { life = 1.0; birth = uT - 0.5; }
  vec3 path( float a, float u ) { float lag = r.y * r.y, an = uB.x - uB.y * lag, R = uB.z * ( 1.0 + 0.05 * ( q.x - 0.3 ) + 0.1 * lag * q.y ); return uA + vec3( cos( an ) * R, 4.0 + r.z * uK.x + sin( uT * 3.0 + r.w * 6.28 ) * 3.0 * lag, sin( an ) * R + 5.0 * lag * sin( uT * 5.0 + q.z * 6.28 ) ); }
  void look( float a, float u ) { float lag = r.y * r.y; size = ( 0.8 + 2.0 * q.w * q.w ) * ( 1.0 - 0.6 * lag ); spin = q.z * 3.0; col = vec4( mix( uC0, uC1, lag ) * ( 1.0 - lag ) * ( 0.55 + 0.45 * sin( uT * ( 9.0 + 12.0 * q.x ) + q.y * 40.0 ) ) * 2.4, 0.0 ); }`;
/** しずかに降る星くず。uA=中心, uB=広がり(x,y)と高さ, uK=(寿命, 大きさ, 横ゆれ) */
export const DRIFT = `
  void born() { life = uK.x * ( 0.7 + 0.6 * r.y ); birth = -r.x * life; }
  vec3 path( float a, float u ) { return uA + vec3( ( r.z * 2.0 - 1.0 ) * uB.x + sin( a * ( 0.8 + q.y ) + q.z * 6.28 ) * uK.z, ( r.w * 2.0 - 1.0 ) * uB.y, uB.z * ( 1.0 - u ) ); }
  void look( float a, float u ) { size = uK.y * ( 0.35 + 0.95 * q.w * q.w ); spin = ( q.x - 0.5 ) * a * 1.6; col = vec4( mix( uC0, uC1, step( 0.6, q.z ) ) * sin( u * 3.1416 ) * ( 0.55 + 0.45 * sin( a * ( 3.0 + 6.0 * q.y ) + q.x * 40.0 ) ) * 2.2, 0.0 ); }`;
/** 流れ星がこぼす光の粒。uA=頭, uB=尾の先までの向きと長さ, uK=(寿命, 大きさ, 広がり) */
export const DUST = `
  void born() { life = uK.x * ( 0.5 + 0.7 * r.y ); birth = -r.x * life; }
  vec3 path( float a, float u ) { return uA + uB * u * ( 0.25 + 0.85 * q.x ) + ( vec3( r.z, r.w, q.y ) - 0.5 ) * uK.z * ( 0.15 + u ) - vec3( 0.0, 0.0, 14.0 * u * u ); }
  void look( float a, float u ) { size = uK.y * ( 0.4 + 0.9 * q.z * q.z ) * ( 1.0 - 0.5 * u ); col = vec4( mix( uC2, uC0, smoothstep( 0.0, 0.3, u ) ) * pow( 1.0 - u, 1.6 ) * ( 0.7 + 0.3 * sin( a * 30.0 + q.w * 40.0 ) ) * 2.4, 0.0 ); }`;
