/**
 * 布的手感：在原本的擺動（materials.ts 的 withSway）之外再加兩層，都在頂點 shader 裡：
 * 1. 風：依布面朝向和風向決定鼓起的方向，陣風一波波掃過（wind.ts），上緣固定、越往下越大（aSway）。
 * 2. 被人推開：
 *    - 門簾（院子門、帳幕門）：CPU 上每塊門簾有兩個「彈簧凸包」，玩家／NPC 穿過時布被身體頂起、
 *      包在背上，穿過去後滑落、擺回來再慢慢停下（欠阻尼彈簧，有過衝）。
 *    - 其他布（帷子、晾曬的布、帳棚門簾）：直接用角色位置的位移場推開。
 * 路徑追蹤不吃 onBeforeCompile，拍照時布會停在原本的形狀（沒關係）。
 */
import * as THREE from 'three'
import { WIND, WIND_GLSL } from './wind'
import { ACTOR_U, MAX_ACTORS, actors } from './actors'

export interface ClothOpts {
  /** 風吹鼓起的幅度（公尺，下緣） */
  wind?: number
  /** 角色推開的幅度（公尺） */
  push?: number
  /** 幾何有 aN（合併後的布面法向，世界座標）屬性 */
  mergedNormal?: boolean
  /** 門簾彈簧 */
  curtain?: Curtain
}

/* ---------- 門簾彈簧 ---------- */
export interface Curtain {
  /** 布面上的一點、法向（世界 xz）、半寬、高 */
  px: number
  pz: number
  nx: number
  nz: number
  half: number
  height: number
  /** 兩個凸包：lateral 位置、幅度、速度、方向、寬 */
  slots: { l: number; a: number; v: number; dir: number; w: number; who: number; inside: boolean }[]
  /** 給 shader：vec4(l, amp*dir, width, 0) ×2 */
  u: { value: THREE.Vector4[] }
}

export const curtains: Curtain[] = []

export function makeCurtain(px: number, pz: number, nx: number, nz: number, half: number, height: number): Curtain {
  return {
    px,
    pz,
    nx,
    nz,
    half,
    height,
    slots: [0, 1].map(() => ({ l: 0, a: 0, v: 0, dir: 1, w: 0.5, who: -1, inside: false })),
    u: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  }
}

/** 掛上門簾彈簧（回傳移除函式，給 useEffect 用） */
export function registerCurtain(c: Curtain) {
  curtains.push(c)
  return () => {
    const i = curtains.indexOf(c)
    if (i >= 0) curtains.splice(i, 1)
  }
}

const BODY_R = 0.3

/** 每幀推進門簾彈簧 */
export function updateCurtains(dt: number) {
  const h = Math.min(dt, 1 / 30)
  for (const c of curtains) {
    const tx = -c.nz
    const tz = c.nx
    // 找出靠近門簾的角色
    const near: { i: number; s: number; l: number }[] = []
    actors.forEach((a, i) => {
      const dx = a.x - c.px
      const dz = a.z - c.pz
      const s = dx * c.nx + dz * c.nz
      const l = dx * tx + dz * tz
      if (Math.abs(s) < 1.6 && Math.abs(l) < c.half + 0.2) near.push({ i, s, l })
    })
    for (const sl of c.slots) {
      let n = near.find((q) => q.i === sl.who)
      if (!n && sl.a < 0.04 && Math.abs(sl.v) < 0.2) {
        n = near.find((q) => !c.slots.some((o) => o !== sl && o.who === q.i))
        if (n) {
          sl.who = n.i
          sl.inside = false
        }
      }
      let target = 0
      let contact = false
      if (n) {
        if (!sl.inside) {
          // 從哪一邊來，布就往另一邊被推
          if (Math.abs(n.s) > BODY_R) sl.dir = -Math.sign(n.s) || 1
          if (Math.abs(n.s) <= BODY_R + 0.05) sl.inside = true
        }
        const depth = n.s * sl.dir + BODY_R
        if (sl.inside && depth > 0 && depth < 2 * BODY_R + 0.25) {
          target = Math.min(depth, 0.85)
          contact = true
          sl.l += (n.l - sl.l) * Math.min(1, h * 12)
        } else if (sl.inside && depth <= 0) {
          // 退回去了
          sl.inside = false
        }
        if (depth >= 2 * BODY_R + 0.25) {
          // 整個人穿過去了：布從背上滑落
          sl.inside = false
          sl.who = -1
        }
      } else sl.who = -1
      // 欠阻尼彈簧：k = 55, c = 4.2（ζ≈0.28，會擺回來再晃兩下）
      const acc = -55 * (sl.a - target) - 4.2 * sl.v
      sl.v += acc * h
      sl.a += sl.v * h
      if (contact && sl.a < target) {
        sl.a = target
        sl.v = Math.max(sl.v, 0)
      }
      sl.w = 0.42 + Math.abs(sl.a) * 0.55
    }
    c.slots.forEach((sl, k) => c.u.value[k].set(sl.l, sl.a * sl.dir, sl.w, 0))
  }
}

/* ---------- shader ---------- */
let uid = 0
export function clothFeel<T extends THREE.Material>(m: T, o: ClothOpts = {}): T {
  const { wind = 0.06, push = 0.35, mergedNormal = false, curtain } = o
  const prev = m.onBeforeCompile
  const prevKey = m.customProgramCacheKey?.bind(m)
  const id = uid++
  const extra = {
    ...WIND,
    ...ACTOR_U,
    uClothWind: { value: wind },
    uClothPush: { value: push },
    uCur: curtain ? curtain.u : { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uCurFrame: { value: new THREE.Vector4(curtain?.px ?? 0, curtain?.pz ?? 0, curtain?.nx ?? 1, curtain?.nz ?? 0) },
    uCurH: { value: curtain?.height ?? 2 },
  }
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r)
    Object.assign(s.uniforms, extra)
    const hasSway = s.vertexShader.includes('attribute float aSway')
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${hasSway ? '' : 'attribute float aSway;'}
${mergedNormal ? 'attribute vec3 aN;' : ''}
${WIND_GLSL}
uniform vec4 uActors[${MAX_ACTORS}];
uniform float uClothWind;
uniform float uClothPush;
uniform vec4 uCur[2];
uniform vec4 uCurFrame;
uniform float uCurH;`,
      )
      .replace(
        '#include <project_vertex>',
        `{
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  ${mergedNormal ? 'vec3 wn = aN;' : 'vec3 wn = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));'}
  float sw = aSway * aSway;
  vec3 disp = vec3(0.0);
  // 風：迎風面被吹得往裡凹、背風面鼓起；加上沿布寬的波
  float g = wGust(wp.xz);
  float facing = dot(wn.xz, uWDir);
  float wave = sin(uWTime * 2.2 - dot(wp.xz, uWDir) * 0.9 + wp.y * 1.3) * 0.5 + sin(uWTime * 3.7 + (wp.x + wp.z) * 2.1) * 0.25;
  disp += wn * sw * uClothWind * g * (facing * 0.9 + wave);
  disp.xz += uWDir * sw * uClothWind * g * 0.35;
  // 角色：身體附近的布被推開（離地 1.8 m 以上不受影響）
  float body = 1.0 - smoothstep(1.3, 2.1, wp.y);
  for (int i = 0; i < ${MAX_ACTORS}; i++) {
    vec4 a = uActors[i];
    vec2 d = wp.xz - a.xy;
    float L = length(d);
    float f = (1.0 - smoothstep(0.15, 0.75, L)) * a.w * body * smoothstep(0.0, 0.25, aSway);
    float side = sign(dot(d, wn.xz) + 1e-4);
    disp += wn * side * f * uClothPush;
  }
  ${
    curtain
      ? `// 門簾彈簧：布被身體頂起成一個包，往行進方向
  vec2 T = vec2(-uCurFrame.w, uCurFrame.z);
  float lat = dot(wp.xz - uCurFrame.xy, T);
  float hy = clamp(1.0 - wp.y / uCurH, 0.0, 1.0);
  for (int k = 0; k < 2; k++) {
    vec4 c = uCur[k];
    float e = exp(-pow((lat - c.x) / max(c.z, 0.05), 2.0));
    float prof = smoothstep(0.0, 0.55, hy) * (1.0 - smoothstep(1.55, 2.3, wp.y) * 0.75);
    float amt = c.y * e * prof;
    disp.xz += vec2(uCurFrame.z, uCurFrame.w) * amt;
    // 下緣被拖起來一點
    disp.y += abs(amt) * 0.28 * hy * hy;
  }`
      : ''
  }
  transformed += transpose(mat3(modelMatrix)) * disp;
}
#include <project_vertex>`,
      )
  }
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|cloth' + id
  m.needsUpdate = true
  return m
}
