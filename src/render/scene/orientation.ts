/**
 * Gyroscope (T74): device orientation (`DeviceOrientationEvent` alpha / beta / gamma and the screen angle) → compass
 * yaw and pitch of the camera, the same way as three.js `DeviceOrientationControls` (quaternions, no gimbal lock).
 * No DOM, tested in Node.
 */
import * as THREE from 'three';

const ZEE = new THREE.Vector3(0, 0, 1);
const EULER = new THREE.Euler();
const Q0 = new THREE.Quaternion();
/** −90° about X: the camera looks out of the back of the device, not out of its top. */
const Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const DEG = Math.PI / 180;

/**
 * Camera direction for a device orientation: `yaw` in compass degrees (0 = where alpha is 0, growing clockwise
 * like the view's yaw), `pitch` in degrees (up positive). `screenAngle` = `screen.orientation.angle` (0, 90, 180, 270).
 */
export function deviceToView(alpha: number, beta: number, gamma: number, screenAngle = 0): { yaw: number; pitch: number } {
  EULER.set(beta * DEG, alpha * DEG, -gamma * DEG, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(EULER);
  q.multiply(Q1);
  q.multiply(Q0.setFromAxisAngle(ZEE, -screenAngle * DEG));
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  // three.js yaw θ looks at (−sin θ, 0, −cos θ); the view's compass yaw is −θ
  const theta = Math.atan2(-f.x, -f.z);
  const yaw = ((-theta / DEG) % 360 + 360) % 360;
  const pitch = Math.asin(Math.max(-1, Math.min(1, f.y))) / DEG;
  return { yaw, pitch };
}

/** Shortest signed difference b − a of two compass angles (degrees, −180…180). */
export function angleDelta(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/** Low-pass filter of a compass angle towards `target` (k = 0…1 per sample), across the 0/360 seam. */
export function smoothAngle(current: number, target: number, k: number): number {
  return (((current + angleDelta(current, target) * k) % 360) + 360) % 360;
}
