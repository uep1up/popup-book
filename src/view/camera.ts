/** カメラは book 座標(mm)とレンズ(mm, 35mm判換算)で表し、Web と Blender で同じ数値を使う。 */
import * as THREE from 'three';
import type { V3 } from '../core/vec.ts';
import type { Lens } from './pipeline.ts';
import { S } from './stage.ts';

export interface CameraPose {
  eye: V3;
  target: V3;
  /** 焦点距離 [mm]（センサー横 36mm） */
  lens: number;
  /** ピントを合わせる点。省略時は target */
  focus?: V3;
  fstop?: number;
}

export function poseCamera(cam: THREE.PerspectiveCamera, p: CameraPose, aspect: number, pageHeight: number): Lens {
  const at = (v: V3): THREE.Vector3 => new THREE.Vector3(v[0] * S, v[2] * S, (pageHeight / 2 - v[1]) * S);
  // 横幅基準の画角。縦長・正方形でも本が切れないよう、狭い画面では引き気味にする
  const hfov = 2 * Math.atan(18 / p.lens);
  const vfov = 2 * Math.atan(Math.tan(hfov / 2) / Math.max(aspect, 0.2));
  cam.fov = (vfov * 180) / Math.PI;
  cam.aspect = aspect;
  cam.near = 0.2;
  cam.far = 80;
  cam.position.copy(at(p.eye));
  cam.up.set(0, 1, 0);
  cam.lookAt(at(p.target));
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const f = at(p.focus ?? p.target);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  const focus = Math.max(0.5, f.sub(cam.position).dot(fwd));
  return { radius: ((p.lens / (p.fstop ?? 8)) / 2) * S, focus };
}
