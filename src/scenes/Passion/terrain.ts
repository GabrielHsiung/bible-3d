/**
 * 耶路撒冷東西兩側的程序地形（公尺，壓縮過的距離；屬重建推測）。
 * 西邊是上城的台地（y = YW）；往東是汲淪谷的西坡（古台階路走在上面）、谷底（y ≈ 0）、
 * 東岸緩坡上到客西馬尼的台地（y = YG），再往東是橄欖山。
 * 西城門外往下是採石場的谷底（y = YQ），中間留著各各他的岩丘；再往西是鑿墓的岩壁。
 */
import * as THREE from 'three'
import { BRIDGE, CAVE, CLIFF, GOLGOTHA, STEPS, TGARDEN, TOMB, YG, YQ, YW, bankY } from './data'

export const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function noise(x: number, z: number) {
  return Math.sin(x * 0.043 + Math.cos(z * 0.031) * 1.7) * Math.cos(z * 0.037 - x * 0.012) + 0.5 * Math.sin(x * 0.11 + z * 0.09) * Math.sin(z * 0.13 - 1.1)
}
export function fbm(x: number, z: number) {
  return noise(x * 0.004, z * 0.004) * 0.6 + noise(x * 0.013 + 7, z * 0.013 - 3) * 0.3 + noise(x * 0.04 - 2, z * 0.04 + 5) * 0.1
}

/** 古台階路的走廊（地面壓到石階底下） */
const inSteps = (x: number, z: number) => x > STEPS.x0 - 0.1 && x < STEPS.x1 + 1.6 && z > STEPS.z0 - 1.4 && z < STEPS.z1 + 1.4

/** 地面高度 */
export function groundH(x: number, z: number) {
  let h: number
  if (x <= STEPS.x0) {
    // 上城台地（城內平坦）；西城門外往下到採石場
    h = YW
    if (x < -207) h = YQ + (YW - YQ) * ss(-223, -208, x)
    // 再往西：岩壁後面的山坡
    if (x < CLIFF.x0 + 2) h = YQ + 7.5 + ss(CLIFF.x0 + 2, -330, x) * 18 + fbm(x * 3, z * 3) * 2
    // 南北兩端（可走範圍外）緩緩起伏
    if (x < -207) h += (ss(30, 90, z) + ss(-55, -120, z)) * 6
  } else if (x < -4) {
    // 汲淪谷西坡：一個均勻的斜坡（古台階路順著它往下）
    const t = (-4 - x) / (-4 - STEPS.x0)
    const away = ss(6, 22, Math.abs(z + 10))
    h = bankY(x) + fbm(x * 2, z * 2) * 5 * t * (1 - t) * 4 * away
  } else if (x <= 4) {
    // 谷底：中間有一道淺淺的溪床
    h = -0.35 * (1 - (x / 4) ** 2)
  } else if (x < 96) {
    h = YG * ss(4, 28, x)
  } else {
    // 橄欖山：往東升高
    h = YG + (x - 96) * 0.42 + fbm(x, z) * 8 * ss(96, 160, x)
  }
  // 谷地往北、往南都緩緩升高（可走範圍外）
  if (x > -66 && x < 96) h += (ss(-60, -140, z) * 3 + ss(46, 120, z) * 8) * (1 - ss(-4, 4, -Math.abs(x)) * 0.6)

  // 石橋兩頭的引道
  if (z > BRIDGE.z0 - 1.5 && z < BRIDGE.z1 + 1.5) {
    const k = 1 - ss(BRIDGE.z1, BRIDGE.z1 + 1.5, z) - ss(BRIDGE.z0, BRIDGE.z0 - 1.5, z)
    if (x > BRIDGE.x1 - 0.5 && x < 14) h = Math.max(h, (BRIDGE.top - (x - BRIDGE.x1) * 0.2) * k + h * (1 - k))
    if (x < BRIDGE.x0 + 0.5 && x > -12) h = Math.max(h, (BRIDGE.top - (BRIDGE.x0 - x) * 0.2) * k + h * (1 - k))
  }
  // 古台階路底下（最下面幾級慢慢接回斜坡，台階底沒有落差）
  if (inSteps(x, z)) {
    const e = STEPS.x1
    const L = x < e - 2 ? 0.7 : x < e ? 0.7 - (0.48 * (x - (e - 2))) / 2 : Math.max(0, 0.22 * (1 - (x - e) / 1.5))
    h = Math.min(h, bankY(x) - L)
  }
  // 油醡洞的岩塊底下
  if (x > CAVE.x0 - 0.5 && x < CAVE.x1 + 0.5 && z > CAVE.z0 - 0.5 && z < CAVE.z1 + 0.5) h = Math.min(h, YG - 0.3)

  // 各各他的岩丘（陡峭、有裂縫）
  const dg = Math.hypot(x - GOLGOTHA.x, (z - GOLGOTHA.z) * 1.15)
  if (dg < GOLGOTHA.r + 2) {
    const k = 1 - ss(GOLGOTHA.r * 0.32, GOLGOTHA.r, dg)
    h = Math.max(h, YQ + GOLGOTHA.h * k + (fbm(x * 9, z * 9) * 1.4 + Math.sin(x * 1.7) * Math.cos(z * 1.3) * 0.35) * k * (1 - k) * 3)
  }
  // 園子：平的谷底
  if (x > TGARDEN.x0 - 1 && x < TGARDEN.x1 && z > TGARDEN.z0 && z < TGARDEN.z1) h = Math.min(h, YQ)
  // 鑿墓的岩壁底下（岩塊蓋住）
  if (x > CLIFF.x0 - 1 && x < CLIFF.x1 + 0.3 && z > CLIFF.z0 - 1 && z < CLIFF.z1 + 1) {
    // 墓前小院的入口：地面貼著小院的石地（低 2 cm），不留落差
    const court = z > TOMB.court.z0 - 1.6 && z < TOMB.court.z1 + 1.6 && x > TOMB.court.x0 + 1.4
    h = Math.min(h, court ? YQ - 0.02 : YQ - 0.6)
  }
  return h
}

/** 近景（有碰撞）的範圍 */
export const NEAR = { x0: -300, x1: 112, z0: -96, z1: 72, step: 1.5 }

function colorize(g: THREE.BufferGeometry) {
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  const soil = new THREE.Color('#9a8670')
  const dry = new THREE.Color('#a89a7c')
  const green = new THREE.Color('#6f7a4c')
  const rock = new THREE.Color('#c9bea6')
  const path = new THREE.Color('#8e7c66')
  const bed = new THREE.Color('#6e675c')
  const dirt = new THREE.Color('#7e6c58')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const n = noise(x * 0.9, z * 0.9) * 0.5 + 0.5
    c.copy(dry).lerp(soil, n * 0.6)
    // 春天的草（逾越節在四月）
    c.lerp(green, ss(0.45, 0.85, n) * 0.55)
    // 汲淪谷底：溪床碎石
    if (Math.abs(x) < 5) c.lerp(bed, 1 - ss(3, 5, Math.abs(x)))
    // 城內：踩實的土
    if (x < -68 && x > -205) c.lerp(dirt, 0.7)
    // 路：汲淪谷的南北路、往客西馬尼的路、西門外的路
    if ((Math.abs(x - 10) < 2.2 && Math.abs(z) < 60) || (Math.abs(z + 10) < 2 && x > 4 && x < 32) || (x < -205 && x > -250 && Math.abs(z - (-10 + Math.min(1, (-206 - x) / 30) * 6)) < 2)) c.lerp(path, 0.75)
    // 採石場與岩丘：裸露的石灰岩
    const dg = Math.hypot(x - GOLGOTHA.x, (z - GOLGOTHA.z) * 1.15)
    if (dg < GOLGOTHA.r + 3) c.lerp(rock, (1 - ss(GOLGOTHA.r * 0.5, GOLGOTHA.r + 2, dg)) * 0.9)
    if (x < -208 && (x < -252 || z < -30 || z > 18)) c.lerp(rock, 0.45 * ss(0.3, 0.8, n))
    if (y > YG + 8 && x > 96) c.lerp(green, 0.2)
    c.multiplyScalar(0.9 + n * 0.14)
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

/** 遠景地形（極座標格網，越遠格子越大）：耶路撒冷四周的山，北邊的聖殿山與城、東邊的橄欖山 */
export function farTerrain(R = 9000, rings = 70, seg = 120) {
  const pos: number[] = []
  const idx: number[] = []
  const cx0 = -80
  const cz0 = -20
  for (let i = 0; i <= rings; i++) {
    const r = i === 0 ? 0 : 140 * Math.pow(R / 140, (i - 1) / (rings - 1))
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const x = cx0 + Math.cos(a) * r
      const z = cz0 + Math.sin(a) * r
      let y = farH(x, z)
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

/** 遠景高度：近景之外接上群山；北邊是上城其餘的部分（台地）與聖殿山四周的谷地 */
export function farH(x: number, z: number) {
  const inside = x > NEAR.x0 && x < NEAR.x1 && z > NEAR.z0 && z < NEAR.z1
  if (inside) return groundH(x, z)
  const cx = Math.min(NEAR.x1, Math.max(NEAR.x0, x))
  const cz = Math.min(NEAR.z1, Math.max(NEAR.z0, z))
  const d = Math.hypot(x - cx, z - cz)
  // 城裡（北邊，到聖殿山為止）：上城台地
  if (x > -206 && x < -68 && z < NEAR.z0 && z > -150) return YW
  // 聖殿山四周的谷地（平台的擋土牆從這裡升起）
  const tk = (1 - ss(0, 50, Math.max(-215 - x, x + 15, 0))) * (1 - ss(0, 50, Math.max(-470 - z, z + 152, 0)))
  const base = groundH(x, z)
  const hills = ss(0, 900, d) * (40 + fbm(x * 0.5, z * 0.5) * 60) + ss(800, 6000, d) * 160
  const olives = ss(-10, 300, x - NEAR.x1) * 95 * (1 - ss(1200, 3000, x))
  const nat = Math.min(base, YW + 30) + (hills + olives + fbm(x * 2, z * 2) * 6 * ss(0, 200, d)) * (1 - tk)
  return nat * (1 - tk) + 4 * tk
}

/** 給 NPC 與玩家出生用的走道高度（含鋪石、古台階、石橋、上房外梯） */
export { surfaceY } from './surface'
