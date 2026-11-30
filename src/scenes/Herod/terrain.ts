/**
 * 聖殿山四周的地形（相對外院地面 y = 0）。
 * 西邊是泰羅邊谷（希律時代沿西牆的街道約低 24 m）、東邊是汲淪谷、南邊是俄斐勒山脊往大衛城下降。
 * 戶勒門前的廣場與南側台階依考古（門檻約低 13 m、台階約 30 級）做成平整的形狀。屬重建推測。
 */
import * as THREE from 'three'
import { DG, PLAZA_Y, STAIR_FOOT_Z, STAIR_TOP_Z, STREET_Y, TUNNEL_N, southZ, tunnelY } from './data'

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy)
  const b = hash(ix + 1, iy)
  const c = hash(ix, iy + 1)
  const d = hash(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}
export const fbm = (x: number, y: number) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15

/** 南北向的山脊高度（平台以南沿俄斐勒下降） */
function ridge(z: number) {
  if (z < -262) return -4 + (-262 - z) * 0.035
  if (z < 150) return -4 - ((z + 262) / 412) * 9
  if (z < STAIR_TOP_Z) return PLAZA_Y
  // 台階底下的地形壓低 0.45 m（台階的石塊與碰撞蓋在上面），兩端平順接回
  if (z < STAIR_FOOT_Z) return PLAZA_Y + ((STREET_Y - PLAZA_Y) * (z - STAIR_TOP_Z)) / (STAIR_FOOT_Z - STAIR_TOP_Z) - 0.45 * Math.min(1, (z - STAIR_TOP_Z) / 1.5, (STAIR_FOOT_Z - z) / 1.5)
  return STREET_Y - (z - STAIR_FOOT_Z) * 0.075 - Math.max(0, z - 420) * 0.08
}

/** 地面高度（公尺） */
export function groundH(x: number, z: number) {
  let y = ridge(z)
  // 泰羅邊谷（西）與上城（再往西升高）
  const w = Math.max(0, -x - 96)
  y -= Math.min(w * 0.55, 11.5) - Math.max(0, -x - 185) * 0.16
  // 汲淪谷（東）與橄欖山
  const e = Math.max(0, x - 152)
  y -= Math.min(e * 0.42, 36) - Math.max(0, x - 330) * 0.19
  // 東南角（「殿頂」）下面往汲淪谷陡降
  y -= smooth(88, 175, x) * smooth(140, 230, z) * 16
  // 南邊下城的街道：從出生點往北平緩上坡到台階底
  const street = 1 - smooth(4, 9, Math.abs(x - (DG.x + 2)))
  // 廣場、台階一帶保持平整，其他地方加一點起伏
  const flat = Math.max(1 - smooth(70, 90, Math.abs(x - 10)) * 1, 0) * (1 - smooth(262, 275, z)) * smooth(150, 190, z)
  const rough = (fbm(x * 0.03, z * 0.03) - 0.5) * 3.2 + (fbm(x * 0.2, z * 0.2) - 0.5) * 0.5
  y += rough * (1 - Math.max(flat, street * smooth(255, 270, z)))
  return y
}

/** 近處地形（南側入口一帶）：高解析度、也做成物理碰撞 */
export const NEAR = { x0: -230, x1: 270, z0: 150, z1: 470, step: 2.5 }

export function nearTerrain() {
  const { x0, x1, z0, z1, step } = NEAR
  const nx = Math.round((x1 - x0) / step)
  const nz = Math.round((z1 - z0) / step)
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz)
  g.rotateX(-Math.PI / 2)
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  shape(g, false)
  return g
}

/** 遠處地形：大範圍、低解析度；落在近處範圍內的部分往下壓，避免重疊閃爍 */
export function farTerrain(size = 2600, seg = 180) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg)
  g.rotateX(-Math.PI / 2)
  g.translate(40, 0, 0)
  shape(g, true)
  return g
}

const cTmp = new THREE.Color()
const DIRT = new THREE.Color('#b59a76')
const ROCK = new THREE.Color('#d2c2a2')
const OLIVE = new THREE.Color('#7d7a4c')
const PATH = new THREE.Color('#a88f6e')

function shape(g: THREE.BufferGeometry, far: boolean) {
  const p = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    let y = groundH(x, z)
    const inNear = x > NEAR.x0 + 3 && x < NEAR.x1 - 3 && z > NEAR.z0 + 3 && z < NEAR.z1 - 3
    if (far && inNear) y -= 1.5
    // 聖殿山平台底下（被擋土牆包住）壓低，不會從牆裡穿出來
    if (z < southZ(x) - 2 && z > -258 && x > -147 && x < 175) y = Math.min(y, -14)
    p.setY(i, y)
    // 顏色：石灰岩坡、泥土、梯田上的橄欖樹色
    const n = fbm(x * 0.05 + 7, z * 0.05)
    cTmp.copy(DIRT).lerp(ROCK, n)
    const olive = smooth(0.55, 0.75, fbm(x * 0.012, z * 0.012 + 3)) * (far ? 0.7 : 0.35)
    cTmp.lerp(OLIVE, olive)
    if (!far && Math.abs(x - (DG.x + 2)) < 4 && z > 262) cTmp.lerp(PATH, 0.6)
    col[i * 3] = cTmp.r
    col[i * 3 + 1] = cTmp.g
    col[i * 3 + 2] = cTmp.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
}

/** 人走的地面高度（平台 0、通道斜坡、廣場、台階、街道） */
export function surfaceY(x: number, z: number) {
  const zs = southZ(x)
  if (Math.abs(x - DG.x) < DG.half && z > TUNNEL_N && z < zs + 0.5) return tunnelY(z)
  if (z < zs) return 0
  if (z < STAIR_TOP_Z && x > -70 && x < 90) return PLAZA_Y
  if (z < STAIR_FOOT_Z && x > -53 && x < 62) return PLAZA_Y + ((STREET_Y - PLAZA_Y) * (z - STAIR_TOP_Z)) / (STAIR_FOOT_Z - STAIR_TOP_Z) + 0.04
  return groundH(x, z)
}
