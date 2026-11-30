/**
 * 摩利亞山與俄斐勒山脊的程序地形（公尺）。
 * 山脊沿 x≈20 南北走向：北段是殿的平台（y=0，整平並用擋土牆撐起）、中段是王宮平台（y=-6）、
 * 南段俄斐勒往南下坡；東邊落到汲淪谷、西邊落到中央谷（推羅坡安谷）。地形屬重建推測。
 */
import * as THREE from 'three'
import { GREAT, PAL, PALACE_Y, STAIR } from './data'

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function noise(x: number, z: number) {
  return Math.sin(x * 0.043 + Math.cos(z * 0.031) * 1.7) * Math.cos(z * 0.037 - x * 0.012) + 0.5 * Math.sin(x * 0.11 + z * 0.09) * Math.sin(z * 0.13 - 1.1)
}

/** 天然地面（沒有整平） */
export function natural(x: number, z: number) {
  const crest = z < PAL.z1 ? -7.5 + 1.5 * ss(PAL.z1, -80, z) : -7.5 - 0.12 * (z - PAL.z1) - 0.00012 * (z - PAL.z1) ** 2
  const w = x < -62 ? Math.pow((-62 - x) / 55, 1.5) * 26 : x > 112 ? Math.pow((x - 112) / 55, 1.5) * 34 : 0
  return crest - Math.min(w, 90) + noise(x, z) * 0.9 * ss(0, 30, Math.abs(x - 20) - 60 + Math.max(0, z - 240) * 0.4)
}

const inRect = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1

/** 地面高度：平台內是平的，其他照天然地形 */
export function groundH(x: number, z: number) {
  if (inRect(x, z, GREAT)) return 0
  if (inRect(x, z, PAL)) return PALACE_Y
  return natural(x, z)
}

/** 走道表面（含台階）：給 NPC 與人群用 */
export function surfaceY(x: number, z: number) {
  if (x > STAIR.x0 - 1 && x < STAIR.x1 + 1 && z > STAIR.zTop && z < STAIR.zFoot) {
    const t = (STAIR.zFoot - z) / (STAIR.zFoot - STAIR.zTop)
    return PALACE_Y + Math.ceil(t * STAIR.n) * (-PALACE_Y / STAIR.n)
  }
  // 王宮南門外往下的台階
  if (x > 22 && x < 34 && z > PAL.z1 - 1 && z < 262.4) {
    const g = natural(28, 262.2)
    return z < 244.2 ? PALACE_Y : PALACE_Y + ((z - 244.2) / 18) * (g - PALACE_Y)
  }
  return groundH(x, z)
}

/** 近景地形格網（有碰撞）：x ∈ [-200, 260]、z ∈ [-150, 520]，2.5 m 一格 */
export function nearTerrain() {
  const x0 = -200
  const x1 = 260
  const z0 = -150
  const z1 = 520
  const step = 2.5
  const nx = Math.round((x1 - x0) / step)
  const nz = Math.round((z1 - z0) / step)
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz)
  g.rotateX(-Math.PI / 2)
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    // 平台邊緣：讓格點落在擋土牆後面（往外取天然地形，牆會遮住垂直面）
    const y = groundH(x, z)
    p.setY(i, y - (inRect(x, z, GREAT) || inRect(x, z, PAL) ? 0.05 : 0))
    const slope = Math.abs(natural(x + 2, z) - natural(x - 2, z)) + Math.abs(natural(x, z + 2) - natural(x, z - 2))
    const rock = ss(1.5, 4, slope)
    c.setRGB(0.86 - rock * 0.12, 0.8 - rock * 0.12, 0.7 - rock * 0.1)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** 遠景地形（環狀，沒有碰撞）：橄欖山在東 */
export function farTerrain(R = 2400, seg = 120) {
  const g = new THREE.PlaneGeometry(R * 2, R * 2, seg, seg)
  g.rotateX(-Math.PI / 2)
  g.translate(30, 0, 180)
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    let y = natural(x, z)
    // 近景範圍內沉下去，避免和近景地形重疊
    if (x > -195 && x < 255 && z > -145 && z < 515) y -= 6
    // 橄欖山（東）與西山
    y += 70 * Math.exp(-(((x - 820) / 420) ** 2) - ((z + 40) / 900) ** 2) + 28 * Math.exp(-(((x + 620) / 380) ** 2) - ((z - 300) / 600) ** 2)
    y += Math.sin(x * 0.006) * Math.cos(z * 0.005) * 8
    p.setY(i, y)
    col[i * 3] = 0.82
    col[i * 3 + 1] = 0.77
    col[i * 3 + 2] = 0.66
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}
