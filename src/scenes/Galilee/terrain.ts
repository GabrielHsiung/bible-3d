/**
 * 加利利海北岸的程序地形（公尺）。
 * 湖在南邊；迦百農在平坦的湖邊台地（y = VY），往北是緩丘（科拉汛高地），東邊隔湖是戈蘭高地的陡坡，
 * 西南是亞比勒山崖。拿撒勒的小區是西北山丘上的平台（位置經壓縮）。地形屬重建推測。
 */
import * as THREE from 'three'
import { JETTIES, NZ, PLAIN_Z, QUAY, RIDGE, TERR, VY, shoreZ } from './data'

export const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function noise(x: number, z: number) {
  return (
    Math.sin(x * 0.043 + Math.cos(z * 0.031) * 1.7) * Math.cos(z * 0.037 - x * 0.012) +
    0.5 * Math.sin(x * 0.11 + z * 0.09) * Math.sin(z * 0.13 - 1.1)
  )
}
function fbm(x: number, z: number) {
  return noise(x * 0.004, z * 0.004) * 0.6 + noise(x * 0.013 + 7, z * 0.013 - 3) * 0.3 + noise(x * 0.04 - 2, z * 0.04 + 5) * 0.1
}

/** 整個湖的岸線：迦百農附近是 shoreZ，往西（革尼撒勒平原）與往東（伯賽大、戈蘭）彎向南 */
export function shoreLine(x: number) {
  return shoreZ(x) + Math.max(0, -x - 220) ** 2 * 0.0016 + Math.max(0, x - 900) ** 2 * 0.0004
}

/** 村子台地的平坦遮罩（1 = 完全平坦） */
const villageMask = (x: number, z: number) => (1 - ss(115, 190, Math.abs(x - 5))) * (1 - ss(-145, -205, z))

/** 天然地面（不含拿撒勒的人為平台） */
function natural(x: number, z: number) {
  const sl = shoreLine(x)
  const d = sl - z
  if (d < 0) {
    // 湖底：岸邊很淺，往外變深
    return Math.max(-40, d * 0.055 + Math.min(0, d + 30) * 0.1)
  }
  let h = VY * Math.min(1, d / (sl - PLAIN_Z))
  const vm = villageMask(x, z)
  // 北邊的丘陵（科拉汛高地）
  const north = ss(-140, -520, z) * 52 + ss(-500, -2200, z) * 140
  // 一般的丘陵起伏
  const hills = ss(12, 420, d) * (22 + fbm(x, z) * 18)
  // 戈蘭高地：東岸陡坡，頂上約 350 m
  const golan = ss(2200, 5400, x) * 470 * ss(0, 900, d) * (0.85 + 0.15 * fbm(x * 0.3, z * 0.3))
  // 亞比勒山崖（西南岸）
  const arbel = ss(-900, -2600, x) * ss(-200, 2200, z) * (1 - ss(6000, 9000, z)) * 300 * ss(0, 300, d)
  h += (north + hills + golan + arbel + fbm(x * 2, z * 2) * 3 * ss(30, 200, d)) * (1 - vm)
  return h
}

const tkTop = (k: number) => NZ.y - TERR.rise * k

/** 地面高度（含拿撒勒的平台、北邊石灰岩崖、梯田底下的地面） */
export function groundH(x: number, z: number) {
  let h = natural(x, z)
  // 拿撒勒的平台；西側是山崖（路 4:29），其他方向緩坡
  const dx = x - NZ.x
  const dz = z - NZ.z
  const r = Math.hypot(dx, dz)
  if (r < NZ.r + 60) {
    const cw = ss(-14, -24, dx) * ss(-34, -24, dz)
    const blend = ss(NZ.r, NZ.r + 60, r) * (1 - cw) + ss(NZ.r, NZ.r + 6, r) * cw
    const low = h - 14 * cw * (1 - ss(NZ.r + 25, NZ.r + 60, r))
    h = NZ.y + (low - NZ.y) * blend
  }
  // 北側的崖：崖後的地面升到崖頂；崖下 6 m 內是平的（洞穴的地面）
  const rcx = (RIDGE.x0 + RIDGE.x1) / 2
  const rhw = (RIDGE.x1 - RIDGE.x0) / 2
  const kr = ss(RIDGE.z1 - 6, RIDGE.z1 - 9, z) * (1 - ss(rhw - 1, rhw + 24, Math.abs(x - rcx))) * (1 - ss(RIDGE.z0 - 8, RIDGE.z0 - 70, z))
  if (kr > 0) h += (Math.max(h, RIDGE.top - 0.3 + Math.min(6, Math.max(0, RIDGE.z0 - z) * 0.12)) - h) * kr
  // 梯田：每一階的地面在石牆頂下 1.2 m（石牆方塊蓋住），保證比下一階的頂還低
  if (x > TERR.x0 - 0.5 && x < TERR.x1 + 0.5 && z > TERR.z0 - 0.5 && z < TERR.z0 + TERR.n * TERR.d + 0.5) {
    const k = Math.min(TERR.n - 1, Math.max(0, Math.floor((z - TERR.z0) / TERR.d)))
    h = Math.min(h, tkTop(k) - 1.2)
  }
  return h
}

/** 碼頭與防波堤（給 NPC 用的走道高度） */
export function surfaceY(x: number, z: number) {
  const top = QUAY.top
  if (x > QUAY.x0 && x < QUAY.x1 && z > QUAY.z0 && z < shoreZ(x) + 1.6) return Math.max(top, groundH(x, z))
  for (const j of JETTIES) {
    if (Math.abs(x - j.x) < j.w / 2 && z > QUAY.z0 && z < shoreZ(j.x) + j.len) return top
  }
  if (x > TERR.x0 && x < TERR.x1 && z > TERR.z0 && z < TERR.z0 + TERR.n * TERR.d) {
    const k = Math.min(TERR.n - 1, Math.floor((z - TERR.z0) / TERR.d))
    return tkTop(k)
  }
  return groundH(x, z)
}
export const terraceTop = tkTop

/** 近景（有碰撞）的範圍 */
export const NEAR = { x0: -330, x1: 205, z0: -330, z1: 50, step: 2.5 }

function colorize(g: THREE.BufferGeometry) {
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  const grass = new THREE.Color('#8f9a5c')
  const dry = new THREE.Color('#b8a678')
  const dirt = new THREE.Color('#9c8466')
  const street = new THREE.Color('#857563')
  const gravel = new THREE.Color('#8a8276')
  const wet = new THREE.Color('#5f5a50')
  const lime = new THREE.Color('#c9bfa6')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const sl = shoreLine(x)
    const d = sl - z
    const n = noise(x * 0.9, z * 0.9) * 0.5 + 0.5
    c.copy(dry).lerp(grass, ss(0.3, 0.8, n) * 0.7)
    // 春天：山坡比較綠
    if (y > 8) c.lerp(grass, 0.35 + 0.25 * n)
    // 村子：踩實的土與街道
    const vm = villageMask(x, z)
    if (vm > 0.5) {
      c.lerp(dirt, 0.6)
      const streetish = Math.abs(x) < 4.5 || (z > -75.5 && z < -69.5) || (z > -50.5 && z < -46.5) || Math.abs(Math.abs(x) - 32.5) < 2 || Math.abs(Math.abs(x) - 60.5) < 2
      if (streetish) c.lerp(street, 0.7)
    }
    // 沙灘：玄武岩碎石，靠水的地方濕
    if (d < 18) c.lerp(gravel, ss(18, 8, d))
    if (d < 3) c.lerp(wet, ss(3, -1, d))
    if (d < 0) c.lerp(new THREE.Color('#6d6a5c'), 0.8)
    // 拿撒勒：石灰岩的淺色土
    const rn = Math.hypot(x - NZ.x, z - NZ.z)
    if (rn < NZ.r + 40) c.lerp(lime, 0.5 * (1 - ss(NZ.r, NZ.r + 40, rn)))
    c.multiplyScalar(0.92 + n * 0.12)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
}

/** 近景地形格網（有碰撞） */
export function nearTerrain() {
  const { x0, x1, z0, z1, step } = NEAR
  const nx = Math.round((x1 - x0) / step)
  const nz = Math.round((z1 - z0) / step)
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz)
  g.rotateX(-Math.PI / 2)
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, groundH(p.getX(i), p.getZ(i)))
  colorize(g)
  return g
}

/**
 * 遠景地形：以村子為中心、越遠格子越大（極座標格網），半徑 14 km。近景範圍內的頂點壓低 4 m（藏在近景底下）。
 */
export function farTerrain(R = 14000, rings = 70, seg = 120) {
  const pos: number[] = []
  const idx: number[] = []
  const cx0 = 0
  const cz0 = -100
  for (let i = 0; i <= rings; i++) {
    const r = i === 0 ? 0 : 160 * Math.pow(R / 160, (i - 1) / (rings - 1))
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const x = cx0 + Math.cos(a) * r
      const z = cz0 + Math.sin(a) * r
      let y = groundH(x, z)
      const inNear = x > NEAR.x0 + 3 && x < NEAR.x1 - 3 && z > NEAR.z0 + 3 && z < NEAR.z1 - 3
      if (inNear) y -= 4
      pos.push(x, y, z)
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j
      const b = i * seg + ((j + 1) % seg)
      const c = (i + 1) * seg + j
      const d = (i + 1) * seg + ((j + 1) % seg)
      idx.push(a, b, c, b, d, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setIndex(idx)
  colorize(g)
  return g
}
