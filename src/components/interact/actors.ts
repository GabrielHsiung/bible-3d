/**
 * 會推開草、布、羊的「角色」：玩家＋最近的幾個 NPC。
 * - ACTORS：給 shader 的 uniform（vec4：x、z、半徑、強度），每幀更新
 * - trail：以玩家為中心的互動貼圖（64×64，每格 0.5 m，共 32 m）。
 *   R、G = 草被推倒的方向，B = 強度；角色走過時寫入，之後慢慢衰減（草慢慢回彈）。
 */
import * as THREE from 'three'

export const MAX_ACTORS = 8

export interface Actor {
  /** 穩定的 id（玩家 = 'player'，NPC = 骨架 uuid） */
  id: string
  x: number
  z: number
  /** 水平速度（公尺／秒） */
  vx: number
  vz: number
  speed: number
  player: boolean
}

export const actors: Actor[] = []

export const ACTOR_U = {
  uActors: { value: Array.from({ length: MAX_ACTORS }, () => new THREE.Vector4(0, 0, 0, 0)) },
}

/* ---------- 互動貼圖 ---------- */
const N = 64
const CELL = 0.5
const SIZE = N * CELL
const dirX = new Float32Array(N * N)
const dirZ = new Float32Array(N * N)
const str = new Float32Array(N * N)
const tmp = new Float32Array(N * N)
const bytes = new Uint8Array(N * N * 4)
const tex = new THREE.DataTexture(bytes, N, N, THREE.RGBAFormat)
tex.magFilter = THREE.LinearFilter
tex.minFilter = THREE.LinearFilter
tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
tex.needsUpdate = true

/** 貼圖覆蓋範圍：x0、z0、1/SIZE */
export const TRAIL_U = {
  uTrail: { value: tex as THREE.Texture },
  uTrailRect: { value: new THREE.Vector4(-SIZE / 2, -SIZE / 2, 1 / SIZE, 0) },
}

let ox = -SIZE / 2
let oz = -SIZE / 2

function shift(arr: Float32Array, dx: number, dz: number) {
  tmp.fill(0)
  for (let j = 0; j < N; j++) {
    const sj = j + dz
    if (sj < 0 || sj >= N) continue
    for (let i = 0; i < N; i++) {
      const si = i + dx
      if (si < 0 || si >= N) continue
      tmp[j * N + i] = arr[sj * N + si]
    }
  }
  arr.set(tmp)
}

/** 每幀：衰減、跟著玩家移動、寫入角色的踩踏 */
export function updateTrail(dt: number, px: number, pz: number) {
  // 以 4 m 為一步重新置中（整格平移，不會抖動）
  const step = 4
  const nx = Math.round(px / step) * step - SIZE / 2
  const nz = Math.round(pz / step) * step - SIZE / 2
  if (nx !== ox || nz !== oz) {
    const dx = Math.round((nx - ox) / CELL)
    const dz = Math.round((nz - oz) / CELL)
    shift(dirX, dx, dz)
    shift(dirZ, dx, dz)
    shift(str, dx, dz)
    ox = nx
    oz = nz
    TRAIL_U.uTrailRect.value.set(ox, oz, 1 / SIZE, 0)
  }
  const k = Math.exp(-dt / 4.5)
  for (let i = 0; i < str.length; i++) str[i] *= k
  for (const a of actors) {
    const r = 0.85
    const ci = (a.x - ox) / CELL - 0.5
    const cj = (a.z - oz) / CELL - 0.5
    const R = Math.ceil(r / CELL) + 1
    const i0 = Math.max(0, Math.floor(ci - R))
    const i1 = Math.min(N - 1, Math.ceil(ci + R))
    const j0 = Math.max(0, Math.floor(cj - R))
    const j1 = Math.min(N - 1, Math.ceil(cj + R))
    // 站著不動也會壓著草，但走動時壓得比較重
    const amt = a.speed > 0.2 ? 1 : 0.55
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const wx = ox + (i + 0.5) * CELL - a.x
        const wz = oz + (j + 0.5) * CELL - a.z
        const d = Math.hypot(wx, wz)
        if (d > r) continue
        const f = (1 - d / r) * amt
        const idx = j * N + i
        if (f > str[idx]) {
          // 推倒的方向：離開身體＋一點點前進方向（被腳往前帶）
          let ddx = wx / (d + 0.05) + a.vx * 0.12
          let ddz = wz / (d + 0.05) + a.vz * 0.12
          const l = Math.hypot(ddx, ddz) || 1
          ddx /= l
          ddz /= l
          dirX[idx] = ddx
          dirZ[idx] = ddz
          str[idx] = f
        }
      }
  }
  for (let i = 0; i < str.length; i++) {
    bytes[i * 4] = (dirX[i] * 0.5 + 0.5) * 255
    bytes[i * 4 + 1] = (dirZ[i] * 0.5 + 0.5) * 255
    bytes[i * 4 + 2] = Math.min(1, str[i]) * 255
    bytes[i * 4 + 3] = 255
  }
  tex.needsUpdate = true
}

/** GLSL：角色推力（xz 向量），草、灌木、布共用 */
export const ACTOR_GLSL = /* glsl */ `
uniform vec4 uActors[${MAX_ACTORS}];
uniform sampler2D uTrail;
uniform vec4 uTrailRect;
vec2 actorPush(vec2 p) {
  vec2 b = vec2(0.0);
  for (int i = 0; i < ${MAX_ACTORS}; i++) {
    vec4 a = uActors[i];
    vec2 d = p - a.xy;
    float L = length(d);
    float f = (1.0 - smoothstep(a.z * 0.35, a.z, L)) * a.w;
    b += d / (L + 0.04) * f;
  }
  return b;
}
vec3 trailAt(vec2 p) {
  vec2 uv = (p - uTrailRect.xy) * uTrailRect.z;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  vec4 t = texture2D(uTrail, uv);
  return vec3(t.xy * 2.0 - 1.0, t.z);
}
`
