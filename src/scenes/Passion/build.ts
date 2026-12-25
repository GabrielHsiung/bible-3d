/**
 * 最後一週路線的建築與地物幾何（全部程序生成）。
 * 每種材質合併成一個 GB（src/scenes/Jerusalem/builders.ts）。
 * 碰撞：每個看得見、走得到的方塊同時輸出同尺寸的碰撞方塊；台階（上房外梯、古台階路、審判台）用貼齊踏面的斜面碰撞。
 * 鑿在岩石裡的空間（墓前小院、墓門、墓室、油醡洞）用「實心減去空洞」切成方塊，畫面與碰撞同一份。
 * 走不到的遠景（城裡其餘的房子、聖殿、橄欖山上的帳棚）只畫不碰。
 */
import * as THREE from 'three'
import { GB } from '../Jerusalem/builders'
import {
  ABSALOM, BEMA, BOUNDS, BRIDGE, CAIAPHAS, CAVE, CLIFF, GARDEN, GOLGOTHA, HOUSE, PALACE, PAVE, ROCK, STEPS, STREET, TABLE, TGARDEN, TOMB, UDOOR, USTAIR, WALL, Y1, YG, YQ, YW,
  bankY,
} from './data'
import { groundH } from './terrain'

export type MatKey = 'lime' | 'plaster' | 'pave' | 'rock' | 'wood' | 'dark' | 'roof' | 'cloth' | 'glow' | 'gold' | 'clay'
export type Col =
  | { k: 'box'; p: [number, number, number]; h: [number, number, number]; rx?: number; ry?: number }
  | { k: 'cyl'; p: [number, number, number]; r: number; hh: number; rx?: number; rz?: number }

type Hole = { a: number; b: number; y0: number; y1: number }
export type Spot4 = [number, number, number, number]
export interface Box6 {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
}
export interface Flame {
  x: number
  y: number
  z: number
  /** 大小（公尺） */
  s: number
}
export interface LightSrc {
  x: number
  y: number
  z: number
  color: string
  i: number
  d: number
  /** 只在夜裡亮 */
  night?: boolean
}

export class Parts {
  g = new Map<MatKey, GB>()
  cols: Col[] = []
  /** 臥榻上的座位（給 NPC）：x, y（坐面）, z, 朝向 */
  seats: Spot4[] = []
  /** 橄欖樹：x, y, z, 大小 */
  olives: Spot4[] = []
  /** 園子裡的小樹叢：x, y, z, 大小 */
  shrubs: Spot4[] = []
  /** 陶罐：x, y, z, 大小 */
  jars: Spot4[] = []
  /** 火焰（油燈、火把、炭火、營火） */
  flames: Flame[] = []
  /** 點光源 */
  lights: LightSrc[] = []
  /** 遠處的燈火（聖殿、城裡、橄欖山的營火）：只是亮點 */
  sparks: [number, number, number, number][] = []
  /** 細麻布、手巾 */
  linens: { x: number; y: number; z: number; w: number; d: number; ry: number; roll?: boolean }[] = []
  /** 無酵餅、杯 */
  breads: Spot4[] = []
  cups: Spot4[] = []
  get(k: MatKey) {
    let b = this.g.get(k)
    if (!b) this.g.set(k, (b = new GB()))
    return b
  }
  /** 軸對齊方塊（x0..x1, y0..y1, z0..z1），同時加碰撞 */
  B(k: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string | THREE.Color, collide = true) {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return
    this.get(k).box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color)
    if (collide) this.col(x0, x1, y0, y1, z0, z1)
  }
  col(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.cols.push({ k: 'box', p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] })
  }
  /** 繞 y 旋轉的方塊（中心 cx, cz；底 y0） */
  R(k: MatKey, cx: number, y0: number, cz: number, w: number, h: number, d: number, color: string | THREE.Color, ry: number, collide = true) {
    this.get(k).box(cx, y0, cz, w, h, d, color, ry)
    if (collide) this.cols.push({ k: 'box', p: [cx, y0 + h / 2, cz], h: [w / 2, h / 2, d / 2], ry })
  }
  cyl(k: MatKey, cx: number, y0: number, cz: number, r: number, h: number, color: string | THREE.Color, seg = 10, collide = true, r2 = r) {
    this.get(k).cyl(cx, y0, cz, r, h, color, seg, r2)
    if (collide) this.cols.push({ k: 'cyl', p: [cx, y0 + h / 2, cz], r: Math.max(r, r2), hh: h / 2 })
  }
  /** 看不見的牆 */
  wall(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.col(x0, x1, y0, y1, z0, z1)
  }
  /** 實心方塊減去空洞（空洞也是軸對齊方塊）：切成不重疊的方塊，畫面與碰撞一致 */
  solid(k: MatKey, b: Box6, voids: Box6[], color: () => string, collide = true) {
    const hit = voids.find((v) => v.x0 < b.x1 && v.x1 > b.x0 && v.y0 < b.y1 && v.y1 > b.y0 && v.z0 < b.z1 && v.z1 > b.z0)
    if (!hit) {
      this.B(k, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, color(), collide)
      return
    }
    const rest = voids.filter((v) => v !== hit)
    const cx0 = Math.max(b.x0, hit.x0)
    const cx1 = Math.min(b.x1, hit.x1)
    const cy0 = Math.max(b.y0, hit.y0)
    const cy1 = Math.min(b.y1, hit.y1)
    const pieces: Box6[] = [
      { ...b, x1: cx0 },
      { ...b, x0: cx1 },
      { ...b, x0: cx0, x1: cx1, y1: cy0 },
      { ...b, x0: cx0, x1: cx1, y0: cy1 },
      { ...b, x0: cx0, x1: cx1, y0: cy0, y1: cy1, z1: Math.max(b.z0, hit.z0) },
      { ...b, x0: cx0, x1: cx1, y0: cy0, y1: cy1, z0: Math.min(b.z1, hit.z1) },
    ]
    for (const q of pieces) if (q.x1 - q.x0 > 1e-3 && q.y1 - q.y0 > 1e-3 && q.z1 - q.z0 > 1e-3) this.solid(k, q, rest, color, collide)
  }
}

let seedS = 1
const rr = () => ((seedS = (seedS * 1664525 + 1013904223) >>> 0) / 4294967296)
const pick = (a: string[]) => a[Math.floor(rr() * a.length)]
/** 耶路撒冷石灰岩（米黃、帶一點粉紅） */
const LIME = ['#e9dfc8', '#e0d3b8', '#efe6d2', '#d9cbb0', '#e6d8bf']
const lime = () => pick(LIME)
const PLAST = ['#efe7d8', '#e8dfcd', '#f4ede0', '#e2d7c3']
const plast = () => pick(PLAST)
const ROCKC = ['#d8ccb2', '#cfc1a4', '#ddd2ba', '#c8b99c']
const rock = () => pick(ROCKC)

/** 沿 x 方向的牆（中心 z = zc、厚 t），可開洞 */
function wallX(p: Parts, k: MatKey, x0: number, x1: number, zc: number, t: number, y0: number, h: number, holes: Hole[], color: () => string, collide = true) {
  const hs = holes.filter((q) => q.b > x0 && q.a < x1).sort((a, b) => a.a - b.a)
  let x = x0
  const z0 = zc - t / 2
  const z1 = zc + t / 2
  for (const q of hs) {
    p.B(k, x, q.a, y0, y0 + h, z0, z1, color(), collide)
    if (q.y0 > y0 + 0.01) p.B(k, q.a, q.b, y0, q.y0, z0, z1, color(), collide)
    if (q.y1 < y0 + h - 0.01) p.B(k, q.a, q.b, q.y1, y0 + h, z0, z1, color(), collide)
    x = q.b
  }
  p.B(k, x, x1, y0, y0 + h, z0, z1, color(), collide)
}
/** 沿 z 方向的牆（中心 x = xc） */
function wallZ(p: Parts, k: MatKey, z0: number, z1: number, xc: number, t: number, y0: number, h: number, holes: Hole[], color: () => string, collide = true) {
  const hs = holes.filter((q) => q.b > z0 && q.a < z1).sort((a, b) => a.a - b.a)
  let z = z0
  const x0 = xc - t / 2
  const x1 = xc + t / 2
  for (const q of hs) {
    p.B(k, x0, x1, y0, y0 + h, z, q.a, color(), collide)
    if (q.y0 > y0 + 0.01) p.B(k, x0, x1, y0, q.y0, q.a, q.b, color(), collide)
    if (q.y1 < y0 + h - 0.01) p.B(k, x0, x1, q.y1, y0 + h, q.a, q.b, color(), collide)
    z = q.b
  }
  p.B(k, x0, x1, y0, y0 + h, z, z1, color(), collide)
}

/**
 * 台階：沿 dir 方向往上（'x+'：x 遞增），從 a0（最低一級的前緣）開始，n 級、每級 tread 深，最上一級的頂 = top。
 * 畫面是一級一級的石階（下面實心到 base）；碰撞是一個通過每級踏面中點的斜面（與踏面高差 ≤ 半級），
 * 再加上斜面底下的實心核（比踏面低一級以上，不會擋腳），從側面也走不進石階裡。
 */
export function stairs(p: Parts, k: MatKey, dir: 'x+' | 'x-' | 'z+' | 'z-', a0: number, w0: number, w1: number, y0: number, top: number, n: number, tread: number, base = y0 - 0.3, color = lime, core = true) {
  const rise = (top - y0) / n
  const sg = dir.endsWith('+') ? 1 : -1
  for (let i = 0; i < n; i++) {
    const s0 = sg > 0 ? a0 + i * tread : a0 - (i + 1) * tread
    const s1 = s0 + tread
    const yt = y0 + rise * (i + 1)
    const yc = core ? Math.max(base, yt - 2 * rise - 0.08) : base
    if (dir[0] === 'x') {
      if (core && yc > base + 0.01) p.B(k, s0, s1, base, yc, w0, w1, color(), true)
      p.B(k, s0, s1, yc, yt, w0, w1, color(), false)
    } else {
      if (core && yc > base + 0.01) p.B(k, w0, w1, base, yc, s0, s1, color(), true)
      p.B(k, w0, w1, yc, yt, s0, s1, color(), false)
    }
  }
  // 斜面：通過每級踏面的中點
  const aLow = a0 + sg * tread * 0.5
  const yLow = y0 + rise
  const aHigh = a0 + sg * tread * (n - 0.5)
  const yHigh = top
  // 往兩端各延伸半級，接上地面與平台
  const run = Math.abs(aHigh - aLow)
  const slope = Math.atan2(yHigh - yLow, run)
  const ext = tread * 0.5 / Math.cos(slope)
  const len = Math.hypot(run, yHigh - yLow) + ext * 2
  const ry = dir === 'x+' ? Math.PI / 2 : dir === 'x-' ? -Math.PI / 2 : dir === 'z+' ? 0 : Math.PI
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-slope, ry, 0, 'YXZ'))
  const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
  const th = 0.3
  const am = (aLow + aHigh) / 2
  const ym = (yLow + yHigh) / 2
  const wm = (w0 + w1) / 2
  const c = dir[0] === 'x' ? new THREE.Vector3(am, ym, wm) : new THREE.Vector3(wm, ym, am)
  c.addScaledVector(nrm, -th / 2)
  p.cols.push({ k: 'box', p: [c.x, c.y, c.z], h: [(w1 - w0) / 2, th / 2, len / 2], rx: -slope, ry })
  return rise
}

/** 一般的房子：實心的石塊＋平屋頂矮欄＋臨街的門與窗（有些窗透出燈光） */
function house(p: Parts, x0: number, x1: number, z0: number, z1: number, h: number, face: 'n' | 's' | null, collide = true, y0 = YW) {
  const c = rr() < 0.6 ? plast() : lime()
  const k: MatKey = c.startsWith('#e9') || LIME.includes(c) ? 'lime' : 'plaster'
  p.B(k, x0, x1, y0 - 0.6, y0 + h, z0, z1, c, collide)
  // 屋頂：泥土平頂（略低於矮欄）與矮欄
  p.B('roof', x0 + 0.3, x1 - 0.3, y0 + h, y0 + h + 0.06, z0 + 0.3, z1 - 0.3, '#b8a88e', collide)
  for (const [a0, a1, b0, b1] of [
    [x0, x1, z0, z0 + 0.3],
    [x0, x1, z1 - 0.3, z1],
    [x0, x0 + 0.3, z0, z1],
    [x1 - 0.3, x1, z0, z1],
  ])
    p.B(k, a0, a1, y0 + h, y0 + h + 0.7, b0, b1, c, collide)
  if (!face) return
  const zf = face === 's' ? z1 : z0
  const out = face === 's' ? 1 : -1
  const w = x1 - x0
  // 門（木門板，貼在牆面上 4 cm；門檻石）
  const dx = x0 + w * (0.3 + rr() * 0.4)
  p.B('wood', dx - 0.55, dx + 0.55, y0, y0 + 2.1, Math.min(zf, zf + out * 0.04), Math.max(zf, zf + out * 0.04), '#5a4230', false)
  p.B('lime', dx - 0.75, dx + 0.75, y0 + 2.1, y0 + 2.4, Math.min(zf, zf + out * 0.08), Math.max(zf, zf + out * 0.08), lime(), false)
  // 窗：上層小窗；一部分透出油燈的光
  const nw = Math.max(1, Math.floor(w / 3.2))
  for (let i = 0; i < nw; i++) {
    const wx = x0 + (i + 0.5) * (w / nw)
    if (Math.abs(wx - dx) < 1.2 && h < 6) continue
    const lit = rr() < 0.4
    const wy = y0 + (h > 5.5 ? 3.6 : 2.8)
    const col = lit ? new THREE.Color('#ffb060').multiplyScalar(2.2 + rr() * 1.5) : new THREE.Color('#1a1612')
    p.get(lit ? 'glow' : 'dark').box(wx, wy, zf + out * 0.03, 0.5, 0.75, 0.04, col)
  }
}

/** 一排臨街的房子：把 [a, b] 切成 6–10 m 寬的幾間 */
function row(p: Parts, a: number, b: number, z0: number, z1: number, face: 'n' | 's' | null, hMin = 5, hMax = 8, collide = true) {
  let x = a
  while (x < b - 0.5) {
    let w = 6 + rr() * 4
    if (b - (x + w) < 4) w = b - x
    house(p, x, x + w, z0 + (rr() - 0.5) * 0.3 * (face === 'n' ? 1 : 0), z1 + (rr() - 0.5) * 0.3 * (face === 's' ? 1 : 0), hMin + rr() * (hMax - hMin), face, collide)
    x += w
  }
}

/* ---------------- 城牆與城門 ---------------- */
function cityWalls(p: Parts) {
  const { t, h } = WALL
  const top = YW + h
  const gate: Hole = { a: WALL.gate0, b: WALL.gate1, y0: YW - 10, y1: YW + WALL.gateH }
  // 東牆（城外的一面在汲淪谷坡上，牆腳往下延伸）
  wallZ(p, 'lime', WALL.north, WALL.south + t / 2, WALL.east, t, YW - 6, h + 6, [gate], lime)
  // 西牆
  wallZ(p, 'lime', WALL.north, WALL.south + t / 2, WALL.west, t, YW - 6, h + 6, [gate], lime)
  // 南牆
  wallX(p, 'lime', WALL.west - t / 2, WALL.east + t / 2, WALL.south, t, YW - 6, h + 6, [], lime)
  // 城垛
  for (const xc of [WALL.east, WALL.west])
    for (let z = WALL.north + 1; z < WALL.south - 1; z += 2.4) {
      if (z > WALL.gate0 - 7 && z < WALL.gate1 + 7) continue
      p.B('lime', xc - t / 2, xc + t / 2, top, top + 1.1, z, z + 1.2, lime())
    }
  for (let x = WALL.west + 2; x < WALL.east - 2; x += 2.4) p.B('lime', x, x + 1.2, top, top + 1.1, WALL.south - t / 2, WALL.south + t / 2, lime())
  // 城門樓：門兩側的方塔
  for (const xc of [WALL.east, WALL.west]) {
    for (const [z0, z1] of [
      [WALL.gate0 - 6.5, WALL.gate0],
      [WALL.gate1, WALL.gate1 + 6.5],
    ]) {
      p.B('lime', xc - 5, xc + 5, YW - 8, top + 3.5, z0, z1, lime())
      for (let i = 0; i < 4; i++) p.B('lime', xc - 5 + i * 2.8, xc - 5 + i * 2.8 + 1.4, top + 3.5, top + 4.6, z0, z0 + 1.2, lime())
      // 塔上的火把
      p.flames.push({ x: xc + (xc === WALL.east ? 5.2 : -5.2), y: YW + 4.2, z: z0 === WALL.gate1 ? z0 + 0.4 : z1 - 0.4, s: 0.55 })
    }
    // 門洞：兩側門框與門楣（拱）
    p.B('lime', xc - t / 2 - 0.3, xc + t / 2 + 0.3, YW + WALL.gateH, YW + WALL.gateH + 0.7, WALL.gate0, WALL.gate1, '#d9cbb0')
    // 打開的木門扇（貼著門洞的牆）
    p.B('wood', xc - t / 2, xc - t / 2 + 0.15, YW + PAVE, YW + WALL.gateH - 0.2, WALL.gate0, WALL.gate0 + 0.18, '#5a4230', false)
    p.B('wood', xc - t / 2, xc - t / 2 + 0.15, YW + PAVE, YW + WALL.gateH - 0.2, WALL.gate1 - 0.18, WALL.gate1, '#5a4230', false)
  }
  p.lights.push({ x: WALL.east + 6, y: YW + 4, z: STREET.zc, color: '#ff9a48', i: 7, d: 14, night: true })
  p.lights.push({ x: WALL.west - 6, y: YW + 4, z: STREET.zc, color: '#ff9a48', i: 5, d: 12, night: true })
}

/* ---------------- 上城：大街、房子、上房、大祭司的院子、希律王宮 ---------------- */
function upperCity(p: Parts) {
  seedS = 11
  // 大街的鋪石（穿過兩個城門）
  const sx0 = WALL.west - WALL.t / 2
  const sx1 = WALL.east + WALL.t / 2
  for (let x = sx0; x < sx1 - 0.01; x += 4) p.B('pave', x, Math.min(sx1, x + 4), YW - 0.2, YW + PAVE, STREET.z0, STREET.z1, pick(['#cfc3aa', '#c8bba0', '#d6cab2']))
  // 街中間的排水溝蓋
  p.get('pave').box((sx0 + sx1) / 2, YW + PAVE, STREET.zc, sx1 - sx0, 0.008, 0.5, '#b0a48c')
  // 北排
  const N0 = -34
  row(p, WALL.west + WALL.t / 2, PALACE.plaza.x0, PALACE.z1, STREET.z0, 's', 5, 7)
  row(p, PALACE.plaza.x1, PALACE.x1, PALACE.z1, STREET.z0, 's', 5, 7)
  row(p, PALACE.x1, HOUSE.x0 - 2, N0, STREET.z0, 's', 5.5, 8.5)
  // 上房兩側的鄰居
  house(p, HOUSE.x0 - 2, HOUSE.x0, N0, STREET.z0, 7.2, null)
  house(p, HOUSE.x1, HOUSE.x1 + 4.6, N0, HOUSE.z1, 6.8, 's')
  row(p, HOUSE.x1 + 4.6, WALL.east - WALL.t / 2, N0, STREET.z0, 's', 5, 8)
  // 南排（大祭司的院子除外）
  row(p, WALL.west + WALL.t / 2, CAIAPHAS.x0, STREET.z1, 20, 'n', 5, 8)
  row(p, CAIAPHAS.x1, WALL.east - WALL.t / 2, STREET.z1, 20, 'n', 5, 7)
  // 上房前的小院鋪石
  p.B('pave', HOUSE.x0, HOUSE.x1 + 4.6, YW - 0.2, YW + PAVE, HOUSE.z1, STREET.z0, '#d2c6ae')

  upperRoom(p)
  caiaphas(p)
  palace(p)

  // 城裡其餘的房子（走不到，只畫）：北邊一路到聖殿山、南邊到南牆
  seedS = 99
  for (let z = -46; z > WALL.north + 4; z -= 11 + rr() * 3) {
    let x = WALL.west + 3
    while (x < WALL.east - 3) {
      const w = 7 + rr() * 5
      if (!(z < -60 && x < PALACE.x1 && z > PALACE.z0 - 12)) house(p, x, Math.min(WALL.east - 3, x + w), z - 8, z, 4 + rr() * 5, rr() < 0.5 ? 's' : null, false)
      x += w + 1.6 + rr() * 2
    }
  }
  for (let z = 22; z < WALL.south - 3; z += 10 + rr() * 2) {
    let x = WALL.west + 3
    while (x < WALL.east - 3) {
      const w = 7 + rr() * 5
      house(p, x, Math.min(WALL.east - 3, x + w), z, z + 7.5, 4 + rr() * 4, 'n', false)
      x += w + 1.5 + rr() * 2
    }
  }
  // 城牆以東（走不到）：沿著東牆往北的下城屋頂
  for (let z = -70; z > -140; z -= 12) for (let x = WALL.east + 6; x < -40; x += 12 + rr() * 4) house(p, x, x + 7 + rr() * 3, z - 8, z, 3.5 + rr() * 3, null, false, groundH(x + 4, z - 4) - 0.2)
}

/** 上房：下層封閉（儲藏室），外梯上樓；樓上大廳裡有 U 形矮桌、三面的臥榻、油燈 */
function upperRoom(p: Parts) {
  const { x0, x1, z0, z1, wallT: t, h2 } = HOUSE
  const c = '#ece3d2'
  // 下層（實心）
  p.B('plaster', x0, x1, YW - 0.6, Y1, z0, z1, c)
  // 下層的門（關著）與窗
  p.B('wood', -114.5, -113.3, YW, YW + 2, z1, z1 + 0.04, '#5a4230', false)
  // 樓上的牆（開門、開窗）
  const win = (cc: number): Hole => ({ a: cc - 0.4, b: cc + 0.4, y0: Y1 + 1.25, y1: Y1 + 2.15 })
  const wc = () => c
  wallX(p, 'plaster', x0, x1, z1 - t / 2, t, Y1, h2, [{ a: UDOOR.x0, b: UDOOR.x1, y0: Y1 - 1, y1: Y1 + 2.15 }, win(-115.5), win(-111.5), win(-104.2)], wc)
  wallX(p, 'plaster', x0, x1, z0 + t / 2, t, Y1, h2, [win(-116), win(-111), win(-106)], wc)
  wallZ(p, 'plaster', z0 + t, z1 - t, x0 + t / 2, t, Y1, h2, [win(-24)], wc)
  wallZ(p, 'plaster', z0 + t, z1 - t, x1 - t / 2, t, Y1, h2, [win(-24)], wc)
  // 屋頂（梁＋泥土）與矮欄
  p.B('roof', x0, x1, Y1 + h2, Y1 + h2 + 0.32, z0, z1, '#c8b89c')
  for (const [a0, a1, b0, b1] of [
    [x0, x1, z0, z0 + 0.3],
    [x0, x1, z1 - 0.3, z1],
    [x0, x0 + 0.3, z0, z1],
    [x1 - 0.3, x1, z0, z1],
  ])
    p.B('plaster', a0, a1, Y1 + h2 + 0.32, Y1 + h2 + 0.95, b0, b1, c)
  // 室內的梁（屋頂底下，露出來）
  for (let x = x0 + 1.2; x < x1 - 0.6; x += 1.5) p.B('wood', x - 0.11, x + 0.11, Y1 + h2 - 0.24, Y1 + h2, z0 + t, z1 - t, '#6a4c34', false)
  // 門楣、窗台
  p.B('lime', UDOOR.x0 - 0.2, UDOOR.x1 + 0.2, Y1 + 2.15, Y1 + 2.4, z1 - 0.02, z1 + 0.06, '#e0d3b8', false)

  // ---- 外梯：沿前牆外面，從東往西上 ----
  const sz0 = USTAIR.z0
  const sz1 = USTAIR.z1
  const n = USTAIR.n
  const tread = (USTAIR.xBot - USTAIR.xTop) / n
  const rise = stairs(p, 'lime', 'x-', USTAIR.xBot, sz0, sz1, YW + PAVE, Y1, n, tread, YW - 0.3, () => '#ddd0b6')
  // 平台（到門口）
  p.B('lime', USTAIR.landX0, USTAIR.xTop, YW - 0.3, Y1, sz0, sz1, '#ddd0b6')
  // 外側的矮欄：每一級一段，平台一段
  for (let i = 0; i < n; i++) {
    const s1 = USTAIR.xBot - i * tread
    const s0 = s1 - tread
    const yt = YW + PAVE + rise * (i + 1)
    if (i < 3) continue
    p.B('plaster', s0, s1, yt, yt + 0.85, sz1 - 0.2, sz1, c)
  }
  p.B('plaster', USTAIR.landX0, USTAIR.xTop, Y1, Y1 + 0.85, sz1 - 0.2, sz1, c)
  p.B('plaster', USTAIR.landX0 - 0.2, USTAIR.landX0, Y1, Y1 + 0.85, sz0, sz1, c)
  // 平台下的拱洞（畫面：暗色的凹面）
  p.get('dark').box(-107.6, YW + PAVE, sz1 + 0.01, 1.6, 1.9, 0.02, '#2a241e')
  // 門口的燈
  p.flames.push({ x: UDOOR.x1 + 0.35, y: Y1 + 1.9, z: z1 + 0.18, s: 0.22 })

  // ---- 樓上大廳 ----
  const ix0 = x0 + t
  const ix1 = x1 - t
  const iz0 = z0 + t
  const iz1 = z1 - t
  // 地上的蓆子與地毯（貼地 2 cm）
  p.B('cloth', -116.6, -105.4, Y1, Y1 + 0.02, -30, -21.6, '#8a5a3c', false)
  p.B('cloth', -118.8, -117.2, Y1, Y1 + 0.02, -29.6, -19.6, '#b8a27c', false)
  // U 形矮桌（木）：中間那段在北，兩臂往南
  const { cx, cz, top, couch } = TABLE
  const tb: [number, number, number, number][] = [
    [cx - 3.4, cx + 3.4, cz - 1.8, cz - 1.0],
    [cx - 3.4, cx - 2.6, cz - 1.0, cz + 3.2],
    [cx + 2.6, cx + 3.4, cz - 1.0, cz + 3.2],
  ]
  for (const [a0, a1, b0, b1] of tb) {
    p.B('wood', a0, a1, Y1 + top - 0.07, Y1 + top, b0, b1, '#7a5638', false)
    // 桌腳（畫面）；碰撞用整個桌子的體積（桌下的空間走不進去）
    for (const [lx, lz] of [
      [a0 + 0.12, b0 + 0.12],
      [a1 - 0.12, b0 + 0.12],
      [a0 + 0.12, b1 - 0.12],
      [a1 - 0.12, b1 - 0.12],
    ])
      p.B('wood', lx - 0.06, lx + 0.06, Y1, Y1 + top - 0.07, lz - 0.06, lz + 0.06, '#5e4230', false)
    p.col(a0, a1, Y1, Y1 + top, b0, b1)
  }
  // 臥榻（三面，外側）：木架＋墊子
  const cc: [number, number, number, number][] = [
    [cx - 4.8, cx + 4.8, cz - 3.2, cz - 1.95],
    [cx - 4.8, cx - 3.55, cz - 1.95, cz + 3.6],
    [cx + 3.55, cx + 4.8, cz - 1.95, cz + 3.6],
  ]
  for (const [a0, a1, b0, b1] of cc) {
    p.B('wood', a0, a1, Y1, Y1 + couch - 0.1, b0, b1, '#6a4a32')
    p.B('cloth', a0 + 0.04, a1 - 0.04, Y1 + couch - 0.1, Y1 + couch, b0 + 0.04, b1 - 0.04, pick(['#9c6a48', '#7d4a3a', '#a88a5c']))
  }
  // 墊子上的靠枕（畫面）
  for (let i = 0; i < 7; i++) p.B('cloth', cx - 4.3 + i * 1.43 - 0.25, cx - 4.3 + i * 1.43 + 0.25, Y1 + couch, Y1 + couch + 0.16, cz - 3.18, cz - 2.95, '#c8a878', false)
  // 座位：北面 7 人，西臂 3 人，東臂 3 人（面向桌子）
  for (let i = 0; i < 7; i++) p.seats.push([cx - 4.0 + i * (8 / 6), Y1 + couch, cz - 2.55, 0])
  for (let i = 0; i < 3; i++) p.seats.push([cx - 4.15, Y1 + couch, cz - 0.6 + i * 1.65, Math.PI / 2])
  for (let i = 0; i < 3; i++) p.seats.push([cx + 4.15, Y1 + couch, cz - 0.6 + i * 1.65, -Math.PI / 2])
  // 桌上的東西：無酵餅、杯、苦菜碗、酒壺、油燈
  const ty = Y1 + top
  for (let i = 0; i < 6; i++) p.breads.push([cx - 2.8 + i * 1.12, ty, cz - 1.45 + (i % 2) * 0.12, 1])
  p.breads.push([cx - 3.0, ty, cz + 1.2, 1], [cx + 3.0, ty, cz + 0.4, 1], [cx + 3.0, ty, cz + 2.0, 0.9])
  for (let i = 0; i < 5; i++) p.cups.push([cx - 2.4 + i * 1.2, ty, cz - 1.18, 1])
  p.cups.push([cx, ty, cz - 1.55, 1.25]) // 祝謝的杯（可 14:23）
  p.cups.push([cx - 3.0, ty, cz + 2.3, 1], [cx + 3.0, ty, cz - 0.3, 1])
  p.get('clay').cyl(cx - 1.0, ty, cz - 1.35, 0.17, 0.08, '#a86a48', 10, 0.2)
  p.get('cloth').dome(cx - 1.0, ty + 0.06, cz - 1.35, 0.13, '#5f7a3c', 8, 3, 0.4) // 苦菜
  p.get('clay').cyl(cx + 1.1, ty, cz - 1.35, 0.16, 0.08, '#a86a48', 10, 0.19)
  p.get('cloth').dome(cx + 1.1, ty + 0.06, cz - 1.35, 0.12, '#6a4030', 8, 3, 0.4)
  p.jars.push([cx + 0.55, ty, cz - 1.5, 0.55])
  // 油燈（桌上三盞、牆邊燈臺三盞）
  for (const [lx, lz] of [
    [cx - 1.6, cz - 1.4],
    [cx + 1.7, cz - 1.4],
    [cx - 3.0, cz + 0.4],
    [cx + 3.0, cz + 1.2],
  ]) {
    p.get('clay').cyl(lx, ty, lz, 0.06, 0.035, '#b07a50', 8, 0.045)
    p.flames.push({ x: lx + 0.05, y: ty + 0.05, z: lz, s: 0.1 })
  }
  for (const [lx, lz] of [
    [ix0 + 0.4, iz0 + 0.4],
    [ix1 - 0.4, iz0 + 0.4],
    [ix0 + 0.4, iz1 - 0.4],
    [ix1 - 2.4, iz1 - 0.4],
  ]) {
    p.cyl('wood', lx, Y1, lz, 0.05, 1.35, '#5e4230', 6)
    p.cyl('wood', lx, Y1, lz, 0.22, 0.05, '#5e4230', 8)
    p.get('clay').cyl(lx, Y1 + 1.35, lz, 0.08, 0.05, '#b07a50', 8, 0.06)
    p.flames.push({ x: lx + 0.06, y: Y1 + 1.42, z: lz, s: 0.12 })
  }
  // 洗腳的盆、水罐、手巾（約 13:4–5）
  p.cyl('clay', -105.6, Y1, -19.3, 0.42, 0.22, '#9a6a48', 14, true, 0.5)
  p.get('clay').cyl(-105.6, Y1 + 0.2, -19.3, 0.44, 0.012, '#5a6e78', 14) // 水面
  p.jars.push([-104.6, Y1, -18.6, 0.95])
  p.linens.push({ x: -105.0, y: Y1 + 0.01, z: -19.95, w: 0.9, d: 0.32, ry: 0.4 })
  // 石器：水缸（大石罐，約 2:6 的那種）
  p.cyl('lime', ix1 - 0.55, Y1, iz1 - 1.2, 0.3, 0.75, '#e6dcc8', 12, true, 0.34)
  p.cyl('lime', ix1 - 0.55, Y1, iz1 - 1.95, 0.3, 0.75, '#e2d6c0', 12, true, 0.34)
  // 點光源：桌子上方、門口
  p.lights.push({ x: cx, y: Y1 + 1.5, z: cz - 0.6, color: '#ffb468', i: 6, d: 10 })
  p.lights.push({ x: ix1 - 2.2, y: Y1 + 1.7, z: iz1 - 1.6, color: '#ffa458', i: 3, d: 8 })
}

/** 大祭司的院子：四面房間圍著鋪石的院子，中間生著炭火（約 18:18） */
function caiaphas(p: Parts) {
  const { x0, x1, z0, z1, gx } = CAIAPHAS
  const c = () => '#e6dcc8'
  // 北牆（臨街）與大門
  wallX(p, 'lime', x0, x1, z0 + 0.3, 0.6, YW - 0.6, 5.2, [{ a: gx - 1.3, b: gx + 1.3, y0: YW - 1, y1: YW + 3.2 }], c)
  p.B('lime', gx - 1.6, gx + 1.6, YW + 3.2, YW + 3.6, z0 - 0.1, z0 + 0.7, '#d9cbb0')
  p.B('wood', gx - 1.3, gx - 1.1, YW + PAVE, YW + 3.1, z0 + 0.6, z0 + 1.8, '#5a4230', true) // 開著的門扇
  // 三面的房間（實心，兩層）
  house(p, x0, x0 + 5, z0 + 0.6, z1, 7.5, null)
  house(p, x1 - 5, x1, z0 + 0.6, z1, 7.5, null)
  house(p, x0 + 5, x1 - 5, z1 - 6, z1, 7.8, 'n')
  // 院子鋪石
  p.B('pave', x0 + 5, x1 - 5, YW - 0.2, YW + PAVE, z0 + 0.6, z1 - 6, '#cbbfa6')
  // 廊下：靠南的房間前三根柱子與屋簷
  for (let i = 0; i < 4; i++) p.cyl('lime', x0 + 6.5 + i * 3, YW + PAVE, z1 - 7.6, 0.22, 3.2, '#e2d6c0', 10)
  p.B('wood', x0 + 5, x1 - 5, YW + 3.2, YW + 3.45, z1 - 8.2, z1 - 6, '#6a4c34')
  // 炭火：一圈石頭圍著
  const [fx, fz] = CAIAPHAS.fire
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    p.R('rock', fx + Math.cos(a) * 0.55, YW + PAVE, fz + Math.sin(a) * 0.55, 0.28, 0.2, 0.22, '#7a7064', a)
  }
  p.get('dark').cyl(fx, YW + PAVE, fz, 0.42, 0.08, '#2a1a12', 10)
  p.flames.push({ x: fx, y: YW + 0.12, z: fz, s: 0.55 })
  p.lights.push({ x: fx, y: YW + 1.1, z: fz, color: '#ff8a3a', i: 9, d: 11 })
  // 石凳
  p.B('lime', fx - 3.2, fx - 2.4, YW + PAVE, YW + 0.45, fz - 1.2, fz + 1.2, '#ddd0b6')
  p.B('lime', fx + 2.4, fx + 3.2, YW + PAVE, YW + 0.45, fz - 1.2, fz + 1.2, '#ddd0b6')
  // 院子角落的水缸
  p.jars.push([x0 + 5.6, YW + PAVE, z0 + 1.4, 1.1], [x0 + 6.3, YW + PAVE, z0 + 1.3, 0.9])
}

/** 希律王宮（彼拉多的衙門）：高牆、三座塔、宮前鋪華石的廣場與審判台 */
function palace(p: Parts) {
  const { x0, x1, z0, z1, plaza } = PALACE
  const top = YW + 11
  // 宮牆（實心，走不進去）
  p.B('lime', x0, x1, YW - 0.6, top, z0, z1, '#e4d8c0')
  for (let x = x0 + 0.5; x < x1 - 0.5; x += 2.2) p.B('lime', x, x + 1.1, top, top + 1.1, z1 - 1.1, z1, lime())
  // 正面的門（關著，有守衛）與壁柱
  p.B('wood', -174.2, -170.8, YW + PAVE, YW + 4.6, z1, z1 + 0.06, '#4a3424', false)
  p.B('lime', -175, -170, YW + 4.6, YW + 5.4, z1, z1 + 0.35, '#d9cbb0')
  for (let x = plaza.x0 + 1.5; x < plaza.x1 - 1; x += 3.2) if (Math.abs(x - -172.5) > 3) p.B('lime', x - 0.35, x + 0.35, YW + PAVE, top - 0.6, z1, z1 + 0.35, '#e9dfc8')
  // 三座塔（約瑟夫：希皮庫斯、法撒勒、米利暗；這裡縮小）
  for (const [cx, cz, s, h] of [
    [-193, -60, 10, 30],
    [-178, -56, 12, 35],
    [-162, -60, 9, 26],
  ] as const) {
    p.B('lime', cx - s / 2, cx + s / 2, YW - 0.6, YW + h, cz - s / 2, cz + s / 2, '#ddd0b4')
    for (let i = 0; i < 4; i++) for (const side of [0, 1, 2, 3]) {
      const a = cx - s / 2 + 0.3 + i * (s / 4)
      if (side === 0) p.B('lime', a, a + s / 8, YW + h, YW + h + 1.3, cz - s / 2, cz - s / 2 + 0.8, '#ddd0b4')
      if (side === 1) p.B('lime', a, a + s / 8, YW + h, YW + h + 1.3, cz + s / 2 - 0.8, cz + s / 2, '#ddd0b4')
    }
    // 塔上的窗（亮著）
    for (let k = 0; k < 3; k++) p.get('glow').box(cx, YW + h - 4 - k * 5, cz + s / 2 + 0.03, 0.6, 1.1, 0.04, new THREE.Color('#ffaa58').multiplyScalar(2.5))
  }
  // 鋪華石處（Lithostrotos）：大塊的鋪石
  for (let x = plaza.x0; x < plaza.x1 - 0.01; x += 2.6)
    for (let z = plaza.z0; z < plaza.z1 - 0.01; z += 2.25) p.B('pave', x, Math.min(plaza.x1, x + 2.6), YW - 0.2, YW + PAVE, z, Math.min(plaza.z1, z + 2.25), pick(['#d6cab0', '#cdbfa2', '#dcd0b8', '#c4b698']))
  // 審判台（bema）：石台、前面六級台階、上面的椅子
  p.B('lime', BEMA.x0, BEMA.x1, YW, YW + PAVE + BEMA.h, BEMA.z0, BEMA.z1, '#e6dac2')
  stairs(p, 'lime', 'z-', BEMA.z1 + 6 * 0.42, (BEMA.x0 + BEMA.x1) / 2 - 2, (BEMA.x0 + BEMA.x1) / 2 + 2, YW + PAVE, YW + PAVE + BEMA.h, 6, 0.42, YW - 0.1, () => '#e0d4bc')
  const bc = (BEMA.x0 + BEMA.x1) / 2
  p.B('wood', bc - 0.6, bc + 0.6, YW + PAVE + BEMA.h, YW + PAVE + BEMA.h + 0.48, -21.2, -20.2, '#6a4c34')
  p.B('wood', bc - 0.6, bc + 0.6, YW + PAVE + BEMA.h + 0.48, YW + PAVE + BEMA.h + 1.1, -21.2, -21.05, '#6a4c34')
  // 宮門前的火盆
  for (const x of [-176.2, -168.8]) {
    p.cyl('dark', x, YW + PAVE, z1 + 1.2, 0.08, 1.3, '#3a3028', 6)
    p.cyl('dark', x, YW + PAVE + 1.3, z1 + 1.2, 0.32, 0.22, '#4a3a2c', 10, true, 0.4)
    p.flames.push({ x, y: YW + PAVE + 1.5, z: z1 + 1.2, s: 0.6 })
  }
  p.lights.push({ x: -172.5, y: YW + 2.4, z: z1 + 2.5, color: '#ff9244', i: 7, d: 14, night: true })
}

/* ---------------- 汲淪谷：古台階路、石橋、押沙龍柱、羊圈 ---------------- */
function kidron(p: Parts) {
  seedS = 21
  // 古台階路
  const n = STEPS.n
  const tread = (STEPS.x1 - STEPS.x0) / n
  const yBot = bankY(STEPS.x1)
  const rise = (YW - yBot) / n
  for (let i = 0; i < n; i++) {
    const a = STEPS.x0 + i * tread
    const yt = YW - rise * (i + 1)
    const col = pick(['#cfc2a6', '#c5b79a', '#d6caae', '#bfb194'])
    p.B('pave', a, a + tread, yt - 0.8, yt, STEPS.z0, STEPS.z1, col, false)
  }
  // 斜面碰撞（通過踏面中點）
  {
    const aLow = STEPS.x0 + tread * 0.5
    const yLow = YW - rise
    const aHigh = STEPS.x1 - tread * 0.5
    const yHigh = yBot
    const run = aHigh - aLow
    const slope = Math.atan2(yLow - yHigh, run)
    const len = Math.hypot(run, yLow - yHigh) + tread / Math.cos(slope)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-slope, -Math.PI / 2, 0, 'YXZ'))
    const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    const th = 0.4
    const c = new THREE.Vector3((aLow + aHigh) / 2, (yLow + yHigh) / 2, (STEPS.z0 + STEPS.z1) / 2).addScaledVector(nrm, -th / 2)
    p.cols.push({ k: 'box', p: [c.x, c.y, c.z], h: [(STEPS.z1 - STEPS.z0) / 2, th / 2, len / 2], rx: -slope, ry: -Math.PI / 2 })
  }
  // 兩側的矮牆（每 1.2 m 一段，跟著台階往下）
  for (let a = STEPS.x0; a < STEPS.x1 - 0.01; a += 1.2) {
    const b = Math.min(STEPS.x1, a + 1.2)
    const t = bankY(a) + 0.85
    const bot = bankY(b) - 1.3
    for (const [z0, z1] of [
      [STEPS.z0 - 0.5, STEPS.z0],
      [STEPS.z1, STEPS.z1 + 0.5],
    ])
      p.B('lime', a, b, bot, t, z0, z1, lime())
  }

  // 石橋
  const { x0, x1, z0, z1, top } = BRIDGE
  p.B('lime', x0, x1, top - 0.55, top, z0, z1, '#d6c9ae')
  for (const x of [-2.6, 2.6]) p.B('lime', x - 0.7, x + 0.7, -1.2, top - 0.55, z0 + 0.2, z1 - 0.2, '#cdbfa2')
  for (const [a, b] of [
    [z0, z0 + 0.35],
    [z1 - 0.35, z1],
  ])
    p.B('lime', x0 + 0.5, x1 - 0.5, top, top + 0.5, a, b, '#d9cbb0')

  // 押沙龍柱：方座（半露柱）、方形頂層、圓鼓、內凹的尖頂
  const { x, z, base: s } = ABSALOM
  const gy = groundH(x, z) - 0.6
  p.B('lime', x - s / 2, x + s / 2, gy, gy + 7.4, z - s / 2, z + s / 2, '#d8caae')
  for (let i = 0; i < 4; i++) {
    const o = -s / 2 + 0.9 + i * ((s - 1.8) / 3)
    for (const [px, pz] of [
      [x + o, z + s / 2],
      [x + o, z - s / 2],
      [x + s / 2, z + o],
      [x - s / 2, z + o],
    ])
      p.cyl('lime', px, gy + 0.6, pz, 0.28, 6.0, '#e2d6bc', 8)
  }
  p.B('lime', x - s / 2 - 0.25, x + s / 2 + 0.25, gy + 6.6, gy + 7.4, z - s / 2 - 0.25, z + s / 2 + 0.25, '#e0d2b6')
  p.B('lime', x - s / 2 + 0.3, x + s / 2 - 0.3, gy + 7.4, gy + 9.6, z - s / 2 + 0.3, z + s / 2 - 0.3, '#d8caae')
  p.cyl('lime', x, gy + 9.6, z, 2.4, 1.8, '#dccfb4', 16)
  p.cyl('lime', x, gy + 11.4, z, 2.0, 0.4, '#e2d6bc', 16, true, 2.2)
  // 內凹的尖頂（分段的圓錐）
  let r = 2.0
  let y = gy + 11.8
  for (let i = 0; i < 6; i++) {
    const r2 = r * (0.62 - i * 0.02)
    p.cyl('lime', x, y, z, r, 1.0, '#d6c8ac', 14, false, r2)
    y += 1.0
    r = r2
  }
  p.cyl('lime', x, y, z, 0.35, 0.8, '#d6c8ac', 8, false, 0.1)

  // 羊圈（東岸）：石牆圍起來，逾越節前後趕羊進城的人
  const fx0 = 14
  const fx1 = 26
  const fz0 = 20
  const fz1 = 32
  const seg = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az)
    const k = Math.ceil(L / 1.5)
    for (let i = 0; i < k; i++) {
      const t0 = i / k
      const t1 = (i + 1) / k
      const xa = ax + (bx - ax) * t0
      const xb = ax + (bx - ax) * t1
      const za = az + (bz - az) * t0
      const zb = az + (bz - az) * t1
      const g = Math.min(groundH(xa, za), groundH(xb, zb))
      const gt = Math.max(groundH(xa, za), groundH(xb, zb))
      p.B('rock', Math.min(xa, xb) - 0.25, Math.max(xa, xb) + 0.25, g - 0.4, gt + 1.05, Math.min(za, zb) - 0.25, Math.max(za, zb) + 0.25, rock())
    }
  }
  seg(fx0, fz0, fx1, fz0)
  seg(fx1, fz0, fx1, fz1)
  seg(fx0, fz1, fx1, fz1)
  seg(fx0, fz0, fx0, 24.6)
  seg(fx0, 27.4, fx0, fz1)

  // 汲淪谷兩岸鑿在岩坡上的墓（畫面：暗色的墓口）
  for (const [tx, tz] of [
    [22, -60],
    [26, -54],
    [-16, 30],
    [-22, 40],
    [30, 40],
  ]) {
    const gyy = groundH(tx, tz)
    p.B('rock', tx - 2.2, tx + 2.2, gyy - 0.8, gyy + 2.6, tz - 1.4, tz + 1.4, rock())
    p.get('dark').box(tx + (tx > 0 ? -2.22 : 2.22), gyy + 0.1, tz, 0.04, 1.1, 0.8, '#1c1814')
  }
}

/* ---------------- 客西馬尼：石牆、橄欖樹、油醡洞、禱告的大石頭 ---------------- */
function gethsemane(p: Parts) {
  seedS = 31
  const { x0, x1, z0, z1, gate0, gate1 } = GARDEN
  const H = 0.95
  const wallSeg = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az)
    const k = Math.max(1, Math.ceil(L / 2))
    for (let i = 0; i < k; i++) {
      const xa = ax + ((bx - ax) * i) / k
      const xb = ax + ((bx - ax) * (i + 1)) / k
      const za = az + ((bz - az) * i) / k
      const zb = az + ((bz - az) * (i + 1)) / k
      const g = Math.min(groundH(xa, za), groundH(xb, zb))
      p.B('rock', Math.min(xa, xb) - 0.28, Math.max(xa, xb) + 0.28, g - 0.4, g + H, Math.min(za, zb) - 0.28, Math.max(za, zb) + 0.28, rock())
    }
  }
  wallSeg(x0, z0, x0, gate0)
  wallSeg(x0, gate1, x0, z1)
  wallSeg(x0, z0, CAVE.x0, z0)
  wallSeg(x0, z1, x1, z1)
  wallSeg(x1, z1, x1, CAVE.z1)
  wallSeg(CAVE.x0, z0, CAVE.x0, CAVE.z0)
  // 門柱
  for (const z of [gate0 - 0.3, gate1 + 0.3]) p.B('rock', x0 - 0.4, x0 + 0.4, YG - 0.3, YG + 1.6, z - 0.4, z + 0.4, '#c9bba0')

  // 油醡洞（岩塊減去洞）
  const v = CAVE.void
  p.solid('rock', { x0: CAVE.x0, x1: CAVE.x1, y0: YG - 0.6, y1: CAVE.top, z0: CAVE.z0, z1: CAVE.z1 }, [{ x0: v.x0 - 0.1, x1: v.x1, y0: YG, y1: YG + v.h, z0: v.z0, z1: v.z1 }], rock)
  // 洞頂上起伏的岩石（只在頭頂以上）
  for (let i = 0; i < 8; i++) p.get('rock').dome(CAVE.x0 + 2 + rr() * 11, CAVE.top - 0.4, CAVE.z0 + 2 + rr() * 16, 1.6 + rr() * 1.6, rock(), 8, 3, 0.55)
  // 壓碎槽（圓石槽）與立著的石輪
  const bx = 86
  const bz = -22
  p.cyl('rock', bx, YG, bz, 1.0, 0.68, '#cfc3a8', 16)
  p.get('rock').cyl(bx, YG + 0.68, bz, 0.8, 0.01, '#8a7a5e', 16)
  p.B('wood', bx - 0.06, bx + 0.06, YG + 0.68, YG + 2.0, bz - 0.06, bz + 0.06, '#5e4230', true) // 中軸
  p.B('wood', bx, bx + 1.5, YG + 1.24, YG + 1.36, bz - 0.05, bz + 0.05, '#5e4230', true) // 橫軸（穿過石輪）
  p.cols.push({ k: 'cyl', p: [bx + 0.45, YG + 0.68 + 0.62, bz], r: 0.62, hh: 0.17, rz: Math.PI / 2 })
  // 壓油的木梁：一頭插在岩壁的洞裡，下面是壓油石，另一頭吊著石塊
  p.B('wood', 82.6, v.x1, YG + 1.95, YG + 2.25, -19.3, -18.95, '#5e4230')
  p.cyl('rock', 88.4, YG, -19.15, 0.62, 0.36, '#cfc3a8', 14)
  for (let i = 0; i < 4; i++) p.cyl('wood', 88.4, YG + 0.36 + i * 0.16, -19.15, 0.38, 0.15, '#9a7a4a', 10, true) // 草編的籃子
  p.cyl('rock', 82.9, YG + 0.5, -19.12, 0.34, 0.6, '#bfb094', 10)
  p.B('wood', 82.88, 82.92, YG + 1.1, YG + 1.95, -19.14, -19.1, '#c8b898', false) // 繩子
  // 牆邊的油燈
  p.get('clay').cyl(v.x1 - 0.25, YG + 1.4, -24.5, 0.07, 0.04, '#b07a50', 8, 0.05)
  p.flames.push({ x: v.x1 - 0.3, y: YG + 1.46, z: -24.5, s: 0.13 })
  p.lights.push({ x: 87, y: YG + 1.9, z: -23, color: '#ffa858', i: 3.5, d: 8 })
  // 洞裡的陶罐（裝油）
  p.jars.push([v.x0 + 9.3, YG, v.z0 + 0.5, 1.2], [v.x0 + 8.6, YG, v.z0 + 0.4, 1.0], [v.x0 + 9.4, YG, v.z1 - 0.5, 1.1])

  // 禱告的大石頭
  p.R('rock', ROCK.x, YG - 0.2, ROCK.z, 2.4, 0.85, 1.6, '#c4b496', 0.25)
  p.R('rock', ROCK.x + 1.4, YG - 0.2, ROCK.z - 0.9, 1.1, 0.6, 1.0, '#b8a88a', 0.8)
  p.R('rock', ROCK.x - 1.3, YG - 0.2, ROCK.z - 0.7, 0.9, 0.5, 0.8, '#c0b092', -0.4)
  // 門徒坐的石頭（門內）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 1.6 + 0.5
    p.R('rock', 37 + Math.cos(a) * 2.6, YG - 0.1, 3 + Math.sin(a) * 2.2, 0.6, 0.52, 0.5, rock(), a)
  }

  // 橄欖樹：避開步道、大石頭、洞口、坐的地方
  seedS = 41
  const clear = (x: number, z: number) =>
    (z > -14.5 && z < -5.5 && x < 50) ||
    Math.hypot(x - ROCK.x, z - ROCK.z) < 5 ||
    (x > CAVE.x0 - 5 && z > CAVE.z0 - 2 && z < CAVE.z1 + 2) ||
    Math.hypot(x - 37, z - 3) < 4.5 ||
    Math.hypot(x - 47, z - 19 + 38) < 3.5 ||
    (x > 48 && x < ROCK.x && Math.abs(z - (-10 + ((x - 48) / (ROCK.x - 48)) * (ROCK.z + 10))) < 2.4)
  for (let gx = x0 + 3; gx < x1 - 2; gx += 6.2)
    for (let gz = z0 + 3; gz < z1 - 2; gz += 6.4) {
      const x = gx + (rr() - 0.5) * 3
      const z = gz + (rr() - 0.5) * 3
      if (clear(x, z)) continue
      const s = 0.9 + rr() * 0.45
      p.olives.push([x, YG, z, s])
      p.cols.push({ k: 'cyl', p: [x, YG + 0.75, z], r: 0.42 * s, hh: 0.9 })
    }
  // 園外山坡上的橄欖樹（走不到的地方不加碰撞）
  for (let i = 0; i < 160; i++) {
    const x = 96 + rr() * 220
    const z = -90 + rr() * 170
    if (rr() < 0.4 && x < 130) continue
    p.olives.push([x, groundH(x, z), z, 0.8 + rr() * 0.4])
  }
  for (let i = 0; i < 26; i++) {
    const x = 10 + rr() * 16
    const z = -60 + rr() * 100
    if (Math.abs(z + 10) < 5 || (z > 18 && z < 34) || Math.hypot(x - ABSALOM.x, z - ABSALOM.z) < 6 || Math.abs(x - 10) < 2.8) continue
    const s = 0.75 + rr() * 0.3
    p.olives.push([x, groundH(x, z), z, s])
    p.cols.push({ k: 'cyl', p: [x, groundH(x, z) + 0.75, z], r: 0.42 * s, hh: 0.9 })
  }

  // 橄欖山上朝聖者的帳棚與營火（逾越節時城裡住不下，很多人在城外搭棚；走不到，只畫）
  for (let i = 0; i < 70; i++) {
    const x = 110 + rr() * 200
    const z = -110 + rr() * 210
    const y = groundH(x, z)
    p.get('dark').gable(x, y, z, 3 + rr() * 2, 1.6, 2.6, pick(['#2a2420', '#3a3028', '#4a3e32']), rr() * 3)
    if (i % 2 === 0) {
      const fx = x + 3
      const fz = z + 1.5
      p.flames.push({ x: fx, y: groundH(fx, fz) + 0.05, z: fz, s: 0.6 + rr() * 0.3 })
    }
  }
}

/* ---------------- 各各他、園子、鑿在磐石裡的墳墓 ---------------- */
function golgotha(p: Parts) {
  seedS = 51
  // 三根空的木架（剪影）
  for (const dz of [-2.6, 0, 2.6]) {
    const x = GOLGOTHA.x + (dz === 0 ? -0.4 : 0.3)
    const z = GOLGOTHA.z + dz
    const gy = groundH(x, z) - 0.5
    const hgt = dz === 0 ? 4.4 : 3.9
    p.B('wood', x - 0.13, x + 0.13, gy, gy + hgt, z - 0.13, z + 0.13, '#4a3a2c')
    p.B('wood', x - 0.11, x + 0.11, gy + hgt - 0.9, gy + hgt - 0.68, z - 0.95, z + 0.95, '#4a3a2c')
  }
  // 採石場：鑿過的台階狀岩壁、切了一半的石塊
  for (let i = 0; i < 14; i++) {
    const x = -262 + rr() * 50
    const z = rr() < 0.5 ? -58 + rr() * 16 : 20 + rr() * 16
    const w = 2 + rr() * 5
    const d = 1.5 + rr() * 3
    const gy = groundH(x, z)
    if (x > -214) continue
    p.B('rock', x, x + w, gy - 0.6, gy + 0.6 + rr() * 2.4, z, z + d, rock())
  }
  for (const [x, z, ry] of [
    [-226, 10, 0.3],
    [-221, 14, 1.2],
    [-246, -30, 0.7],
  ] as const) p.R('rock', x, groundH(x, z) - 0.05, z, 1.6, 0.7, 0.8, '#ddd2ba', ry)
  // 岩丘四周的碎石塊（有碰撞）
  for (let i = 0; i < 18; i++) {
    const a = rr() * Math.PI * 2
    const d = GOLGOTHA.r + 0.5 + rr() * 2.5
    const x = GOLGOTHA.x + Math.cos(a) * d
    const z = GOLGOTHA.z + Math.sin(a) * d / 1.15
    if (z > -10.5 && z < 4 && x > -246) continue
    const s = 0.4 + rr() * 0.6
    p.R('rock', x, groundH(x, z) - 0.15, z, s * 1.4, s, s, rock(), rr() * 3)
  }

  // 鑿墓的岩壁：岩塊減去墓前小院、墓門、墓室
  const T = TOMB
  const voids: Box6[] = [
    { x0: T.court.x0, x1: T.court.x1 + 0.5, y0: YQ, y1: CLIFF.top + 1, z0: T.court.z0, z1: T.court.z1 },
    { x0: T.door.x0 - 0.05, x1: T.door.x1 + 0.05, y0: YQ, y1: YQ + T.door.h, z0: T.door.z0, z1: T.door.z1 },
    { x0: T.room.x0, x1: T.room.x1, y0: YQ, y1: YQ + T.room.h, z0: T.room.z0, z1: T.room.z1 },
  ]
  p.solid('rock', { x0: CLIFF.x0, x1: CLIFF.x1, y0: YQ - 3, y1: CLIFF.top, z0: CLIFF.z0, z1: CLIFF.z1 }, voids, rock)
  // 崖面上的鑿痕帶與崖頂的岩塊（頭頂以上）
  for (let i = 0; i < 10; i++) p.get('rock').dome(CLIFF.x0 + 3 + rr() * 14, CLIFF.top - 0.3, CLIFF.z0 + 3 + rr() * 50, 2 + rr() * 2.5, rock(), 8, 3, 0.4)
  // 墓室：靠西牆的停屍台、靠北牆的矮台（坐的地方）、南牆的三個壁龕（kokhim，畫面）
  const R = T.room
  p.B('rock', R.x0, R.x0 + 0.95, YQ, YQ + 0.62, R.z0, R.z1, '#d6cab0')
  p.B('rock', R.x0 + 0.95, R.x1 - 0.3, YQ, YQ + 0.45, R.z0, R.z0 + 0.7, '#d2c6aa')
  for (let i = 0; i < 3; i++) p.get('dark').box(R.x0 + 1.0 + i * 0.95, YQ + 0.75, R.z1 - 0.012, 0.5, 0.62, 0.02, '#2a241c')
  // 細麻布（攤著）與裹頭巾（另在一處捲著；約 20:7）
  p.linens.push({ x: R.x0 + 0.48, y: YQ + 0.62, z: (R.z0 + R.z1) / 2 + 0.25, w: 0.62, d: 1.75, ry: 0 })
  p.linens.push({ x: R.x0 + 0.5, y: YQ + 0.62, z: R.z0 + 0.45, w: 0.28, d: 0.36, ry: 0.5, roll: true })
  // 墓門：門檻石
  p.B('rock', T.door.x0 - 0.05, T.door.x1 + 0.05, YQ, YQ + 0.04, T.door.z0, T.door.z1, '#c8ba9e', false)
  // 滾石的軌道（淺槽）與滾石（已經滾開，在門南邊）
  p.B('dark', T.court.x0, T.court.x0 + 0.55, YQ, YQ + 0.012, T.door.z0 - 0.6, T.stone.z + 1.2, '#6a6050', false)
  const sx = T.court.x0 + 0.03 + T.stone.t / 2
  const st = T.stone
  // 圓盤：用很多片的圓柱，軸沿 x
  {
    const g = p.get('rock')
    const seg = 20
    const v0 = g.vertCount
    void v0
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2
      const a1 = ((i + 1) / seg) * Math.PI * 2
      const P = (a: number, side: number) => [sx + side * st.t / 2, YQ + st.r + Math.sin(a) * st.r, st.z + Math.cos(a) * st.r]
      const col = g.color('#cdbfa4')
      const am = (a0 + a1) / 2
      g.quad(P(a0, -1), P(a1, -1), P(a1, 1), P(a0, 1), [0, Math.sin(am), Math.cos(am)], col, YQ)
      g.tri([sx + st.t / 2, YQ + st.r, st.z], P(a0, 1), P(a1, 1), col, YQ)
      g.tri([sx - st.t / 2, YQ + st.r, st.z], P(a1, -1), P(a0, -1), col, YQ)
    }
  }
  p.cols.push({ k: 'cyl', p: [sx, YQ + st.r, st.z], r: st.r, hh: st.t / 2, rz: Math.PI / 2 })
  // 擋住滾石的小石塊
  p.R('rock', sx + 0.32, YQ, st.z + 0.9, 0.3, 0.25, 0.35, '#b8aa8e', 0.2)

  // 園子：東、北、南三面的矮石牆（東面留入口）
  const G = TGARDEN
  const gw = (x0: number, x1: number, z0: number, z1: number) => p.B('rock', x0, x1, YQ - 0.4, YQ + 0.9, z0, z1, rock())
  gw(G.x1 - 0.5, G.x1, G.z0, -6.5)
  gw(G.x1 - 0.5, G.x1, -1.5, G.z1)
  gw(G.x0 + 0.5, G.x1, G.z0 - 0.5, G.z0)
  gw(G.x0 + 0.5, G.x1, G.z1, G.z1 + 0.5)
  // 園子裡的樹與花叢
  for (const [x, z, s] of [
    [-240, -18, 1.0],
    [-246, 8, 0.9],
    [-239.5, 9, 0.8],
    [-247, -20, 0.85],
  ] as const) {
    p.olives.push([x, YQ, z, s])
    p.cols.push({ k: 'cyl', p: [x, YQ + 0.75, z], r: 0.42 * s, hh: 0.9 })
  }
  for (let i = 0; i < 60; i++) {
    const x = G.x0 + 1 + rr() * (G.x1 - G.x0 - 2)
    const z = G.z0 + 1 + rr() * (G.z1 - G.z0 - 2)
    if (Math.abs(z - -10 + (x + 244) * 0.2) < 2.2 || (x < -250 && Math.abs(z + 10) < 6)) continue
    p.shrubs.push([x, YQ, z, 0.35 + rr() * 0.4])
  }
  // 園子的石凳
  p.B('lime', -243, -241, YQ, YQ + 0.45, 4, 4.6, '#ddd0b6')
}

/* ---------------- 遠處的聖殿（只畫） ---------------- */
function temple(p: Parts) {
  seedS = 61
  const X0 = -175
  const X1 = -22
  const Z0 = -430
  const Z1 = -152
  const g = 6
  const T = 24
  const add = (k: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string | THREE.Color) => p.B(k, x0, x1, y0, y1, z0, z1, c, false)
  // 平台與擋土牆
  add('lime', X0, X1, g - 4, T, Z0, Z1, '#e6dcc4')
  // 擋土牆的牆面凹凸（希律式的石塊邊框，用淺淺的壁柱表現）
  for (let x = X0 + 3; x < X1 - 2; x += 5.5) add('lime', x, x + 1.2, g, T - 2, Z1, Z1 + 0.4, '#dcd0b6')
  for (let z = Z0 + 3; z < Z1 - 2; z += 5.5) add('lime', X1, X1 + 0.4, g - 4, T - 2, z, z + 1.2, '#dcd0b6')
  // 皇家柱廊（南）：高屋頂＋柱子的暗色縫
  add('lime', X0, X1, T, T + 14, Z1 - 14, Z1, '#e9dfc8')
  add('roof', X0, X1, T + 14, T + 16, Z1 - 14, Z1, '#b09a78')
  for (let x = X0 + 2; x < X1 - 2; x += 4.2) add('dark', x, x + 2.4, T, T + 10, Z1 - 14.02, Z1 - 13.98, '#2a2622')
  // 三面的柱廊
  add('lime', X1 - 9, X1, T, T + 9, Z0, Z1 - 14, '#e6dcc4')
  add('lime', X0, X0 + 9, T, T + 9, Z0, Z1 - 14, '#e6dcc4')
  add('lime', X0, X1, T, T + 9, Z0, Z0 + 9, '#e6dcc4')
  for (let z = Z0 + 10; z < Z1 - 16; z += 4) add('dark', X1 - 9.02, X1 - 8.98, T, T + 6.5, z, z + 2.3, '#2a2622')
  // 內院的牆與聖所（正面朝東，對著橄欖山）
  const SC = -292
  add('lime', -140, -46, T, T + 12, SC - 52, SC + 52, '#ece3d0')
  for (let z = SC - 50; z < SC + 50; z += 6) p.sparks.push([-45.5, T + 12.6, z, 0.7])
  add('lime', -122, -70, T + 12, T + 44, SC - 13, SC + 13, '#f0e8d6')
  add('lime', -74, -66, T + 12, T + 52, SC - 27, SC + 27, '#f2ead8')
  add('gold', -66, -65.6, T + 26, T + 50, SC - 24, SC + 24, '#d8b060')
  add('dark', -65.6, -65.5, T + 14, T + 40, SC - 6, SC + 6, '#1a1410')
  add('gold', -74.5, -65.5, T + 52, T + 53.2, SC - 27, SC + 27, '#d8b060')
  // 祭壇（內院，聖所前）
  add('lime', -60, -52, T + 12, T + 16, SC - 4, SC + 4, '#d8ccb2')
  // 安東尼亞樓（西北角）
  add('lime', X0 - 30, X0 + 10, g - 2, T + 18, Z0 - 30, Z0 + 10, '#ddd0b4')
  for (const [x, z] of [
    [X0 - 30, Z0 - 30],
    [X0 + 4, Z0 - 30],
    [X0 - 30, Z0 + 4],
    [X0 + 4, Z0 + 4],
  ])
    add('lime', x, x + 6, T + 18, T + 30, z, z + 6, '#ddd0b4')
  // 燈火：柱廊上與祭壇的火
  for (let x = X0 + 6; x < X1; x += 14) p.sparks.push([x, T + 16.5, Z1 + 0.5, 1.2])
  for (let z = Z0 + 10; z < Z1; z += 16) p.sparks.push([X1 + 0.5, T + 9.5, z, 1.0])
  p.sparks.push([-56, T + 17.5, SC, 4.5], [-58, T + 17, SC + 2, 3], [-50, T + 13, SC - 30, 1.6], [-50, T + 13, SC + 30, 1.6])
}

/* ---------------- 看不見的牆（可走範圍） ---------------- */
function bounds(p: Parts) {
  const K = BOUNDS.kidron
  p.wall(K.x0, K.x1, -20, 80, K.z0 - 1, K.z0)
  p.wall(K.x0, K.x1, -20, 80, K.z1, K.z1 + 1)
  p.wall(K.x1, K.x1 + 1, -20, 80, K.z0, K.z1)
  const W = BOUNDS.west
  p.wall(W.x0 - 1, W.x0, -20, 80, W.z0, W.z1)
  p.wall(W.x0, W.x1, -20, 80, W.z0 - 1, W.z0)
  p.wall(W.x0, W.x1, -20, 80, W.z1, W.z1 + 1)
}

export interface Built {
  parts: Parts
}

export function buildAll(): Built {
  const p = new Parts()
  cityWalls(p)
  upperCity(p)
  kidron(p)
  gethsemane(p)
  golgotha(p)
  temple(p)
  bounds(p)
  return { parts: p }
}
