/**
 * 迦百農與拿撒勒的建築幾何（全部程序生成）。
 * 每種材質合併成一個 GB（src/scenes/Jerusalem/builders.ts）。
 * 碰撞：每個看得見、擋路的方塊同時輸出同尺寸的碰撞方塊（視覺與碰撞一致；外梯、會堂台階、梯田的踏步也是一級一級的方塊）。
 * 屋頂是可以走的平台：外梯在院子裡貼著房間的牆，最上一級與屋頂同高；外牆頂有一圈矮欄（申 22:8），靠院子那邊沒有。
 */
import * as THREE from 'three'
import { GB } from '../Jerusalem/builders'
import {
  BEACHED, INSULAE, JETTIES, MILL, NSYN, NZ, PETER, PETER_ROOM, QUAY, RIDGE, ROOF_HOLE, ROOF_T, ROOF_Y, STEP_N, STEP_TREAD, SYN, TAX, TERR, VY, WADE_Z, WALL_H, WALL_T,
  shoreZ, type Insula,
} from './data'
import { DECK_Y, FLOOR_Y, THWART_Y, hullAt } from './boats'
import { NEAR, groundH, terraceTop } from './terrain'

export type MatKey = 'basalt' | 'roof' | 'plaster' | 'lime' | 'rock' | 'wood' | 'dark' | 'soil' | 'cloth' | 'limewall'
export type Col =
  | { k: 'box'; p: [number, number, number]; h: [number, number, number]; rx?: number; ry?: number }
  | { k: 'cyl'; p: [number, number, number]; r: number; hh: number }

type Hole = { a: number; b: number; y0: number; y1: number }
export type Spot4 = [number, number, number, number]

export class Parts {
  g = new Map<MatKey, GB>()
  cols: Col[] = []
  /** 院子：中心、可放東西的範圍 */
  courts: { x0: number; x1: number; z0: number; z1: number; y: number; id: string }[] = []
  /** 手推磨的位置（婦女磨麵）：x, y, z, 朝向 */
  querns: Spot4[] = []
  /** 陶罐：x, y, z, 大小 */
  jars: Spot4[] = []
  /** 籃子：x, y, z, 大小 */
  baskets: Spot4[] = []
  /** 魚（魚市的桌上、籃子裡）：x, y, z, 朝向 */
  fish: Spot4[] = []
  /** 攤開曬的網：中心、寬、高、朝向 */
  nets: { x: number; y: number; z: number; w: number; h: number; ry: number; rx: number }[] = []
  /** 橄欖樹：x, y, z, 大小 */
  olives: Spot4[] = []
  /** 葡萄樹：x, y, z, 大小 */
  vines: Spot4[] = []
  /** 會堂、彼得家等處可以坐的位置（給 NPC）：x, y（坐面）, z, 朝向 */
  seats: Spot4[] = []
  get(k: MatKey) {
    let b = this.g.get(k)
    if (!b) this.g.set(k, (b = new GB()))
    return b
  }
  /** 軸對齊方塊（x0..x1, y0..y1, z0..z1），可同時加碰撞 */
  B(k: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, collide = true) {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return
    this.get(k).box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color)
    if (collide) this.col(x0, x1, y0, y1, z0, z1)
  }
  col(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.cols.push({ k: 'box', p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] })
  }
  /** 繞 y 旋轉的方塊（中心 cx, cz；底 y0） */
  R(k: MatKey, cx: number, y0: number, cz: number, w: number, h: number, d: number, color: string, ry: number, collide = true) {
    this.get(k).box(cx, y0, cz, w, h, d, color, ry)
    if (collide) this.cols.push({ k: 'box', p: [cx, y0 + h / 2, cz], h: [w / 2, h / 2, d / 2], ry })
  }
  cyl(k: MatKey, cx: number, y0: number, cz: number, r: number, h: number, color: string, seg = 10, collide = true, r2 = r) {
    this.get(k).cyl(cx, y0, cz, r, h, color, seg, r2)
    if (collide) this.cols.push({ k: 'cyl', p: [cx, y0 + h / 2, cz], r: Math.max(r, r2), hh: h / 2 })
  }
  /** 看不見的牆 */
  wall(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.col(x0, x1, y0, y1, z0, z1)
  }
}

let seedS = 1
const rr = () => ((seedS = (seedS * 1664525 + 1013904223) >>> 0) / 4294967296)
const BAS = ['#e8e4dc', '#d9d4cc', '#f2eee6', '#d0cbc2', '#e0dbd2']
const bas = () => BAS[Math.floor(rr() * BAS.length)]
const ROOFC = ['#f4ece0', '#e8ddcc', '#fff6ea', '#ece2d0']
const WOOD = '#8a6a4a'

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

const door = (c: number, w = 0.95, h = 1.9): Hole => ({ a: c - w / 2, b: c + w / 2, y0: VY - 1, y1: VY + h })
const win = (c: number): Hole => ({ a: c - 0.18, b: c + 0.18, y0: VY + 1.6, y1: VY + 2.1 })

/**
 * 外梯：沿 dir 方向往上（'x+'：x 遞增），最上一級與屋頂同高。
 * 畫面是一級一級的石階；碰撞是一個貼著石階的斜面（坡度約 34°，與踏面高差 ≤ 一級），
 * 角色控制器在陡而窄的石階上不會卡住。
 */
function stair(p: Parts, k: MatKey, dir: 'x+' | 'x-' | 'z+' | 'z-', a0: number, w0: number, w1: number, y0: number, top: number, n = STEP_N, tread = STEP_TREAD) {
  const rise = (top - y0) / n
  const sg = dir.endsWith('+') ? 1 : -1
  for (let i = 0; i < n; i++) {
    const s0 = sg > 0 ? a0 + i * tread : a0 - (i + 1) * tread
    const s1 = s0 + tread
    const yt = y0 + rise * (i + 1)
    const last = false
    if (dir[0] === 'x') p.B(k, s0, s1, y0 - 0.3, yt, w0, w1, bas(), last)
    else p.B(k, w0, w1, y0 - 0.3, yt, s0, s1, bas(), last)
  }
  // 斜面：從第一級的前緣（y0 + rise/2）到最上一級的末端（與屋頂同高）
  const aLow = a0
  const yLow = y0 + rise * 0.5
  const aHigh = a0 + sg * n * tread
  const yHigh = top
  const run = Math.abs(aHigh - aLow)
  const slope = Math.atan2(yHigh - yLow, run)
  const len = Math.hypot(run, yHigh - yLow)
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
}

/** 屋頂的梁頭（外牆頂下露出的梁） */
function beamEnds(p: Parts, axis: 'x' | 'z', a0: number, a1: number, c: number, out: number) {
  for (let a = a0 + 0.4; a < a1 - 0.2; a += 0.7) {
    if (axis === 'x') p.B('wood', a - 0.07, a + 0.07, VY + WALL_H - 0.02, VY + WALL_H + 0.13, Math.min(c, c + out * 0.22), Math.max(c, c + out * 0.22), '#6e5238', false)
    else p.B('wood', Math.min(c, c + out * 0.22), Math.max(c, c + out * 0.22), VY + WALL_H - 0.02, VY + WALL_H + 0.13, a - 0.07, a + 0.07, '#6e5238', false)
  }
}

/** 屋頂平台（梁＋蘆葦＋泥土），可挖洞 */
function roof(p: Parts, x0: number, x1: number, z0: number, z1: number, hole?: { x0: number; x1: number; z0: number; z1: number }) {
  const y0 = VY + WALL_H
  const c = ROOFC[Math.floor(rr() * ROOFC.length)]
  if (!hole) {
    p.B('roof', x0, x1, y0, ROOF_Y, z0, z1, c)
    return
  }
  p.B('roof', x0, x1, y0, ROOF_Y, z0, hole.z0, c)
  p.B('roof', x0, x1, y0, ROOF_Y, hole.z1, z1, c)
  p.B('roof', x0, hole.x0, y0, ROOF_Y, hole.z0, hole.z1, c)
  p.B('roof', hole.x1, x1, y0, ROOF_Y, hole.z0, hole.z1, c)
  // 洞口：扒開的蘆葦與斷掉的樹枝、旁邊堆著挖下來的泥土
  for (let i = 0; i < 9; i++) {
    const a = rr()
    const along = rr() < 0.5
    const x = along ? hole.x0 + a * (hole.x1 - hole.x0) : rr() < 0.5 ? hole.x0 - 0.05 : hole.x1 + 0.05
    const z = along ? (rr() < 0.5 ? hole.z0 - 0.05 : hole.z1 + 0.05) : hole.z0 + a * (hole.z1 - hole.z0)
    p.R('wood', x, ROOF_Y - 0.12, z, 0.05, 0.05, 0.7, '#b8a070', rr() * 3, false)
  }
  p.get('roof').dome(hole.x1 + 0.9, ROOF_Y, (hole.z0 + hole.z1) / 2, 0.55, '#d8c8b0', 8, 3, 0.2)
  p.get('roof').dome(hole.x0 - 0.8, ROOF_Y, hole.z1 + 0.6, 0.4, '#d8c8b0', 8, 3, 0.2)
}

/** 屋頂外緣的矮欄（申 22:8） */
function parapetX(p: Parts, x0: number, x1: number, zOut: number, inward: number) {
  const z0 = inward > 0 ? zOut : zOut - 0.25
  p.B('basalt', x0, x1, ROOF_Y, ROOF_Y + 0.55, z0, z0 + 0.25, bas())
}
function parapetZ(p: Parts, z0: number, z1: number, xOut: number, inward: number) {
  const x0 = inward > 0 ? xOut : xOut - 0.25
  p.B('basalt', x0, x0 + 0.25, ROOF_Y, ROOF_Y + 0.55, z0, z1, bas())
}

/** 院子裡的東西：陶土烤爐、手推磨、水缸、柴堆 */
function courtyard(p: Parts, c: { x0: number; x1: number; z0: number; z1: number }, id: string, avoid: { x0: number; x1: number; z0: number; z1: number }[]) {
  p.courts.push({ ...c, y: VY, id })
  const ok = (x: number, z: number, r: number) => !avoid.some((a) => x + r > a.x0 && x - r < a.x1 && z + r > a.z0 && z - r < a.z1)
  // 鋪石（院子一部分鋪玄武岩板）
  p.B('basalt', c.x0 + 0.2, c.x1 - 0.2, VY - 0.1, VY + 0.025, c.z0 + 0.2, c.z1 - 0.2, '#b8b2a8', false)
  // 烤爐（tabun）：在角落
  const ox = c.x1 - 1.1
  const oz = c.z1 - 1.1
  if (ok(ox, oz, 0.8)) {
    p.cyl('soil', ox, VY, oz, 0.6, 0.55, '#c89c70', 10, true, 0.5)
    p.get('soil').dome(ox, VY + 0.55, oz, 0.5, '#b88a60', 10, 3, 0.55)
    p.B('dark', ox - 0.14, ox + 0.14, VY + 0.2, VY + 0.42, oz - 0.62, oz - 0.5, '#2a2018', false)
  }
  // 手推磨（婦女磨麵的位置）
  const qx = c.x0 + 1.6
  const qz = c.z1 - 1.4
  if (ok(qx, qz, 0.9)) p.querns.push([qx, VY, qz, Math.PI / 2])
  // 水缸、陶罐
  const jx = c.x0 + 0.8
  const jz = c.z0 + 0.9
  if (ok(jx, jz, 0.6)) {
    p.jars.push([jx, VY, jz, 1.3], [jx + 0.7, VY, jz + 0.1, 0.9], [jx + 0.3, VY, jz + 0.7, 1])
  }
  // 柴堆
  const fx = (c.x0 + c.x1) / 2 + 1.5
  const fz = c.z0 + 0.6
  if (ok(fx, fz, 0.8)) for (let i = 0; i < 6; i++) p.R('wood', fx + (rr() - 0.5) * 0.3, VY + (i % 3) * 0.1, fz, 1.2, 0.09, 0.09, '#6a5038', 0.2 * (rr() - 0.5), false)
}

/* ---------------- I-2 迦百農的院落 ---------------- */
function insula(p: Parts, I: Insula) {
  seedS = I.seed * 977
  const { x0, x1, z0, z1 } = I
  const T = WALL_T
  const RD = 4.4
  const has = (s: 'n' | 's' | 'e' | 'w') => I.rooms.includes(s)
  const zA = z0 + (has('n') ? RD : 0)
  const zB = z1 - (has('s') ? RD : 0)
  const court = { x0: x0 + (has('w') ? RD : T), x1: x1 - (has('e') ? RD : T), z0: has('n') ? zA : z0 + T, z1: has('s') ? zB : z1 - T }
  const yW = VY - 0.3
  const hW = WALL_H + 0.3
  const hC = 2.5 // 院牆
  // ---- 外梯：第一個有房間的一面 ----
  type St = { x0: number; x1: number; z0: number; z1: number }
  let st: St | null = null
  const SL = STEP_N * STEP_TREAD
  if (has('n')) {
    st = { x0: court.x0 + 0.3, x1: court.x0 + 0.3 + SL, z0: zA, z1: zA + 0.95 }
    stair(p, 'basalt', 'x-', st.x1, st.z0, st.z1, VY, ROOF_Y)
  } else if (has('w')) {
    st = { x0: court.x0, x1: court.x0 + 0.95, z0: court.z0 + 0.3, z1: court.z0 + 0.3 + SL }
    stair(p, 'basalt', 'z-', st.z1, st.x0, st.x1, VY, ROOF_Y)
  } else if (has('e')) {
    st = { x0: court.x1 - 0.95, x1: court.x1, z0: court.z0 + 0.3, z1: court.z0 + 0.3 + SL }
    stair(p, 'basalt', 'z-', st.z1, st.x0, st.x1, VY, ROOF_Y)
  }
  // 注意：'x-' 從 st.x1 往 -x 一級一級往上，所以最高一級在 court.x0 那頭（靠著西邊的房間或外牆）。
  const stairBlocks = (a: number, b: number, axis: 'x' | 'z') =>
    !!st && (axis === 'x' ? a < st.x1 + 0.3 && b > st.x0 - 0.3 : a < st.z1 + 0.3 && b > st.z0 - 0.3)

  // ---- 外牆 ----
  const sideHoles = (side: 'n' | 's' | 'e' | 'w', a0: number, a1: number, ca0: number, ca1: number) => {
    const holes: Hole[] = []
    if (I.door === side) holes.push(door((ca0 + ca1) / 2, 1.3, 2.1))
    if (has(side)) for (let a = a0 + 2.2; a < a1 - 1.5; a += 4.6) holes.push(win(a))
    return holes
  }
  for (const side of ['n', 's'] as const) {
    const zc = side === 'n' ? z0 + T / 2 : z1 - T / 2
    const holes = sideHoles(side, x0, x1, court.x0, court.x1)
    if (has(side)) wallX(p, 'basalt', x0, x1, zc, T, yW, hW, holes, bas)
    else {
      // 院牆較矮；兩端是房間的牆
      if (has('w')) wallX(p, 'basalt', x0, court.x0, zc, T, yW, hW, [], bas)
      wallX(p, 'basalt', has('w') ? court.x0 : x0, has('e') ? court.x1 : x1, zc, T, yW, hC + 0.3, holes, bas)
      if (has('e')) wallX(p, 'basalt', court.x1, x1, zc, T, yW, hW, [], bas)
    }
  }
  for (const side of ['w', 'e'] as const) {
    const xc = side === 'w' ? x0 + T / 2 : x1 - T / 2
    const holes = sideHoles(side, z0 + T, z1 - T, court.z0, court.z1)
    if (has(side)) wallZ(p, 'basalt', z0 + T, z1 - T, xc, T, yW, hW, holes, bas)
    else {
      if (has('n')) wallZ(p, 'basalt', z0 + T, zA, xc, T, yW, hW, [], bas)
      wallZ(p, 'basalt', has('n') ? zA : z0 + T, has('s') ? zB : z1 - T, xc, T, yW, hC + 0.3, holes, bas)
      if (has('s')) wallZ(p, 'basalt', zB, z1 - T, xc, T, yW, hW, [], bas)
    }
  }
  // 大門的門扇（開著，貼在牆內側）與門檻石
  {
    const s = I.door
    const ca = s === 'n' || s === 's' ? (court.x0 + court.x1) / 2 : (court.z0 + court.z1) / 2
    if (s === 'n' || s === 's') {
      const zi = s === 'n' ? z0 + T : z1 - T
      p.B('wood', ca - 0.65 - 0.06, ca - 0.65, VY, VY + 2.0, s === 'n' ? zi : zi - 0.8, s === 'n' ? zi + 0.8 : zi, '#6a4e34')
      p.B('basalt', ca - 0.65, ca + 0.65, VY - 0.1, VY + 0.06, s === 'n' ? z0 : z1 - T, s === 'n' ? z0 + T : z1, '#c8c2b8', false)
    } else {
      const xi = s === 'w' ? x0 + T : x1 - T
      p.B('wood', s === 'w' ? xi : xi - 0.8, s === 'w' ? xi + 0.8 : xi, VY, VY + 2.0, ca - 0.65 - 0.06, ca - 0.65, '#6a4e34')
      p.B('basalt', s === 'w' ? x0 : x1 - T, s === 'w' ? x0 + T : x1, VY - 0.1, VY + 0.06, ca - 0.65, ca + 0.65, '#c8c2b8', false)
    }
  }

  // ---- 房間的內牆（面向院子）與隔間 ----
  const roomDoors = (a0: number, a1: number, axis: 'x' | 'z') => {
    const holes: Hole[] = []
    const parts: number[] = [a0]
    for (let a = a0 + 4.8; a < a1 - 2.5; a += 4.8) parts.push(a)
    parts.push(a1)
    for (let i = 0; i < parts.length - 1; i++) {
      let c = (parts[i] + parts[i + 1]) / 2
      if (stairBlocks(c - 0.6, c + 0.6, axis)) c = axis === 'x' ? Math.max(c, (st?.x1 ?? 0) + 0.9) : Math.max(c, (st?.z1 ?? 0) + 0.9)
      if (c + 0.6 < parts[i + 1]) holes.push(door(c))
    }
    return { holes, parts }
  }
  if (has('n')) {
    const { holes, parts } = roomDoors(x0 + T, x1 - T, 'x')
    wallX(p, 'basalt', x0 + T, x1 - T, zA - T / 2, T, yW, hW, holes, bas)
    for (const a of parts.slice(1, -1)) wallZ(p, 'basalt', z0 + T, zA - T, a, 0.5, yW, hW, [], bas)
    roof(p, x0, x1, z0, zA)
    parapetX(p, x0, x1, z0, 1)
    parapetZ(p, z0 + 0.25, zA, x0, 1)
    parapetZ(p, z0 + 0.25, zA, x1, -1)
    beamEnds(p, 'x', x0, x1, z0, -1)
  }
  if (has('s')) {
    const { holes, parts } = roomDoors(x0 + T, x1 - T, 'x')
    wallX(p, 'basalt', x0 + T, x1 - T, zB + T / 2, T, yW, hW, holes, bas)
    for (const a of parts.slice(1, -1)) wallZ(p, 'basalt', zB + T, z1 - T, a, 0.5, yW, hW, [], bas)
    roof(p, x0, x1, zB, z1)
    parapetX(p, x0, x1, z1, -1)
    parapetZ(p, zB, z1 - 0.25, x0, 1)
    parapetZ(p, zB, z1 - 0.25, x1, -1)
    beamEnds(p, 'x', x0, x1, z1, 1)
  }
  for (const side of ['w', 'e'] as const) {
    if (!has(side)) continue
    const xi = side === 'w' ? x0 + RD - T / 2 : x1 - RD + T / 2
    const { holes, parts } = roomDoors(zA, zB, 'z')
    wallZ(p, 'basalt', zA, zB, xi, T, yW, hW, holes, bas)
    const xa = side === 'w' ? x0 + T : x1 - RD + T
    const xb = side === 'w' ? x0 + RD - T : x1 - T
    for (const a of parts.slice(1, -1)) wallX(p, 'basalt', xa, xb, a, 0.5, yW, hW, [], bas)
    roof(p, side === 'w' ? x0 : x1 - RD, side === 'w' ? x0 + RD : x1, zA, zB)
    parapetZ(p, has('n') ? zA : z0 + 0.25, has('s') ? zB : z1 - 0.25, side === 'w' ? x0 : x1, side === 'w' ? 1 : -1)
    if (!has('n')) parapetX(p, side === 'w' ? x0 : x1 - RD, side === 'w' ? x0 + RD : x1, z0, 1)
    if (!has('s')) parapetX(p, side === 'w' ? x0 : x1 - RD, side === 'w' ? x0 + RD : x1, z1, -1)
    beamEnds(p, 'z', zA, zB, side === 'w' ? x0 : x1, side === 'w' ? -1 : 1)
  }
  // 屋頂上的東西：曬的亞麻、草蓆、陶罐
  const rx = has('n') ? (x0 + x1) / 2 + 2 : (x0 + x1) / 2
  if (has('n')) {
    p.B('cloth', rx - 1, rx + 0.6, ROOF_Y, ROOF_Y + 0.03, z0 + 1.2, z0 + 3.2, '#c8b48a', false)
    for (let i = 0; i < 5; i++) p.R('cloth', rx + 1.5 + i * 0.25, ROOF_Y, z0 + 2, 0.14, 0.08, 1.4, '#d8c488', 0.1, false)
    p.jars.push([x1 - 1.4, ROOF_Y, z0 + 1.1, 0.8])
  }
  courtyard(p, court, I.id, st ? [st] : [])
}

/* ---------------- 彼得的家（Insula Sacra） ---------------- */
function peterHouse(p: Parts) {
  seedS = 4242
  const { x0, x1, z0, z1 } = PETER
  const T = WALL_T
  const RD = 4.4
  const yW = VY - 0.3
  const hW = WALL_H + 0.3
  const R = PETER_ROOM
  const zA = z0 + RD // 北排房間的內緣
  const xW = x0 + RD // 西排房間的內緣
  const xE = x1 - RD // 東排房間的內緣（大房間以北）
  const bigW = R.x0 - T // 大房間西牆外緣
  const bigN = R.z0 - T // 大房間北牆外緣
  // 外梯：北排房間的院子那面，往西上
  const SL = STEP_N * STEP_TREAD
  const st = { x0: xW + 0.3, x1: xW + 0.3 + SL, z0: zA, z1: zA + 0.95 }
  stair(p, 'basalt', 'x-', st.x1, st.z0, st.z1, VY, ROOF_Y)
  // 外牆
  wallX(p, 'basalt', x0, x1, z0 + T / 2, T, yW, hW, [win(10), win(16), win(22), win(28)], bas)
  wallX(p, 'basalt', x0, xW, z1 - T / 2, T, yW, hW, [win(8.2)], bas)
  wallX(p, 'basalt', xW, bigW, z1 - T / 2, T, yW, 2.8, [door((xW + bigW) / 2, 1.3, 2.1)], bas)
  wallX(p, 'basalt', bigW, x1, z1 - T / 2, T, yW, hW, [door(26.4, 1.2, 2.05), win(29)], bas)
  wallZ(p, 'basalt', z0 + T, z1 - T, x0 + T / 2, T, yW, hW, [win(-38), win(-31), win(-24)], bas)
  wallZ(p, 'basalt', z0 + T, z1 - T, x1 - T / 2, T, yW, hW, [win(-38), win(-24)], bas)
  // 北排的內牆與隔間
  wallX(p, 'basalt', x0 + T, x1 - T, zA - T / 2, T, yW, hW, [door(8.4), door(16.8), door(21.8), door(28.6)], bas)
  for (const a of [10.6, 19.4, 25.6]) wallZ(p, 'basalt', z0 + T, zA - T, a, 0.5, yW, hW, [], bas)
  // 西排
  wallZ(p, 'basalt', zA, z1 - T, xW - T / 2, T, yW, hW, [door(-37), door(-30), door(-23)], bas)
  for (const a of [-33.6, -26.4]) wallX(p, 'basalt', x0 + T, xW - T, a, 0.5, yW, hW, [], bas)
  // 東排（大房間以北）
  wallZ(p, 'basalt', zA, bigN, xE + T / 2, T, yW, hW, [door(-37.5), door(-31)], bas)
  wallX(p, 'basalt', xE + T, x1 - T, -34.4, 0.5, yW, hW, [], bas)
  // 大房間：西牆（通院子）與北牆
  wallZ(p, 'basalt', bigN, z1 - T, R.x0 - T / 2, T, yW, hW, [door(-23.6, 1.1, 2.0)], bas)
  wallX(p, 'basalt', bigW, x1 - T, R.z0 - T / 2, T, yW, hW, [], bas)
  // 大房間內：石灰抹過的地面（考古：一世紀後期起多次重鋪）與牆上的抹灰
  p.B('plaster', R.x0, R.x1, VY - 0.1, VY + 0.03, R.z0, R.z1, '#e8e0d0', false)
  // 屋頂
  roof(p, x0, x1, z0, zA)
  roof(p, x0, xW, zA, z1)
  roof(p, xE, x1, zA, bigN)
  roof(p, bigW, x1, bigN, z1, ROOF_HOLE)
  parapetX(p, x0, x1, z0, 1)
  parapetZ(p, z0 + 0.25, z1 - 0.25, x0, 1)
  parapetZ(p, z0 + 0.25, z1 - 0.25, x1, -1)
  parapetX(p, x0, xW, z1, -1)
  parapetX(p, bigW, x1, z1, -1)
  beamEnds(p, 'x', x0, x1, z0, -1)
  beamEnds(p, 'x', bigW, x1, z1, 1)
  beamEnds(p, 'z', z0, z1, x1, 1)
  // 大房間的門扇
  p.B('wood', 25.8 - 0.06, 25.8, VY, VY + 1.95, z1 - T - 0.85, z1 - T, '#6a4e34')
  // 院子：漁具（網、浮標、籃子）、烤爐、磨
  const court = { x0: xW, x1: bigW, z0: zA, z1: z1 - T }
  courtyard(p, court, 'peter', [st])
  p.nets.push({ x: 13.2, y: VY + 1.1, z: -35, w: 2.6, h: 1.6, ry: Math.PI / 2, rx: 0.05 })
  p.R('wood', 11.4, VY, -36.4, 0.08, 2.4, 0.08, WOOD, 0)
  p.R('wood', 11.4, VY, -33.6, 0.08, 2.4, 0.08, WOOD, 0)
  p.B('wood', 11.36, 11.44, VY + 2.3, VY + 2.38, -36.4, -33.6, WOOD, false)
  p.baskets.push([14.5, VY, -30.5, 1], [15.2, VY, -30.1, 0.8], [14.8, VY, -29.4, 0.9])
  // 大房間裡的人坐的位置（面向東邊的老師）
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 1.6 - Math.PI * 0.8
    const r = 1.6 + (i % 3) * 0.75
    const x = 27.8 + Math.cos(a + Math.PI) * r
    const z = -23.3 + Math.sin(a + Math.PI) * r
    if (x > R.x0 + 0.4 && x < R.x1 - 0.4 && z > R.z0 + 0.4 && z < R.z1 - 0.4 && !(Math.abs(x - 25.1) < 1.1 && Math.abs(z + 23.6) < 1.1)) p.seats.push([x, VY, z, Math.atan2(28.8 - x, -23.3 - z)])
  }
}

/* ---------------- 會堂 ---------------- */
function synagogue(p: Parts) {
  seedS = 777
  const { x0, x1, z0, z1, podium, h } = SYN
  const FY = VY + podium
  const T = 0.9
  const LIME = '#f6f1e6'
  // 台基（玄武岩，一世紀的地基）
  p.B('basalt', x0 - 1, x1 + 1, VY - 0.4, FY, z0 - 1, z1 + 1, '#c9c4bb')
  // 前面的台階（兩級）
  p.B('basalt', -25, -9, VY - 0.3, VY + 0.25, z1 + 1.8, z1 + 2.2, '#bdb7ae')
  p.B('basalt', -25, -9, VY - 0.3, VY + 0.5, z1 + 1.4, z1 + 1.8, '#c4beb5')
  p.B('basalt', -25, -9, VY - 0.3, VY + podium, z1 + 1, z1 + 1.4, '#c9c4bb')
  // 牆：下 1.3 m 玄武岩，上面抹白
  const lowH = 1.3
  const southHoles: Hole[] = [
    { a: -18.2, b: -15.8, y0: FY - 1, y1: FY + 3.4 },
    { a: -24.2, b: -22.8, y0: FY - 1, y1: FY + 2.6 },
    { a: -11.2, b: -9.8, y0: FY - 1, y1: FY + 2.6 },
  ]
  const winsX = (a: number[]) => a.map((c): Hole => ({ a: c - 0.6, b: c + 0.6, y0: FY + 3.8, y1: FY + 5.2 }))
  const sides = [
    { ax: 'x', a0: x0, a1: x1, c: z1 - T / 2, holes: southHoles },
    { ax: 'x', a0: x0, a1: x1, c: z0 + T / 2, holes: winsX([-24, -17, -10]) },
    { ax: 'z', a0: z0 + T, a1: z1 - T, c: x0 + T / 2, holes: winsX([-108, -102, -96]) },
    { ax: 'z', a0: z0 + T, a1: z1 - T, c: x1 - T / 2, holes: winsX([-108, -102, -96]) },
  ] as const
  for (const s of sides) {
    const lo = s.holes.map((q) => ({ ...q, y1: Math.min(q.y1, FY + lowH + 5) }))
    const fn = s.ax === 'x' ? wallX : wallZ
    // 玄武岩段（地基＋牆腳）
    fn(p, 'basalt', s.a0, s.a1, s.c, T + 0.08, FY - 0.2, lowH + 0.2, lo.filter((q) => q.y0 < FY + lowH), bas)
    // 抹白段
    fn(p, 'plaster', s.a0, s.a1, s.c, T, FY + lowH, h - lowH, s.holes.map((q) => ({ ...q, y0: Math.max(q.y0, FY + lowH - 0.01) })), () => LIME)
  }
  // 外牆的壁柱與簷下的飾帶（石灰岩；照後期會堂的做法，屬推測）
  for (let x = x0 + 1.2; x <= x1 - 1.1; x += 3.9) {
    if (Math.abs(x + 17) < 1.6 || Math.abs(x + 23.5) < 1.0 || Math.abs(x + 10.5) < 1.0) continue
    p.B('lime', x - 0.32, x + 0.32, FY + lowH, FY + h - 0.3, z1 - 0.02, z1 + 0.16, '#fffaf0')
  }
  for (let z = z0 + 1.6; z <= z1 - 1.2; z += 4.1) {
    p.B('lime', x0 - 0.16, x0 + 0.02, FY + lowH, FY + h - 0.3, z - 0.32, z + 0.32, '#fffaf0')
    p.B('lime', x1 - 0.02, x1 + 0.16, FY + lowH, FY + h - 0.3, z - 0.32, z + 0.32, '#fffaf0')
  }
  p.B('lime', x0 - 0.2, x1 + 0.2, FY + h - 0.75, FY + h - 0.45, z1 - 0.05, z1 + 0.2, '#f4ecdc', false)
  // 正面高處的三扇窗
  for (const c of [-23.5, -17, -10.5]) p.B('dark', c - 0.5, c + 0.5, FY + 4.6, FY + 5.8, z1 - 0.02, z1 + 0.01, '#2a2420', false)
  // 門框與門楣（石灰岩）
  p.B('lime', -18.5, -15.5, FY + 3.4, FY + 3.9, z1 - T - 0.05, z1 + 0.12, '#fffaf0', false)
  for (const c of [-23.5, -10.5]) p.B('lime', c - 0.95, c + 0.95, FY + 2.6, FY + 3.0, z1 - T - 0.05, z1 + 0.12, '#fffaf0', false)
  // 屋頂（平頂，外圈簷口）
  p.B('roof', x0 - 0.3, x1 + 0.3, FY + h, FY + h + 0.4, z0 - 0.3, z1 + 0.3, '#efe6d6')
  p.B('lime', x0 - 0.45, x1 + 0.45, FY + h - 0.25, FY + h, z0 - 0.45, z1 + 0.45, '#fffaf0', false)
  // 室內地面（石灰抹面）
  p.B('plaster', x0 + T, x1 - T, FY - 0.05, FY + 0.02, z0 + T, z1 - T, '#ebe4d6', false)
  // 沿牆兩層石凳（西、北、東）
  const ix0 = x0 + T
  const ix1 = x1 - T
  const iz0 = z0 + T
  const iz1 = z1 - T
  const b1 = 0.42
  const b2 = 0.84
  // 上層（靠牆）
  p.B('basalt', ix0, ix0 + 0.6, FY, FY + b2, iz0, iz1 - 0.2, '#d4cfc6')
  p.B('basalt', ix1 - 0.6, ix1, FY, FY + b2, iz0, iz1 - 0.2, '#d4cfc6')
  p.B('basalt', ix0 + 0.6, ix1 - 0.6, FY, FY + b2, iz0, iz0 + 0.6, '#d4cfc6')
  // 下層
  p.B('basalt', ix0 + 0.6, ix0 + 1.2, FY, FY + b1, iz0 + 0.6, iz1 - 0.2, '#dcd7ce')
  p.B('basalt', ix1 - 1.2, ix1 - 0.6, FY, FY + b1, iz0 + 0.6, iz1 - 0.2, '#dcd7ce')
  p.B('basalt', ix0 + 1.2, ix1 - 1.2, FY, FY + b1, iz0 + 0.6, iz0 + 1.2, '#dcd7ce')
  // 柱子（石灰岩）：東西兩排、北一排
  const col = (x: number, z: number) => {
    p.B('lime', x - 0.45, x + 0.45, FY, FY + 0.35, z - 0.45, z + 0.45, '#fffaf0')
    p.cyl('lime', x, FY + 0.35, z, 0.3, h - 1.1, '#fbf6ea', 12, true, 0.27)
    p.B('lime', x - 0.42, x + 0.42, FY + h - 0.75, FY + h - 0.45, z - 0.42, z + 0.42, '#fffaf0', false)
    p.B('lime', x - 0.5, x + 0.5, FY + h - 0.45, FY + h - 0.3, z - 0.5, z + 0.5, '#fffaf0', false)
  }
  const cx0 = ix0 + 3.6
  const cx1 = ix1 - 3.6
  const cz0 = iz0 + 3.6
  for (let z = cz0; z <= iz1 - 3; z += 3.3) {
    col(cx0, z)
    col(cx1, z)
  }
  for (let x = cx0 + 3.4; x < cx1 - 1; x += 3.4) col(x, cz0)
  // 柱頂上的木梁（撐屋頂）
  p.B('wood', cx0 - 0.25, cx0 + 0.25, FY + h - 0.3, FY + h, cz0, iz1, '#6e5238', false)
  p.B('wood', cx1 - 0.25, cx1 + 0.25, FY + h - 0.3, FY + h, cz0, iz1, '#6e5238', false)
  p.B('wood', cx0, cx1, FY + h - 0.3, FY + h, cz0 - 0.25, cz0 + 0.25, '#6e5238', false)
  for (let z = cz0 + 1.6; z < iz1; z += 1.6) p.B('wood', ix0, ix1, FY + h - 0.22, FY + h, z - 0.1, z + 0.1, '#5e4630', false)
  // 讀經台與刻著燈臺的石桌（抹大拉石的類型）
  const mx = (x0 + x1) / 2
  const mz = -103.5
  p.B('basalt', mx - 1.6, mx + 1.6, FY, FY + 0.18, mz - 1.2, mz + 1.6, '#cfc9bf')
  p.B('lime', mx - 0.32, mx + 0.32, FY + 0.18, FY + 0.72, mz - 0.25, mz + 0.25, '#f2ead8')
  // 燈臺浮雕（正面朝南）
  const fz = mz + 0.255
  p.B('dark', mx - 0.012, mx + 0.012, FY + 0.28, FY + 0.6, fz, fz + 0.012, '#6a5e4a', false)
  for (let k = 1; k <= 3; k++) {
    const r = k * 0.06
    for (let s = -1; s <= 1; s += 2) {
      p.B('dark', mx + s * r - 0.01, mx + s * r + 0.01, FY + 0.6 - r * 1.2, FY + 0.6, fz, fz + 0.012, '#6a5e4a', false)
    }
  }
  p.B('dark', mx - 0.2, mx + 0.2, FY + 0.29, FY + 0.31, fz, fz + 0.012, '#6a5e4a', false)
  // 讀經的木架與經卷箱
  p.B('wood', mx - 0.35, mx + 0.35, FY + 0.18, FY + 1.05, mz - 0.95, mz - 0.75, '#7a5a3c')
  p.R('wood', mx, FY + 1.05, mz - 0.85, 0.8, 0.05, 0.5, '#8a6a4a', 0, false)
  // 經卷箱（靠南牆、大門東邊）
  p.B('wood', -14.2, -13.1, FY, FY + 1.1, z1 - T - 0.7, z1 - T - 0.05, '#6a4e34')
  // 坐的人：石凳上（朝中間）
  for (let z = iz0 + 1.6; z < iz1 - 1.5; z += 1.2) {
    p.seats.push([ix0 + 0.9, FY + b1, z, Math.PI / 2], [ix1 - 0.9, FY + b1, z, -Math.PI / 2])
  }
  for (let x = ix0 + 2; x < ix1 - 2; x += 1.2) p.seats.push([x, FY + b1, iz0 + 0.9, 0])
}

/* ---------------- 港口、魚市、曬網、稅關、磨坊 ---------------- */
function harbor(p: Parts) {
  seedS = 99
  const top = QUAY.top
  // 石砌岸：每 4 m 一段，前緣沿著岸線
  for (let x = QUAY.x0; x < QUAY.x1; x += 4) {
    const xm = x + 2
    const zf = shoreZ(xm) + 1.6
    p.B('basalt', x, x + 4, -1.6, top, QUAY.z0, zf, '#c4beb4')
    // 岸邊的大石（前緣一排較大的方石）
    p.B('basalt', x + 0.05, x + 3.95, -1.6, top + 0.06, zf - 0.7, zf + 0.05, '#b5afa5', false)
  }
  // 兩端的台階（下到沙灘）
  for (const [x, dir] of [[QUAY.x1, 1], [QUAY.x0, -1]] as const) {
    const zf = shoreZ(x) + 1.6
    for (let i = 0; i < 3; i++) {
      const xa = dir > 0 ? x + i * 0.4 : x - (i + 1) * 0.4
      p.B('basalt', xa, xa + 0.4, -1.4, top - (i + 1) * 0.24, QUAY.z0, zf, bas())
    }
  }
  // 往下到水邊的台階（停船用）
  for (const x of [-20, 16]) {
    const zf = shoreZ(x) + 1.6
    for (let i = 0; i < 4; i++) p.B('basalt', x, x + 2.4, -1.6, top - (i + 1) * 0.24, zf + i * 0.35, zf + (i + 1) * 0.35, bas())
  }
  // 防波堤（伸進湖裡），尾端轉彎
  for (const j of JETTIES) {
    const zs = shoreZ(j.x) + 1.6
    const ze = shoreZ(j.x) + j.len
    p.B('basalt', j.x - j.w / 2, j.x + j.w / 2, -3, top, zs - 0.01, ze, '#c4beb4')
    const hx0 = j.hook > 0 ? j.x - j.w / 2 : j.x + j.hook
    const hx1 = j.hook > 0 ? j.x + j.hook : j.x + j.w / 2
    p.B('basalt', hx0, hx1, -3, top, ze - j.w, ze, '#c4beb4')
    // 繫船石（中間穿孔的玄武岩塊）
    for (let z = zs + 3; z < ze - 1; z += 4) for (const s of [-1, 1]) p.B('basalt', j.x + s * (j.w / 2 - 0.3) - 0.22, j.x + s * (j.w / 2 - 0.3) + 0.22, top, top + 0.45, z - 0.2, z + 0.2, '#a8a298')
    // 看不見的邊牆（不能從防波堤掉進深水）：堤身兩側、轉彎段的外緣與尾端
    const zIn = ze - j.w
    const sideW = j.hook > 0 ? j.x - j.w / 2 : j.x + j.w / 2 // 沒有轉彎的那一側
    const sideH = j.hook > 0 ? j.x + j.w / 2 : j.x - j.w / 2 // 轉彎的那一側
    p.wall(sideW + (j.hook > 0 ? -0.3 : 0), sideW + (j.hook > 0 ? 0 : 0.3), top, top + 2, zs, ze + 0.3)
    p.wall(sideH + (j.hook > 0 ? 0 : -0.3), sideH + (j.hook > 0 ? 0.3 : 0), top, top + 2, zs, zIn)
    p.wall(hx0 - 0.3, hx1 + 0.3, top, top + 2, ze, ze + 0.3)
    if (j.hook > 0) {
      p.wall(sideH, hx1, top, top + 2, zIn - 0.3, zIn)
      p.wall(hx1, hx1 + 0.3, top, top + 2, zIn - 0.3, ze)
    } else {
      p.wall(hx0, sideH, top, top + 2, zIn - 0.3, zIn)
      p.wall(hx0 - 0.3, hx0, top, top + 2, zIn - 0.3, ze)
    }
  }
  // 淺水邊界（看不見；高度在防波堤頂以下，不擋走在堤上的人）
  for (let x = NEAR.x0; x < NEAR.x1; x += 40) p.wall(x, x + 40, -4, 0.3, WADE_Z, WADE_Z + 0.5)
  // 近景外圍（看不見的牆）
  p.wall(NEAR.x0 + 4, NEAR.x0 + 5, -10, 120, NEAR.z0, NEAR.z1)
  p.wall(NEAR.x1 - 5, NEAR.x1 - 4, -10, 120, NEAR.z0, NEAR.z1)
  p.wall(NEAR.x0, NEAR.x1, -10, 120, NEAR.z0 + 4, NEAR.z0 + 5)

  // 魚市：四張攤桌、遮陽布、籃子、魚
  const fy = (x: number, z: number) => groundH(x, z)
  for (let i = 0; i < 4; i++) {
    const cx = -29 + i * 6
    const cz = -9.5
    const y = fy(cx, cz)
    p.B('wood', cx - 1.2, cx + 1.2, y + 0.72, y + 0.8, cz - 0.5, cz + 0.5, '#8a6a4a')
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.B('wood', cx + sx * 1.1 - 0.05, cx + sx * 1.1 + 0.05, y - 0.2, y + 0.72, cz + sz * 0.42 - 0.05, cz + sz * 0.42 + 0.05, '#6e5238', false)
    p.col(cx - 1.2, cx + 1.2, y, y + 0.8, cz - 0.5, cz + 0.5)
    // 遮陽布（四根桿子）
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl('wood', cx + sx * 1.4, y - 0.2, cz + sz * 1.1, 0.04, 2.6, '#6e5238', 5, true)
    p.R('cloth', cx, y + 2.35, cz, 3.0, 0.03, 2.4, i % 2 ? '#d8ccb0' : '#b8a888', 0, false)
    for (let k = 0; k < 12; k++) p.fish.push([cx - 0.95 + (k % 6) * 0.38, y + 0.8, cz - 0.22 + Math.floor(k / 6) * 0.42, (rr() - 0.5) * 0.6])
    p.baskets.push([cx + 1.7, y, cz + 0.3, 1], [cx - 1.7, y, cz - 0.2, 0.85])
    p.jars.push([cx + 0.6, y, cz - 1.0, 0.9])
  }
  // 曬網：桿子與橫杆，網掛在上面
  for (let i = 0; i < 4; i++) {
    const cx = -84 + i * 5.5
    const cz = -8.5
    const y = fy(cx, cz)
    for (const s of [-1, 1]) p.cyl('wood', cx + s * 2.2, y - 0.3, cz, 0.05, 2.5, '#6e5238', 5, true)
    p.R('wood', cx, y + 2.1, cz, 4.6, 0.07, 0.07, '#6e5238', 0, false)
    p.nets.push({ x: cx, y: y + 1.25, z: cz, w: 4.2, h: 1.7, ry: 0, rx: 0 })
  }
  // 攤在地上曬的網
  p.nets.push({ x: -66, y: fy(-66, -3) + 0.04, z: -3, w: 5, h: 3, ry: 0.3, rx: -Math.PI / 2 })
  p.nets.push({ x: 124, y: fy(124, -6) + 0.04, z: -6, w: 4, h: 3, ry: -0.2, rx: -Math.PI / 2 })
  // 稅關：玄武岩台、桌子、遮陽、長凳
  {
    const y = fy(TAX.x, TAX.z)
    p.B('basalt', TAX.x - 2.2, TAX.x + 2.2, y - 0.4, y + 0.28, TAX.z - 1.6, TAX.z + 1.6, '#c9c3b9')
    p.B('wood', TAX.x - 1, TAX.x + 1, y + 0.98, y + 1.06, TAX.z + 0.2, TAX.z + 0.9, '#7a5a3c')
    p.B('wood', TAX.x - 0.95, TAX.x + 0.95, y + 0.28, y + 0.98, TAX.z + 0.25, TAX.z + 0.85, '#6e5238')
    p.B('basalt', TAX.x - 0.9, TAX.x + 0.9, y + 0.28, y + 0.7, TAX.z - 0.75, TAX.z - 0.35, '#b8b2a8')
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl('wood', TAX.x + sx * 2, y + 0.28, TAX.z + sz * 1.4, 0.05, 2.3, '#6e5238', 5, true)
    p.R('cloth', TAX.x, y + 2.55, TAX.z, 4.4, 0.03, 3.2, '#a89878', 0, false)
    // 錢袋、秤、帳板
    p.B('dark', TAX.x + 0.3, TAX.x + 0.5, y + 1.06, y + 1.16, TAX.z + 0.4, TAX.z + 0.55, '#7a5a3c', false)
    p.B('lime', TAX.x - 0.6, TAX.x - 0.2, y + 1.06, y + 1.08, TAX.z + 0.35, TAX.z + 0.65, '#d8d0b8', false)
    p.seats.push([TAX.x, y + 0.7, TAX.z - 0.55, Math.PI])
    p.jars.push([TAX.x + 2.6, y, TAX.z + 0.5, 1.2], [TAX.x + 2.9, y, TAX.z - 0.3, 1.1])
    // 路邊的里程石
    p.cyl('basalt', TAX.x + 5, y - 0.2, TAX.z - 3, 0.3, 1.3, '#d0cac0', 8)
  }
  // 磨坊廣場：玄武岩鋪地、驢拉的磨（磨本身在 World 另外畫）
  p.B('basalt', MILL.x - 8, MILL.x + 8, VY - 0.1, VY + 0.025, MILL.z - 8, MILL.z + 8, '#aaa49a', false)
  p.cols.push({ k: 'cyl', p: [MILL.x, VY + 0.8, MILL.z], r: 0.75, hh: 0.8 })
  p.baskets.push([MILL.x + 3, VY, MILL.z + 2.5, 1.1], [MILL.x + 3.6, VY, MILL.z + 2.0, 1])
  p.jars.push([MILL.x - 3.2, VY, MILL.z - 2.6, 1.2])
  // 磨坊旁的手推磨
  p.querns.push([MILL.x - 4.5, VY, MILL.z + 3.5, 0.4])
  // 拖上岸的船：跳板（從沙灘到船尾平台）在 boatCols
}

/* ---------------- 拖上岸的船：碰撞（底板、船舷、坐板、平台、跳板） ---------------- */
export interface BoatPlace {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
}
export function boatPlace(b: { x: number; z: number; yaw: number }): BoatPlace {
  const fz = Math.cos(b.yaw)
  const fx = Math.sin(b.yaw)
  const hb = groundH(b.x + fx * 3.2, b.z + fz * 3.2)
  const hs = groundH(b.x - fx * 3.2, b.z - fz * 3.2)
  const pitch = Math.atan2(hs - hb, 6.4) // 船頭低（朝湖）
  const y = Math.min(groundH(b.x, b.z), (hb + hs) / 2) - 0.12
  return { x: b.x, y, z: b.z, yaw: b.yaw, pitch }
}
function boatCols(p: Parts, bp: BoatPlace) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bp.pitch, bp.yaw, 0, 'YXZ'))
  const add = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, ry = 0) => {
    const v = new THREE.Vector3(cx, cy, cz).applyQuaternion(q)
    p.cols.push({ k: 'box', p: [bp.x + v.x, bp.y + v.y, bp.z + v.z], h: [hx, hy, hz], rx: bp.pitch, ry: bp.yaw + ry })
  }
  const L = 8.2
  // 底板
  add(0, FLOOR_Y / 2, -0.1, 0.95, FLOOR_Y / 2, 2.75)
  // 船舷（中段直、兩端斜向收窄）
  for (const s of [-1, 1]) {
    const b = hullAt(0.5).b
    add(s * (b - 0.04), 0.65, 0, 0.08, 0.65, 2.0)
    // 前段
    const bf = hullAt(0.86).b
    const zf0 = 2.0
    const zf1 = (0.98 - 0.5) * L
    const angF = Math.atan2(bf - b, zf1 - zf0)
    add(s * ((b + bf) / 2 - 0.04), 0.7, (zf0 + zf1) / 2, 0.08, 0.7, Math.hypot(zf1 - zf0, b - bf) / 2, s * angF)
    const bs = hullAt(0.1).b
    const zs0 = -2.0
    const zs1 = (0.03 - 0.5) * L
    const angS = Math.atan2(b - bs, zs0 - zs1)
    add(s * ((b + bs) / 2 - 0.04), 0.7, (zs0 + zs1) / 2, 0.08, 0.7, Math.hypot(zs0 - zs1, b - bs) / 2, -s * angS)
  }
  // 坐板、桅座、踏步
  for (const z of [-1.4, 1.4]) add(0, THWART_Y / 2, z, hullAt(z / L + 0.5).b * 0.9, THWART_Y / 2, 0.15)
  add(0, THWART_Y / 2, 0.45, hullAt(0.55).b * 0.9, THWART_Y / 2, 0.17)
  add(0, THWART_Y / 2, -2.1, 0.45, THWART_Y / 2, 0.25)
  // 船尾、船頭平台
  add(0, DECK_Y / 2, -L / 2 + 0.95, 0.75, DECK_Y / 2, 0.8)
  add(0, DECK_Y / 2, L / 2 - 0.85, 0.55, DECK_Y / 2, 0.7)
  // 跳板：從船尾平台往後斜下到沙灘
  const sternTop = new THREE.Vector3(0, DECK_Y, -L / 2 + 0.25).applyQuaternion(q).add(new THREE.Vector3(bp.x, bp.y, bp.z))
  const back = new THREE.Vector3(Math.sin(bp.yaw), 0, Math.cos(bp.yaw)).multiplyScalar(-1)
  const len = 3.2
  const end = sternTop.clone().addScaledVector(back, len)
  end.y = groundH(end.x, end.z) + 0.02
  const mid = sternTop.clone().lerp(end, 0.5)
  const run = Math.hypot(end.x - sternTop.x, end.z - sternTop.z)
  const ang = Math.atan2(sternTop.y - end.y, run)
  const realLen = Math.hypot(run, sternTop.y - end.y)
  // 板子本身（視覺）與碰撞：繞 x 軸傾斜（往船尾方向升高）
  p.cols.push({ k: 'box', p: [mid.x, mid.y - 0.04, mid.z], h: [0.33, 0.04, realLen / 2], rx: -ang, ry: bp.yaw })
  gangplanks.push({ x: mid.x, y: mid.y - 0.04, z: mid.z, len: realLen, rx: -ang, ry: bp.yaw })
}
export const gangplanks: { x: number; y: number; z: number; len: number; rx: number; ry: number }[] = []

/* ---------------- I-1 拿撒勒 ---------------- */
function nazareth(p: Parts) {
  seedS = 3131
  const Y = NZ.y
  const LW = ['#efe6d4', '#e6dcc8', '#f4ecdc', '#ddd2bc']
  const lw = () => LW[Math.floor(rr() * LW.length)]
  // 北側的石灰岩崖，鑿進兩個洞穴
  const caves = [
    { x: NZ.x - 18, w: 4.2 },
    { x: NZ.x + 4, w: 3.6 },
  ]
  const cy = 2.6
  const depth = 5
  let x = RIDGE.x0
  for (const c of caves) {
    p.B('rock', x, c.x - c.w / 2, Y - 4, RIDGE.top, RIDGE.z0, RIDGE.z1, '#ffffff')
    p.B('rock', c.x - c.w / 2, c.x + c.w / 2, Y + cy, RIDGE.top, RIDGE.z0, RIDGE.z1, '#f4f0ea')
    p.B('rock', c.x - c.w / 2, c.x + c.w / 2, Y - 4, RIDGE.top, RIDGE.z0, RIDGE.z1 - depth, '#f0ece4')
    // 洞內的地面與燻黑的頂
    p.B('soil', c.x - c.w / 2, c.x + c.w / 2, Y - 0.2, Y + 0.02, RIDGE.z1 - depth, RIDGE.z1, '#a89070', false)
    p.B('dark', c.x - c.w / 2 + 0.02, c.x + c.w / 2 - 0.02, Y + cy - 0.04, Y + cy - 0.01, RIDGE.z1 - depth, RIDGE.z1, '#4a4038', false)
    p.jars.push([c.x - c.w / 2 + 0.6, Y, RIDGE.z1 - depth + 0.7, 1.4], [c.x - c.w / 2 + 1.3, Y, RIDGE.z1 - depth + 0.6, 1.2], [c.x + c.w / 2 - 0.6, Y, RIDGE.z1 - depth + 0.8, 1.3])
    x = c.x + c.w / 2
  }
  p.B('rock', x, RIDGE.x1, Y - 4, RIDGE.top, RIDGE.z0, RIDGE.z1, '#ffffff')
  // 崖面上的突出岩塊（有碰撞）
  for (const [bx, bw, bh] of [[NZ.x - 30, 3, 2.2], [NZ.x - 9, 2.2, 1.4], [NZ.x + 14, 3.4, 3], [NZ.x + 24, 2.5, 1.8]] as const) {
    p.R('rock', bx, Y - 0.3, RIDGE.z1 + 0.5, bw, bh, 1.4, '#f8f4ec', 0.15 * (rr() - 0.5))
  }
  // 崖面上方的岩塊與崖頂的亂石（在頭頂以上，只做畫面）
  for (let i = 0; i < 26; i++) {
    const bx = RIDGE.x0 + 1 + rr() * (RIDGE.x1 - RIDGE.x0 - 2)
    const by = Y + 3 + rr() * 3
    const bw = 1.2 + rr() * 2.4
    const bh = 0.8 + rr() * 1.6
    p.R('rock', bx, by, RIDGE.z1 + 0.1, bw, bh, 0.3 + rr() * 0.6, ['#f4f0ea', '#e8e0d2', '#fbf8f2'][i % 3], (rr() - 0.5) * 0.3, false)
  }
  for (let i = 0; i < 30; i++) {
    const bx = RIDGE.x0 + rr() * (RIDGE.x1 - RIDGE.x0)
    const bz = RIDGE.z0 + rr() * (RIDGE.z1 - RIDGE.z0 - 1)
    p.R('rock', bx, RIDGE.top - 0.2, bz, 1 + rr() * 2.5, 0.4 + rr() * 1.0, 1 + rr() * 2, '#ece6da', rr() * 3, false)
  }
  // 洞穴前面用石頭砌的房間（前屋）：三面牆＋平屋頂，門朝南
  for (const c of caves) {
    const x0 = c.x - 2.6
    const x1 = c.x + 2.6
    const z0 = RIDGE.z1
    const z1 = RIDGE.z1 + 4.4
    const T = 0.55
    wallZ(p, 'limewall', z0, z1, x0 + T / 2, T, Y - 0.3, WALL_H + 0.3, [], lw)
    wallZ(p, 'limewall', z0, z1, x1 - T / 2, T, Y - 0.3, WALL_H + 0.3, [], lw)
    wallX(p, 'limewall', x0 + T, x1 - T, z1 - T / 2, T, Y - 0.3, WALL_H + 0.3, [{ a: c.x - 0.55, b: c.x + 0.55, y0: Y - 1, y1: Y + 1.9 }, { a: c.x + 1.3, b: c.x + 1.6, y0: Y + 1.5, y1: Y + 2.0 }], lw)
    p.B('roof', x0, x1, Y + WALL_H, Y + WALL_H + ROOF_T, z0, z1, ROOFC[0])
    p.B('wood', c.x - 0.55, c.x + 0.55, Y + 1.9, Y + 2.05, z1 - 0.56, z1 + 0.04, '#6e5238', false)
  }
  // 一般的房子（單間＋小院），石灰岩亂石牆
  const houses: [number, number, number, number, 'n' | 's' | 'e' | 'w'][] = [
    [NZ.x - 30, NZ.x - 23, NZ.z - 12, NZ.z - 5, 'e'],
    [NZ.x + 22, NZ.x + 29, NZ.z - 4, NZ.z + 2, 'w'],
    [NZ.x + 12, NZ.x + 19, NZ.z + 18, NZ.z + 24, 'n'],
    [NZ.x - 24, NZ.x - 17, NZ.z + 4, NZ.z + 10, 'e'],
  ]
  for (const [x0, x1, z0, z1, d] of houses) {
    const T = 0.55
    const dh = (c: number): Hole => ({ a: c - 0.5, b: c + 0.5, y0: Y - 1, y1: Y + 1.9 })
    wallX(p, 'limewall', x0, x1, z0 + T / 2, T, Y - 0.6, WALL_H + 0.6, d === 'n' ? [dh((x0 + x1) / 2)] : [], lw)
    wallX(p, 'limewall', x0, x1, z1 - T / 2, T, Y - 0.6, WALL_H + 0.6, d === 's' ? [dh((x0 + x1) / 2)] : [], lw)
    wallZ(p, 'limewall', z0 + T, z1 - T, x0 + T / 2, T, Y - 0.6, WALL_H + 0.6, d === 'w' ? [dh((z0 + z1) / 2)] : [], lw)
    wallZ(p, 'limewall', z0 + T, z1 - T, x1 - T / 2, T, Y - 0.6, WALL_H + 0.6, d === 'e' ? [dh((z0 + z1) / 2)] : [], lw)
    p.B('roof', x0 - 0.1, x1 + 0.1, Y + WALL_H, Y + WALL_H + ROOF_T, z0 - 0.1, z1 + 0.1, ROOFC[1])
    // 門外的小院：矮石牆（0.9 m，不能跨過）
    p.jars.push([d === 'e' ? x1 + 0.8 : d === 'w' ? x0 - 0.8 : (x0 + x1) / 2 + 1.2, Y, d === 'n' ? z0 - 0.8 : d === 's' ? z1 + 0.8 : (z0 + z1) / 2 + 1.1, 1.1])
  }
  // 木匠的作坊：四根柱子撐的蘆葦棚、工作台、木料、軛與犁
  {
    const cx = NZ.x - 6
    const cz = NZ.z - 12
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl('wood', cx + sx * 2.6, Y - 0.2, cz + sz * 2, 0.08, 2.75, '#6e5238', 6, true)
    p.B('roof', cx - 3, cx + 3, Y + 2.55, Y + 2.7, cz - 2.4, cz + 2.4, '#d8c8a8', false)
    for (let i = -5; i <= 5; i++) p.R('wood', cx + i * 0.55, Y + 2.48, cz, 0.08, 0.08, 4.8, '#7a5a3c', 0, false)
    // 工作台
    p.B('wood', cx - 1.2, cx + 1.2, Y + 0.72, Y + 0.82, cz - 0.4, cz + 0.4, '#a07a52')
    p.B('wood', cx - 1.1, cx + 1.1, Y, Y + 0.72, cz - 0.32, cz + 0.32, '#7a5a3c', false)
    p.col(cx - 1.2, cx + 1.2, Y, Y + 0.82, cz - 0.4, cz + 0.4)
    // 台上的木板與工具（錛、鋸、弓鑽）
    p.R('wood', cx + 0.2, Y + 0.82, cz, 1.6, 0.04, 0.28, '#c8a070', 0.05, false)
    p.R('dark', cx - 0.8, Y + 0.82, cz + 0.2, 0.3, 0.03, 0.06, '#5a5048', 0.4, false)
    p.R('dark', cx + 0.9, Y + 0.82, cz - 0.22, 0.5, 0.015, 0.08, '#7a7068', -0.2, false)
    // 原木與木板堆
    for (let i = 0; i < 4; i++) p.R('wood', cx + 3.6, Y + i * 0.36, cz - 0.9 + (i % 2) * 0.1, 0.36, 0.34, 3.2, i % 2 ? '#8a6644' : '#7a5a3c', Math.PI / 2 + 0.05 * i, i === 0)
    for (let i = 0; i < 5; i++) p.R('wood', cx - 3.6, Y + i * 0.05, cz + 0.2, 0.3, 0.05, 2.6, '#c8a070', 0.02 * i, false)
    p.col(cx - 3.9, cx - 3.3, Y, Y + 0.25, cz - 1.1, cz + 1.5)
    // 軛（橫木＋兩個彎）與犁
    p.R('wood', cx - 1.6, Y + 0.5, cz + 1.4, 1.4, 0.1, 0.12, '#9a7650', 0.3, false)
    p.R('wood', cx + 1.4, Y, cz + 1.5, 0.12, 0.12, 1.9, '#8a6644', 0.9, false)
    p.R('wood', cx + 1.0, Y, cz + 1.1, 0.1, 0.8, 0.1, '#8a6644', 0.9, false)
    // 木屑
    p.B('soil', cx - 1.6, cx + 1.6, Y - 0.05, Y + 0.012, cz - 0.9, cz + 0.9, '#d8c098', false)
  }
  // 拿撒勒的會堂：小石屋、沿牆石凳
  {
    const { x0, x1, z0, z1 } = NSYN
    const T = 0.6
    const H = 3.6
    wallX(p, 'limewall', x0, x1, z0 + T / 2, T, Y - 0.6, H + 0.6, [{ a: (x0 + x1) / 2 - 0.4, b: (x0 + x1) / 2 + 0.4, y0: Y + 2.4, y1: Y + 3.0 }], lw)
    wallX(p, 'limewall', x0, x1, z1 - T / 2, T, Y - 0.6, H + 0.6, [{ a: (x0 + x1) / 2 - 0.7, b: (x0 + x1) / 2 + 0.7, y0: Y - 1, y1: Y + 2.3 }], lw)
    wallZ(p, 'limewall', z0 + T, z1 - T, x0 + T / 2, T, Y - 0.6, H + 0.6, [{ a: (z0 + z1) / 2 - 0.4, b: (z0 + z1) / 2 + 0.4, y0: Y + 2.4, y1: Y + 3.0 }], lw)
    wallZ(p, 'limewall', z0 + T, z1 - T, x1 - T / 2, T, Y - 0.6, H + 0.6, [{ a: (z0 + z1) / 2 - 0.4, b: (z0 + z1) / 2 + 0.4, y0: Y + 2.4, y1: Y + 3.0 }], lw)
    p.B('roof', x0 - 0.15, x1 + 0.15, Y + H, Y + H + 0.3, z0 - 0.15, z1 + 0.15, ROOFC[2])
    p.B('plaster', x0 + T, x1 - T, Y - 0.05, Y + 0.02, z0 + T, z1 - T, '#e8e0d0', false)
    p.B('limewall', x0 + T, x0 + T + 0.55, Y, Y + 0.42, z0 + T, z1 - T - 0.2, '#f0e8d8')
    p.B('limewall', x1 - T - 0.55, x1 - T, Y, Y + 0.42, z0 + T, z1 - T - 0.2, '#f0e8d8')
    p.B('limewall', x0 + T + 0.55, x1 - T - 0.55, Y, Y + 0.42, z0 + T, z0 + T + 0.55, '#f0e8d8')
    for (let z = z0 + 2; z < z1 - 1.5; z += 1.1) p.seats.push([x0 + T + 0.3, Y + 0.42, z, Math.PI / 2], [x1 - T - 0.3, Y + 0.42, z, -Math.PI / 2])
    // 讀經台
    const mx = (x0 + x1) / 2
    p.B('wood', mx - 0.35, mx + 0.35, Y, Y + 0.95, z0 + 2.6, z0 + 2.9, '#7a5a3c')
    p.R('wood', mx, Y + 0.95, z0 + 2.75, 0.75, 0.05, 0.45, '#8a6a4a', 0, false)
  }
  // 泉源：圓形石井欄＋水槽
  {
    const wx = NZ.x - 12
    const wz = NZ.z + 22
    p.cyl('limewall', wx, Y - 0.3, wz, 1.05, 1.05, '#efe6d4', 14, true)
    p.cyl('dark', wx, Y + 0.6, wz, 0.82, 0.16, '#263038', 14, false)
    p.B('limewall', wx + 1.2, wx + 3.2, Y - 0.2, Y + 0.5, wz - 0.4, wz + 0.4, '#e6dcc8')
    p.B('dark', wx + 1.35, wx + 3.05, Y + 0.42, Y + 0.51, wz - 0.28, wz + 0.28, '#34404a', false)
    p.jars.push([wx - 1.5, Y, wz + 0.6, 1.2], [wx - 1.2, Y, wz + 1.3, 1.1])
  }
  // 酒醡：岩石上鑿的踩踏池＋低處的收集池（池邊 0.25 m，可以跨過）
  {
    const px = NZ.x + 24
    const pz = NZ.z + 10
    p.B('rock', px - 2.4, px + 2.4, Y - 0.6, Y + 0.25, pz - 3, pz + 1.6, '#f4efe6')
    p.B('dark', px - 1.7, px + 1.7, Y + 0.25, Y + 0.27, pz - 2.4, pz + 0.9, '#8a5a5a', false)
    p.B('rock', px - 0.9, px + 0.9, Y - 0.6, Y + 0.1, pz + 1.6, pz + 3.2, '#e8e2d6')
    p.B('dark', px - 0.6, px + 0.6, Y + 0.1, Y + 0.12, pz + 1.9, pz + 2.9, '#4a2a30', false)
    p.B('dark', px - 0.1, px + 0.1, Y + 0.25, Y + 0.27, pz + 0.9, pz + 1.6, '#6a4048', false)
  }
  // 油醡：壓碎槽＋立起的石輪（World 畫石輪）＋壓油的長梁與吊石
  {
    const ox = NZ.x + 30
    const oz = NZ.z - 8
    p.cyl('limewall', ox, Y - 0.2, oz, 1.25, 0.85, '#ece4d4', 16, true)
    p.R('wood', ox + 2.6, Y + 1.6, oz + 2.2, 4.4, 0.22, 0.22, '#6e5238', 0.4, false)
    p.R('limewall', ox + 4.4, Y, oz + 1.4, 0.7, 0.7, 0.7, '#e6dcc8', 0, true)
    p.R('limewall', ox + 0.6, Y, oz + 3.0, 0.9, 0.5, 0.9, '#e6dcc8', 0, true)
    p.baskets.push([ox + 0.6, Y + 0.5, oz + 3.0, 1.1], [ox + 0.6, Y + 0.7, oz + 3.0, 1.05])
    for (const s of [-1, 1]) p.cyl('wood', ox - 1 + s * 0.3, Y - 0.2, oz + 0.8, 0.09, 2.2, '#6e5238', 6, true)
  }
  // 西側山崖邊的矮石牆（0.9 m，不能跨過；路 4:29）
  for (let a = 0.62 * Math.PI; a < 1.33 * Math.PI; a += 0.035) {
    const r = NZ.r - 1.5
    const x0 = NZ.x + Math.cos(a) * r
    const z0 = NZ.z + Math.sin(a) * r
    p.R('limewall', x0, Y - 0.4, z0, 0.5, 1.3, 1.45, lw(), -a)
  }
  // 梯田：每階 1 m，石牆頂鋪土；東端有石階連到下一階
  for (let k = 0; k < TERR.n; k++) {
    const top = terraceTop(k)
    const za = TERR.z0 + k * TERR.d - (k === 0 ? 2.5 : 0)
    const zb = TERR.z0 + (k + 1) * TERR.d
    p.B('limewall', TERR.x0, TERR.x1, top - 1.7, top - 0.12, za, zb, lw())
    p.B('soil', TERR.x0, TERR.x1, top - 0.13, top, za + 0.4, zb, '#9a7e5c')
    // 往下一階的石階（在下一階的開頭）
    if (k < TERR.n - 1) {
      const zs = zb
      for (let i = 0; i < 3; i++) p.B('limewall', TERR.x1 - 1.4, TERR.x1, top - 1.7, top - (i + 1) * 0.25, zs + i * 0.38, zs + (i + 1) * 0.38, lw())
    }
    // 葡萄樹（每階兩行）
    for (let x = TERR.x0 + 1.2; x < TERR.x1 - 2; x += 1.6) {
      p.vines.push([x, top, za + 2 + (k === 0 ? 2.5 : 0), 0.9 + rr() * 0.3], [x + 0.8, top, zb - 1.6, 0.9 + rr() * 0.3])
    }
  }
  // 平台上的橄欖樹
  for (let i = 0; i < 16; i++) {
    const a = rr() * Math.PI * 2
    const r = 14 + rr() * 22
    const x = NZ.x + Math.cos(a) * r
    const z = NZ.z + Math.sin(a) * r
    if (z < RIDGE.z1 + 6 || z > TERR.z0 - 3) continue
    if (houses.some(([x0, x1, z0, z1]) => x > x0 - 3 && x < x1 + 3 && z > z0 - 3 && z < z1 + 3)) continue
    if (Math.abs(x - (NZ.x - 6)) < 6 && Math.abs(z - (NZ.z - 12)) < 5) continue
    if (x > NSYN.x0 - 3 && x < NSYN.x1 + 3 && z > NSYN.z0 - 3 && z < NSYN.z1 + 3) continue
    if (Math.hypot(x - (NZ.x + 30), z - (NZ.z - 8)) < 7 || Math.hypot(x - (NZ.x + 24), z - (NZ.z + 10)) < 6 || Math.hypot(x - (NZ.x - 12), z - (NZ.z + 22)) < 5) continue
    p.olives.push([x, NZ.y, z, 0.8 + rr() * 0.4])
  }
}

/** 村外、山坡上的橄欖樹 */
function olives(p: Parts) {
  seedS = 555
  for (let i = 0; i < 900 && p.olives.length < 260; i++) {
    const x = NEAR.x0 + 20 + rr() * (NEAR.x1 - NEAR.x0 - 40)
    const z = NEAR.z0 + 20 + rr() * 300
    if (z > -150 && Math.abs(x) < 100) continue // 村子
    if (z > -16) continue
    if (Math.hypot(x - NZ.x, z - NZ.z) < NZ.r + 14) continue
    if (x > TERR.x0 - 4 && x < TERR.x1 + 4 && z > TERR.z0 - 4 && z < TERR.z0 + TERR.n * TERR.d + 4) continue
    if (x > 85 && x < 125 && z > -40) continue
    p.olives.push([x, groundH(x, z), z, 0.75 + rr() * 0.5])
  }
}

export interface Built {
  parts: Parts
  boats: BoatPlace[]
}

export function buildAll(): Built {
  gangplanks.length = 0
  const p = new Parts()
  for (const I of INSULAE) insula(p, I)
  peterHouse(p)
  synagogue(p)
  harbor(p)
  const boats = BEACHED.map(boatPlace)
  for (const b of boats) boatCols(p, b)
  nazareth(p)
  olives(p)
  return { parts: p, boats }
}
