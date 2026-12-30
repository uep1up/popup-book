/** 紙吹雪を InstancedMesh に写す。舞い方は core/confetti.ts */
import * as THREE from 'three';
import { petalPose } from '../core/confetti.ts';
import type { ConfettiSpec } from '../core/types.ts';

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
export function confettiPose(mesh: THREE.InstancedMesh, c: ConfettiSpec, t: number, amount: number): void {
  // 量は「枚数」で変える（大きさは変えない）
  mesh.count = Math.round(c.count * Math.min(1, Math.max(0, amount)));
  mesh.visible = mesh.count > 0;
  for (let i = 0; i < mesh.count; i++) {
    const { p, r } = petalPose(c, i, t);
    m.compose(v.set(...p), q.setFromEuler(e.set(...r)), one);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}
