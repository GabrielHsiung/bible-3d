/**
 * 共用風場：草、灌木、布、火焰、揚塵都讀同一組 uniform，所以一陣風會依序掃過整片曠野。
 * 風從西往東偏南吹（和煙飄的方向一致）；陣風是沿風向前進的波，約 12 m/s。
 */
import * as THREE from 'three'

export const WIND = {
  uWTime: { value: 0 },
  /** 風往哪裡吹（單位向量，xz） */
  uWDir: { value: new THREE.Vector2(0.94, 0.34).normalize() },
  /** 整體風力（0 = 無風，1 = 平常的上午微風） */
  uWStr: { value: 1 },
}

/** GLSL：陣風強度 0..1（多頻率、一波波掃過） */
export const WIND_GLSL = /* glsl */ `
uniform float uWTime;
uniform vec2 uWDir;
uniform float uWStr;
float wGust(vec2 p) {
  float s = dot(p, uWDir);
  float c = dot(p, vec2(-uWDir.y, uWDir.x));
  float g = 0.5 + 0.5 * sin(s * 0.085 - uWTime * 1.05 + 0.6 * sin(c * 0.045));
  float g2 = 0.5 + 0.5 * sin(s * 0.21 - uWTime * 2.3 + c * 0.07);
  g = g * g * (0.65 + 0.35 * g2);
  return (0.25 + 0.75 * g) * uWStr;
}
`

/** JS 版的陣風（火焰、揚塵用，和 GLSL 同一個公式） */
export function gustAt(x: number, z: number, t: number) {
  const d = WIND.uWDir.value
  const s = x * d.x + z * d.y
  const c = -x * d.y + z * d.x
  let g = 0.5 + 0.5 * Math.sin(s * 0.085 - t * 1.05 + 0.6 * Math.sin(c * 0.045))
  const g2 = 0.5 + 0.5 * Math.sin(s * 0.21 - t * 2.3 + c * 0.07)
  g = g * g * (0.65 + 0.35 * g2)
  return (0.25 + 0.75 * g) * WIND.uWStr.value
}
